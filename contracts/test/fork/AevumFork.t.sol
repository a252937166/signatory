// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SignatoryAccount} from "../../src/SignatoryAccount.sol";
import {SignatoryFactory} from "../../src/SignatoryFactory.sol";
import {Checkout} from "../../src/vendor/aevum-starter-kit/Checkout.sol";
import {SignatoryBase, IFiatToken} from "../SignatoryBase.sol";

interface IFiatTokenAdmin {
    function configureMinter(address minter, uint256 minterAllowedAmount) external returns (bool);
    function mint(address to, uint256 amount) external returns (bool);
    function version() external view returns (string memory);
}

/// @notice The same flows as the unit tests, against the real tUSD8 contract on a fork of
///         Aevum testnet: its real code, its real EIP-712 domain, its real revert strings.
///         Run with: forge test --match-path 'test/fork/*' --fork-url https://rpc-test.qday.info
contract AevumForkTest is SignatoryBase {
    IFiatToken internal constant TUSD8 = IFiatToken(0x456569838f1d43009A91ebA4263147Afd7233483);
    /// @dev tUSD8's master minter. A fork lets the test act as it; nobody can on the real chain.
    address internal constant MASTER_MINTER = 0x4d4b7031D35B74215bebe33F6AF6e682Ea99d0b1;

    Checkout internal checkout;
    SignatoryAccount internal account;
    address internal merchant = makeAddr("merchant");
    address internal supplier = makeAddr("supplier");
    uint256 internal constant ONE = 1e6;

    function setUp() public {
        assertEq(IFiatTokenAdmin(address(TUSD8)).version(), "2");
        verifier = _deployVerifier();
        factory = new SignatoryFactory(verifier);
        checkout = new Checkout(IERC20(address(TUSD8)), merchant);
        account = SignatoryAccount(payable(factory.createAccount(_publicKey(SEED), address(0), bytes32(0))));

        vm.startPrank(MASTER_MINTER);
        IFiatTokenAdmin(address(TUSD8)).configureMinter(MASTER_MINTER, 1_000_000 * ONE);
        IFiatTokenAdmin(address(TUSD8)).mint(address(account), 100 * ONE);
        vm.stopPrank();
    }

    function _settle(SignatoryAccount.Line memory line, bytes memory signature) internal {
        TUSD8.transferWithAuthorization(
            address(account), line.to, line.value, line.validAfter, line.validBefore, line.nonce, signature
        );
    }

    function settleExternal(SignatoryAccount.Line memory line, bytes memory signature) external {
        _settle(line, signature);
    }

    function test_Fork_AccountComputesTheSameDigestAsTheRealToken() public view {
        // If the account's idea of tUSD8's digest were off by one bit, nothing below would pass.
        // This states the dependency explicitly: the EIP-712 domain is ("tUSD8", "2", chain, token).
        bytes32 expected = keccak256(
            abi.encode(
                keccak256(
                    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
                ),
                keccak256("tUSD8"),
                keccak256("2"),
                block.chainid,
                address(TUSD8)
            )
        );
        assertEq(TUSD8.DOMAIN_SEPARATOR(), expected);
    }

    function test_Fork_RealTokenAcceptsAnMlDsaSignature() public {
        SignatoryAccount.Line memory payment = _line(supplier, 10 * ONE, keccak256("INV-1001"), false);
        bytes memory signature = _inline(account, SEED, account.lineDigest(address(TUSD8), payment));

        uint256 before = gasleft();
        _settle(payment, signature);
        emit log_named_uint("real tUSD8, inline ML-DSA-65 payment", before - gasleft());

        assertEq(TUSD8.balanceOf(supplier), 10 * ONE);
        assertTrue(TUSD8.authorizationState(address(account), payment.nonce));

        vm.expectRevert("FiatTokenV2: authorization is used or canceled");
        this.settleExternal(payment, signature);
    }

    function test_Fork_RealTokenRejectsAnEcdsaKeyForTheAccount() public {
        (address attacker, uint256 attackerKey) = makeAddrAndKey("attacker");
        SignatoryAccount.Line memory theft = _line(attacker, 100 * ONE, keccak256("theft"), false);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(attackerKey, account.lineDigest(address(TUSD8), theft));

        vm.expectRevert("FiatTokenV2: invalid signature");
        TUSD8.transferWithAuthorization(
            address(account), attacker, theft.value, theft.validAfter, theft.validBefore, theft.nonce, v, r, s
        );
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(theft, abi.encodePacked(r, s, v));
        assertEq(TUSD8.balanceOf(address(account)), 100 * ONE);
    }

    function test_Fork_OneSignaturePaysTwoOrdersThroughCheckout() public {
        bytes32[2] memory orders = [keccak256("INV-1002"), keccak256("INV-1003")];
        SignatoryAccount.Line[] memory lines = new SignatoryAccount.Line[](2);
        lines[0] = _line(address(checkout), 20 * ONE, checkout.authorizationNonce(orders[0]), true);
        lines[1] = _line(address(checkout), 30 * ONE, checkout.authorizationNonce(orders[1]), true);
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(TUSD8), lines, uint64(block.timestamp + 7 days), address(0));

        for (uint256 i = 0; i < 2; ++i) {
            account.pin(root, digests[i], _proof(digests, i), "");
            uint256 before = gasleft();
            checkout.payWithAuthorization(
                orders[i],
                address(account),
                lines[i].value,
                0,
                lines[i].validBefore,
                0,
                bytes32(0),
                bytes32(0)
            );
            emit log_named_uint("real tUSD8, Checkout order from a pinned line", before - gasleft());
            assertEq(checkout.paymentOf(orders[i]).payer, address(account));
        }
        assertEq(TUSD8.balanceOf(merchant), 50 * ONE);

        // A line that was never approved does not pass, whatever proof is offered.
        SignatoryAccount.Line memory forged = _line(supplier, 50 * ONE, keccak256("forged"), false);
        bytes memory proof = _runProof(root, _proof(digests, 0), "");
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(forged, proof);
    }

    function test_Fork_RunLineSettlesOnTheRealTokenWithAProof() public {
        SignatoryAccount.Line[] memory lines = new SignatoryAccount.Line[](3);
        for (uint256 i = 0; i < 3; ++i) {
            lines[i] = _line(supplier, (i + 1) * ONE, keccak256(abi.encode("payroll", i)), false);
        }
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(TUSD8), lines, uint64(block.timestamp + 7 days), address(0));

        uint256 before = gasleft();
        _settle(lines[1], _runProof(root, _proof(digests, 1), ""));
        emit log_named_uint("real tUSD8, run line settled with a Merkle proof", before - gasleft());
        assertEq(TUSD8.balanceOf(supplier), 2 * ONE);
    }

    function test_Fork_RealTokenCancelAndPermitThroughTheKey() public {
        SignatoryAccount.Line memory payment = _line(supplier, ONE, keccak256("to-cancel"), false);
        bytes32 cancelStruct = keccak256(
            abi.encode(
                keccak256("CancelAuthorization(address authorizer,bytes32 nonce)"),
                address(account),
                payment.nonce
            )
        );
        bytes32 cancelDigest = keccak256(abi.encodePacked(hex"1901", TUSD8.DOMAIN_SEPARATOR(), cancelStruct));
        TUSD8.cancelAuthorization(address(account), payment.nonce, _inline(account, SEED, cancelDigest));
        assertTrue(TUSD8.authorizationState(address(account), payment.nonce));

        uint256 deadline = block.timestamp + 1 hours;
        bytes32 permitStruct = keccak256(
            abi.encode(
                keccak256(
                    "Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"
                ),
                address(account),
                supplier,
                3 * ONE,
                TUSD8.nonces(address(account)),
                deadline
            )
        );
        bytes32 permitDigest = keccak256(abi.encodePacked(hex"1901", TUSD8.DOMAIN_SEPARATOR(), permitStruct));
        TUSD8.permit(address(account), supplier, 3 * ONE, deadline, _inline(account, SEED, permitDigest));
        assertEq(TUSD8.allowance(address(account), supplier), 3 * ONE);
    }
}
