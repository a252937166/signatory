// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SignatoryAccount} from "../src/SignatoryAccount.sol";
import {KeyStore} from "../src/KeyStore.sol";
import {Checkout} from "../src/vendor/aevum-starter-kit/Checkout.sol";
import {FiatTokenMock} from "./mocks/FiatTokenMock.sol";
import {SignatoryBase, IFiatToken} from "./SignatoryBase.sol";
import {SignatoryFactory} from "../src/SignatoryFactory.sol";

contract SignatoryAccountTest is SignatoryBase {
    IFiatToken internal token;
    Checkout internal checkout;
    SignatoryAccount internal account;
    bytes internal key;

    address internal merchant = makeAddr("merchant");
    address internal supplier = makeAddr("supplier");
    address internal relayer = makeAddr("relayer");
    uint256 internal brakeKey = 0xB4A4E;
    address internal brake = vm.addr(brakeKey);

    uint256 internal constant ONE = 1e6;
    bytes4 internal constant VALID = 0x1626ba7e;
    bytes4 internal constant INVALID = 0xffffffff;

    function setUp() public {
        vm.warp(1_800_000_000);
        verifier = _deployVerifier();
        factory = new SignatoryFactory(verifier);
        FiatTokenMock mock = new FiatTokenMock();
        token = IFiatToken(address(mock));
        checkout = new Checkout(IERC20(address(mock)), merchant);

        key = _publicKey(SEED);
        account = SignatoryAccount(payable(factory.createAccount(key, brake, bytes32(0))));
        mock.mint(address(account), 100 * ONE);
    }

    // ---- helpers: how a line is settled on the token ----

    /// @dev `token.transferWithAuthorization` for `line`, drawn on the account, with `signature`.
    function _settle(SignatoryAccount.Line memory line, bytes memory signature) internal {
        token.transferWithAuthorization(
            address(account), line.to, line.value, line.validAfter, line.validBefore, line.nonce, signature
        );
    }

    /// @dev The organizers' Checkout, called the way its own relayer calls it, with empty (v, r, s).
    function _payOrder(bytes32 order, SignatoryAccount.Line memory line) internal {
        checkout.payWithAuthorization(
            order, address(account), line.value, line.validAfter, line.validBefore, 0, bytes32(0), bytes32(0)
        );
    }

    function _digestOf(SignatoryAccount.Line memory line) internal view returns (bytes32) {
        return account.lineDigest(address(token), line);
    }

    function _typed(bytes32 structHash) internal view returns (bytes32) {
        return keccak256(abi.encodePacked(hex"1901", account.domainSeparator(), structHash));
    }

    function _ecdsa(uint256 privateKey, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(privateKey, digest);
        return abi.encodePacked(r, s, v);
    }

    function _week() internal view returns (uint64) {
        return uint64(block.timestamp + 7 days);
    }

    // ------------------------------------------------------------ creation

    function test_AddressDependsOnlyOnKeyBrakeAndSalt() public {
        assertEq(address(account), factory.predict(keccak256(key), brake, bytes32(0)));
        assertEq(account.keyHash(), keccak256(key));
        assertEq(account.publicKey(), key);
        assertEq(account.brake(), brake);
        assertEq(factory.verifier(), verifier);

        // Creating again returns the same account and changes nothing.
        assertEq(factory.accountCount(), 1);
        vm.prank(relayer);
        assertEq(factory.createAccount(key, brake, bytes32(0)), address(account));
        assertEq(factory.accountCount(), 1);

        // Any other parameter gives another address.
        assertTrue(factory.predict(keccak256(key), address(0), bytes32(0)) != address(account));
        assertTrue(factory.predict(keccak256(key), brake, bytes32(uint256(1))) != address(account));
    }

    function test_AccountCanBeFundedBeforeItExists() public {
        bytes memory otherKey = _publicKey(OTHER_SEED);
        address predicted = factory.predict(keccak256(otherKey), address(0), bytes32(0));
        assertEq(predicted.code.length, 0);
        FiatTokenMock(address(token)).mint(predicted, 5 * ONE);

        address created = factory.createAccount(otherKey, address(0), bytes32(0));
        assertEq(created, predicted);
        assertEq(token.balanceOf(predicted), 5 * ONE);
    }

    function test_CannotInitializeTwiceOrTheImplementation() public {
        address pointer = account.keyPointer();
        vm.expectRevert(SignatoryAccount.AlreadyInitialized.selector);
        account.initialize(pointer, address(this));

        SignatoryAccount implementation = SignatoryAccount(payable(factory.IMPLEMENTATION()));
        vm.expectRevert(SignatoryAccount.AlreadyInitialized.selector);
        implementation.initialize(pointer, address(this));
    }

    function test_RejectsKeyOfWrongLength() public {
        vm.expectRevert(abi.encodeWithSelector(KeyStore.InvalidKeyLength.selector, 1951));
        factory.createAccount(new bytes(1951), address(0), bytes32(0));
    }

    // -------------------------------------------- inline: one signature, one payment

    function test_TokenAcceptsAnMlDsaSignatureDirectly() public {
        SignatoryAccount.Line memory payment = _line(supplier, 10 * ONE, keccak256("inv-1"), false);
        bytes memory signature = _inline(account, SEED, _digestOf(payment));

        // Anyone can submit it, straight to the token. No wrapper contract moves the money.
        vm.prank(relayer);
        _settle(payment, signature);
        assertEq(token.balanceOf(supplier), 10 * ONE);
        assertEq(token.balanceOf(address(account)), 90 * ONE);

        // The token burned the nonce: the same authorization cannot pay twice.
        vm.expectRevert("FiatTokenV2: authorization is used or canceled");
        this.settleExternal(payment, signature);
    }

    function test_InlineRejectsAnotherKey() public {
        SignatoryAccount.Line memory payment = _line(supplier, 10 * ONE, keccak256("inv-1"), false);
        bytes memory forged = _inline(account, OTHER_SEED, _digestOf(payment));
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(payment, forged);
    }

    function test_InlineSignatureIsBoundToTheExactPayment() public {
        SignatoryAccount.Line memory payment = _line(supplier, 10 * ONE, keccak256("inv-1"), false);
        bytes memory signature = _inline(account, SEED, _digestOf(payment));

        SignatoryAccount.Line memory otherPayee = _line(merchant, 10 * ONE, keccak256("inv-1"), false);
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(otherPayee, signature);

        SignatoryAccount.Line memory largerAmount = _line(supplier, 11 * ONE, keccak256("inv-1"), false);
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(largerAmount, signature);
    }

    function test_AnEcdsaKeyCannotSpend() public {
        // What a quantum attacker holds: an ECDSA key. The account has no use for one.
        (address attacker, uint256 attackerKey) = makeAddrAndKey("attacker");
        SignatoryAccount.Line memory theft = _line(attacker, 100 * ONE, keccak256("theft"), false);
        bytes memory ecdsaSignature = _ecdsa(attackerKey, _digestOf(theft));

        // Through the bytes overload, and through the legacy (v, r, s) overload.
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(theft, ecdsaSignature);

        (uint8 v, bytes32 r, bytes32 s) = vm.sign(attackerKey, _digestOf(theft));
        vm.expectRevert("FiatTokenV2: invalid signature");
        token.transferWithAuthorization(
            address(account), attacker, theft.value, theft.validAfter, theft.validBefore, theft.nonce, v, r, s
        );
        assertEq(token.balanceOf(address(account)), 100 * ONE);
    }

    function test_InlineSignatureDoesNotCarryToAnotherAccountOfTheSameKey() public {
        SignatoryAccount second =
            SignatoryAccount(payable(factory.createAccount(key, brake, bytes32(uint256(7)))));
        bytes32 someDigest = keccak256("a digest another protocol asks both accounts to approve");
        bytes memory signature = _inline(account, SEED, someDigest);

        assertEq(account.isValidSignature(someDigest, signature), VALID);
        assertEq(second.isValidSignature(someDigest, signature), INVALID);
    }

    function test_PermitWorksThroughTheSameKey() public {
        address spender = makeAddr("spender");
        uint256 deadline = block.timestamp + 1 hours;
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256(
                    "Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"
                ),
                address(account),
                spender,
                25 * ONE,
                token.nonces(address(account)),
                deadline
            )
        );
        bytes32 digest = keccak256(abi.encodePacked(hex"1901", token.DOMAIN_SEPARATOR(), structHash));
        token.permit(address(account), spender, 25 * ONE, deadline, _inline(account, SEED, digest));
        assertEq(token.allowance(address(account), spender), 25 * ONE);
    }

    function test_TokenCancelWorksThroughTheSameKey() public {
        // tUSD8's own stop-payment, signed by the ML-DSA key.
        SignatoryAccount.Line memory payment = _line(supplier, 10 * ONE, keccak256("inv-cancel"), false);
        bytes memory paymentSignature = _inline(account, SEED, _digestOf(payment));

        bytes32 cancelStruct = keccak256(
            abi.encode(
                keccak256("CancelAuthorization(address authorizer,bytes32 nonce)"),
                address(account),
                payment.nonce
            )
        );
        bytes32 cancelDigest = keccak256(abi.encodePacked(hex"1901", token.DOMAIN_SEPARATOR(), cancelStruct));
        token.cancelAuthorization(address(account), payment.nonce, _inline(account, SEED, cancelDigest));

        vm.expectRevert("FiatTokenV2: authorization is used or canceled");
        this.settleExternal(payment, paymentSignature);
    }

    // ------------------------------------------------- runs: sign once, pay many

    function _twoBills()
        internal
        view
        returns (SignatoryAccount.Line[] memory lines, bytes32[2] memory orders)
    {
        orders[0] = keccak256("INV-2026-0002");
        orders[1] = keccak256("INV-2026-0003");
        lines = new SignatoryAccount.Line[](2);
        lines[0] = _line(address(checkout), 20 * ONE, checkout.authorizationNonce(orders[0]), true);
        lines[1] = _line(address(checkout), 30 * ONE, checkout.authorizationNonce(orders[1]), true);
    }

    function test_OneSignaturePaysTwoBillsThroughTheUnmodifiedCheckout() public {
        (SignatoryAccount.Line[] memory lines, bytes32[2] memory orders) = _twoBills();
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, _week(), address(0));

        (address runToken,,,, uint32 lineCount,,,, uint256 total) = account.runs(root);
        assertEq(runToken, address(token));
        assertEq(lineCount, 2);
        assertEq(total, 50 * ONE, "total is computed by the contract from the lines");
        assertEq(account.runCount(), 1);
        assertEq(account.runRoots(0), root);

        // Approval moved nothing.
        assertEq(token.balanceOf(merchant), 0);

        // Each bill settles on its own, from any sender, with empty (v, r, s).
        for (uint256 i = 0; i < 2; ++i) {
            account.pin(root, digests[i], _proof(digests, i), "");
            vm.prank(relayer);
            _payOrder(orders[i], lines[i]);
            Checkout.Payment memory payment = checkout.paymentOf(orders[i]);
            assertEq(payment.payer, address(account));
            assertEq(payment.amount, lines[i].value);
        }
        assertEq(token.balanceOf(merchant), 50 * ONE);
        assertEq(token.balanceOf(address(account)), 50 * ONE);
    }

    function test_ChangingThePayeeOfAnApprovedBillIsRejected() public {
        (SignatoryAccount.Line[] memory lines,) = _twoBills();
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, _week(), address(0));

        // An attacker rewrites bill 0 to pay themselves and tries to pass it off as part of the run.
        address thief = makeAddr("thief");
        SignatoryAccount.Line memory tampered = lines[0];
        tampered.to = thief;
        tampered.pull = false;
        bytes32 tamperedDigest = _digestOf(tampered);

        vm.expectRevert(abi.encodeWithSelector(SignatoryAccount.NotInRun.selector, tamperedDigest));
        account.pin(root, tamperedDigest, _proof(digests, 0), "");

        bytes memory proof = _runProof(root, _proof(digests, 0), "");
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(tampered, proof);
        assertEq(token.balanceOf(thief), 0);
    }

    function test_AnApprovedBillCannotBePaidTwice() public {
        (SignatoryAccount.Line[] memory lines, bytes32[2] memory orders) = _twoBills();
        uint64 notAfter = _week();
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, notAfter, address(0));
        account.pin(root, digests[0], _proof(digests, 0), "");
        _payOrder(orders[0], lines[0]);

        // Checkout refuses the order, and the token has burned the nonce.
        vm.expectRevert(abi.encodeWithSelector(Checkout.AlreadyPaid.selector, orders[0]));
        this.payOrderExternal(orders[0], lines[0]);
        assertTrue(token.authorizationState(address(account), lines[0].nonce));

        // The same signed approval cannot be submitted again either.
        bytes32 memo = bytes32("supplier run");
        bytes memory signature =
            _sign(SEED, _runDigest(account, address(token), lines, notAfter, address(0), memo));
        vm.expectRevert(abi.encodeWithSelector(SignatoryAccount.RunAlreadyApproved.selector, root));
        account.approveRun(address(token), lines, notAfter, address(0), memo, signature);
    }

    function test_RunLinesSettleDirectlyWithAProof() public {
        SignatoryAccount.Line[] memory lines = new SignatoryAccount.Line[](5);
        for (uint256 i = 0; i < 5; ++i) {
            address payee = makeAddr(string.concat("payee", vm.toString(i)));
            lines[i] = _line(payee, (i + 1) * ONE, keccak256(abi.encode("payroll", i)), false);
        }
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, _week(), address(0));

        // Settle in any order; no account storage is written, the token keeps the nonces.
        uint256[5] memory order = [uint256(3), 0, 4, 2, 1];
        for (uint256 k = 0; k < 5; ++k) {
            uint256 i = order[k];
            vm.prank(relayer);
            _settle(lines[i], _runProof(root, _proof(digests, i), ""));
            assertEq(token.balanceOf(lines[i].to), (i + 1) * ONE);
        }
        assertEq(token.balanceOf(address(account)), 85 * ONE);
    }

    function test_RunApprovalNeedsTheKey() public {
        (SignatoryAccount.Line[] memory lines,) = _twoBills();
        uint64 notAfter = _week();
        bytes32 digest = _runDigest(account, address(token), lines, notAfter, address(0), bytes32(0));

        bytes memory wrongKey = _sign(OTHER_SEED, digest);
        vm.expectRevert(SignatoryAccount.InvalidSignature.selector);
        account.approveRun(address(token), lines, notAfter, address(0), bytes32(0), wrongKey);

        // A valid signature over a run does not cover a run with one line changed.
        bytes memory signature = _sign(SEED, digest);
        lines[1].value = 31 * ONE;
        vm.expectRevert(SignatoryAccount.InvalidSignature.selector);
        account.approveRun(address(token), lines, notAfter, address(0), bytes32(0), signature);
    }

    function test_ReferencesAreCoveredByTheSignature() public {
        (SignatoryAccount.Line[] memory lines,) = _twoBills();
        lines[0].ref = bytes32("INV-2026-0002");
        lines[1].ref = bytes32("INV-2026-0003");
        uint64 notAfter = _week();
        bytes memory signature =
            _sign(SEED, _runDigest(account, address(token), lines, notAfter, address(0), bytes32(0)));

        // A relayer cannot relabel a line: the payment is the same, the books would not be.
        lines[1].ref = bytes32("INV-2026-9999");
        vm.expectRevert(SignatoryAccount.InvalidSignature.selector);
        account.approveRun(address(token), lines, notAfter, address(0), bytes32(0), signature);

        lines[1].ref = bytes32("INV-2026-0003");
        account.approveRun(address(token), lines, notAfter, address(0), bytes32(0), signature);
    }

    function test_PostDatedLineWaitsForItsDate() public {
        SignatoryAccount.Line[] memory lines = new SignatoryAccount.Line[](1);
        lines[0] = _line(supplier, 10 * ONE, keccak256("rent-december"), false);
        uint256 start = vm.getBlockTimestamp();
        lines[0].validAfter = uint64(start + 10 days);
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, uint64(start + 30 days), address(0));
        bytes memory proof = _runProof(root, _proof(digests, 0), "");

        vm.expectRevert("FiatTokenV2: authorization is not yet valid");
        this.settleExternal(lines[0], proof);

        vm.warp(start + 10 days + 1);
        _settle(lines[0], proof);
        assertEq(token.balanceOf(supplier), 10 * ONE);
    }

    function test_RunExpires() public {
        SignatoryAccount.Line[] memory lines = new SignatoryAccount.Line[](1);
        lines[0] = _line(supplier, 10 * ONE, keccak256("late"), false);
        uint256 start = vm.getBlockTimestamp();
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, uint64(start + 1 days), address(0));
        bytes memory proof = _runProof(root, _proof(digests, 0), "");

        vm.warp(start + 1 days + 1);
        assertFalse(account.runLive(root));
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(lines[0], proof);
    }

    function test_MerkleProofsForEveryLineOfRunsOfEverySize() public {
        for (uint256 n = 1; n <= 9; ++n) {
            SignatoryAccount.Line[] memory lines = new SignatoryAccount.Line[](n);
            for (uint256 i = 0; i < n; ++i) {
                lines[i] = _line(supplier, ONE / 100, keccak256(abi.encode("size", n, i)), false);
            }
            (bytes32[] memory digests,) = _digests(account, address(token), lines);
            bytes32 root = _root(digests);
            for (uint256 i = 0; i < n; ++i) {
                bytes32[] memory proof = _proof(digests, i);
                bytes32 node = _leaf(digests[i]);
                for (uint256 d = 0; d < proof.length; ++d) {
                    node = _pair(node, proof[d]);
                }
                assertEq(node, root);
            }
        }
        // And one odd-sized run end to end, against the contract's own root.
        SignatoryAccount.Line[] memory seven = new SignatoryAccount.Line[](7);
        for (uint256 i = 0; i < 7; ++i) {
            seven[i] = _line(supplier, ONE, keccak256(abi.encode("seven", i)), false);
        }
        (bytes32 sevenRoot, bytes32[] memory sevenDigests) =
            _approve(account, SEED, address(token), seven, _week(), address(0));
        for (uint256 i = 0; i < 7; ++i) {
            _settle(seven[i], _runProof(sevenRoot, _proof(sevenDigests, i), ""));
        }
        assertEq(token.balanceOf(supplier), 7 * ONE);
    }

    function test_RunLimits() public {
        SignatoryAccount.Line[] memory none = new SignatoryAccount.Line[](0);
        vm.expectRevert(SignatoryAccount.EmptyRun.selector);
        account.approveRun(address(token), none, _week(), address(0), bytes32(0), "");

        SignatoryAccount.Line[] memory tooMany = new SignatoryAccount.Line[](257);
        vm.expectRevert(abi.encodeWithSelector(SignatoryAccount.TooManyLines.selector, 257));
        account.approveRun(address(token), tooMany, _week(), address(0), bytes32(0), "");

        SignatoryAccount.Line[] memory one = new SignatoryAccount.Line[](1);
        one[0] = _line(supplier, ONE, keccak256("x"), false);
        vm.expectRevert(SignatoryAccount.RunExpiryInPast.selector);
        account.approveRun(address(token), one, uint64(block.timestamp), address(0), bytes32(0), "");
    }

    // ------------------------------------------------------- stopping payments

    function test_BrakeStopsOneLineAndNothingElse() public {
        (SignatoryAccount.Line[] memory lines, bytes32[2] memory orders) = _twoBills();
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, _week(), address(0));
        account.pin(root, digests[0], _proof(digests, 0), "");
        account.pin(root, digests[1], _proof(digests, 1), "");

        // The brake signs; a relayer submits. The brake key needs no gas.
        bytes memory stop =
            _ecdsa(brakeKey, _typed(keccak256(abi.encode(account.STOP_LINE_TYPEHASH(), digests[0]))));
        vm.prank(relayer);
        account.stopLine(digests[0], stop);

        vm.expectRevert("FiatTokenV2: invalid signature");
        this.payOrderExternal(orders[0], lines[0]);
        // The other bill is untouched.
        _payOrder(orders[1], lines[1]);
        assertEq(token.balanceOf(merchant), 30 * ONE);
    }

    function test_BrakeCannotMoveMoney() public {
        SignatoryAccount.Line memory theft = _line(brake, 100 * ONE, keccak256("brake-theft"), false);
        bytes32 tokenDigest = _digestOf(theft);

        bytes memory plain = _ecdsa(brakeKey, tokenDigest);
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(theft, plain);

        bytes memory dressedAsInline =
            abi.encodePacked(bytes1(0x01), _ecdsa(brakeKey, account.authorizeDigest(tokenDigest)));
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(theft, dressedAsInline);
    }

    function test_OnlyBrakeOrKeyCanStop() public {
        bytes32 digest = keccak256("some line");
        vm.expectRevert(SignatoryAccount.NotAuthorized.selector);
        account.stopLine(digest, "");

        (, uint256 strangerKey) = makeAddrAndKey("stranger");
        bytes32 stopDigest = _typed(keccak256(abi.encode(account.STOP_LINE_TYPEHASH(), digest)));
        bytes memory byStranger = _ecdsa(strangerKey, stopDigest);
        vm.expectRevert(SignatoryAccount.NotAuthorized.selector);
        account.stopLine(digest, byStranger);

        // The brake calling directly needs no signature; the ML-DSA key can stop too.
        vm.prank(brake);
        account.stopLine(digest, "");
        assertTrue(account.stopped(digest));

        bytes32 other = keccak256("another line");
        account.stopLine(
            other, _sign(SEED, _typed(keccak256(abi.encode(account.STOP_LINE_TYPEHASH(), other))))
        );
        assertTrue(account.stopped(other));
    }

    function test_AccountWithoutBrakeCanOnlyBeStoppedByTheKey() public {
        SignatoryAccount noBrake =
            SignatoryAccount(payable(factory.createAccount(key, address(0), bytes32(0))));
        bytes32 digest = keccak256("line");
        bytes32 stopDigest = keccak256(
            abi.encodePacked(
                hex"1901",
                noBrake.domainSeparator(),
                keccak256(abi.encode(noBrake.STOP_LINE_TYPEHASH(), digest))
            )
        );
        // A malformed 65-byte signature recovers to nothing; it must not match the zero brake.
        vm.expectRevert(SignatoryAccount.NotAuthorized.selector);
        noBrake.stopLine(digest, new bytes(65));
        vm.prank(address(0));
        vm.expectRevert(SignatoryAccount.NotAuthorized.selector);
        noBrake.stopLine(digest, "");

        noBrake.stopLine(digest, _sign(SEED, stopDigest));
        assertTrue(noBrake.stopped(digest));
    }

    function test_StopRunStopsEveryUnsettledLine() public {
        (SignatoryAccount.Line[] memory lines, bytes32[2] memory orders) = _twoBills();
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, _week(), address(0));
        account.pin(root, digests[0], _proof(digests, 0), "");

        vm.prank(brake);
        account.stopRun(root, "");
        assertFalse(account.runLive(root));

        vm.expectRevert("FiatTokenV2: invalid signature");
        this.payOrderExternal(orders[0], lines[0]);
        bytes32[] memory proof = _proof(digests, 1);
        vm.expectRevert(abi.encodeWithSelector(SignatoryAccount.RunNotLive.selector, root));
        account.pin(root, digests[1], proof, "");
    }

    function test_ARootStoppedBeforeApprovalCanNeverBeApproved() public {
        (SignatoryAccount.Line[] memory lines,) = _twoBills();
        (bytes32[] memory digests,) = _digests(account, address(token), lines);
        bytes32 root = _root(digests);
        uint64 notAfter = _week();
        bytes memory signature =
            _sign(SEED, _runDigest(account, address(token), lines, notAfter, address(0), bytes32(0)));

        // The brake sees the signed run before it is submitted and blocks it.
        vm.prank(brake);
        account.stopRun(root, "");

        vm.expectRevert(abi.encodeWithSelector(SignatoryAccount.RunNotLive.selector, root));
        account.approveRun(address(token), lines, notAfter, address(0), bytes32(0), signature);
    }

    function test_TheKeyCanReplaceACompromisedBrake() public {
        // A stolen brake key can stall the account by freezing it again and again.
        vm.prank(brake);
        account.freeze("");

        // The owner removes the brake while frozen, then unfreezes for good.
        address newBrake = makeAddr("new brake");
        bytes32 setDigest = _typed(keccak256(abi.encode(account.SET_BRAKE_TYPEHASH(), newBrake, uint256(0))));
        bytes memory signature = _sign(SEED, setDigest);
        account.setBrake(newBrake, signature);
        assertEq(account.brake(), newBrake);
        account.unfreeze(_sign(SEED, _unfreezeDigest(0)));

        vm.prank(brake);
        vm.expectRevert(SignatoryAccount.NotAuthorized.selector);
        account.freeze("");

        // The signed change cannot be replayed, and nobody else can make one.
        vm.expectRevert(SignatoryAccount.InvalidSignature.selector);
        account.setBrake(newBrake, signature);
        bytes memory byBrake =
            _ecdsa(brakeKey, _typed(keccak256(abi.encode(account.SET_BRAKE_TYPEHASH(), brake, uint256(1)))));
        vm.expectRevert(SignatoryAccount.InvalidSignature.selector);
        account.setBrake(brake, byBrake);
    }

    function test_FreezeBlocksEverythingUntilTheKeyUnfreezes() public {
        SignatoryAccount.Line memory payment = _line(supplier, 10 * ONE, keccak256("inv-1"), false);
        bytes memory signature = _inline(account, SEED, _digestOf(payment));

        vm.prank(brake);
        account.freeze("");
        assertTrue(account.frozen());

        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(payment, signature);

        // The brake cannot undo it.
        bytes memory byBrake = _ecdsa(brakeKey, _unfreezeDigest(0));
        vm.expectRevert(SignatoryAccount.InvalidSignature.selector);
        account.unfreeze(byBrake);

        account.unfreeze(_sign(SEED, _unfreezeDigest(0)));
        assertFalse(account.frozen());
        assertEq(account.freezeEpoch(), 1);

        _settle(payment, signature);
        assertEq(token.balanceOf(supplier), 10 * ONE);
    }

    function test_AnOldFreezeSignatureCannotRefreeze() public {
        bytes memory freezeSignature =
            _ecdsa(brakeKey, _typed(keccak256(abi.encode(account.FREEZE_TYPEHASH(), uint256(0)))));
        account.freeze(freezeSignature);
        account.unfreeze(_sign(SEED, _unfreezeDigest(0)));

        vm.expectRevert(SignatoryAccount.NotAuthorized.selector);
        account.freeze(freezeSignature);
    }

    function _unfreezeDigest(uint256 epoch) internal view returns (bytes32) {
        return _typed(keccak256(abi.encode(account.UNFREEZE_TYPEHASH(), epoch)));
    }

    // ------------------------------------------------------- release key (agents)

    function test_RunWithReleaserNeedsAReleaseForEachLine() public {
        (address agent, uint256 agentKey) = makeAddrAndKey("payables agent");
        SignatoryAccount.Line[] memory lines = new SignatoryAccount.Line[](2);
        lines[0] = _line(supplier, 10 * ONE, keccak256("po-1"), false);
        lines[1] = _line(merchant, 20 * ONE, keccak256("po-2"), false);
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, _week(), agent);

        // Without the agent's release the approved line does not settle.
        bytes memory noRelease = _runProof(root, _proof(digests, 0), "");
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(lines[0], noRelease);

        _settle(lines[0], _runProof(root, _proof(digests, 0), _release(agentKey, digests[0])));
        assertEq(token.balanceOf(supplier), 10 * ONE);

        // The agent's key releases what was approved. It cannot redirect it to anyone else.
        SignatoryAccount.Line memory redirected = lines[1];
        redirected.to = agent;
        bytes memory redirect = _runProof(root, _proof(digests, 1), _release(agentKey, _digestOf(redirected)));
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(redirected, redirect);
        assertEq(token.balanceOf(agent), 0);

        // Pinning a line of such a run needs the release as well.
        bytes32[] memory proof = _proof(digests, 1);
        vm.expectRevert(SignatoryAccount.ReleaseRequired.selector);
        account.pin(root, digests[1], proof, "");
        account.pin(root, digests[1], proof, _release(agentKey, digests[1]));
    }

    function _release(uint256 releaserKey, bytes32 digest) internal view returns (bytes memory) {
        return _ecdsa(releaserKey, _typed(keccak256(abi.encode(account.RELEASE_TYPEHASH(), digest))));
    }

    // -------------------------------------------------------- rotation, execute

    function test_KeyRotationVoidsOldRunsAndOldKey() public {
        (SignatoryAccount.Line[] memory lines, bytes32[2] memory orders) = _twoBills();
        (bytes32 root, bytes32[] memory digests) =
            _approve(account, SEED, address(token), lines, _week(), address(0));
        account.pin(root, digests[0], _proof(digests, 0), "");

        bytes memory newKey = _publicKey(OTHER_SEED);
        bytes32 rotateDigest =
            _typed(keccak256(abi.encode(account.ROTATE_TYPEHASH(), keccak256(newKey), uint256(0))));

        // The new key must sign too: a key nobody can sign with would lock the account.
        bytes memory oldSignature = _sign(SEED, rotateDigest);
        vm.expectRevert(SignatoryAccount.InvalidSignature.selector);
        account.rotateKey(newKey, oldSignature, oldSignature);

        account.rotateKey(newKey, oldSignature, _sign(OTHER_SEED, rotateDigest));
        assertEq(account.keyHash(), keccak256(newKey));
        assertEq(account.publicKey(), newKey);
        assertEq(account.keyEpoch(), 1);

        // Runs approved under the old key are dead, including pinned lines.
        assertFalse(account.runLive(root));
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.payOrderExternal(orders[0], lines[0]);

        // The old key no longer signs; the new one does.
        SignatoryAccount.Line memory payment = _line(supplier, ONE, keccak256("after-rotation"), false);
        bytes memory byOldKey = _inline(account, SEED, _digestOf(payment));
        vm.expectRevert("FiatTokenV2: invalid signature");
        this.settleExternal(payment, byOldKey);
        _settle(payment, _inline(account, OTHER_SEED, _digestOf(payment)));
        assertEq(token.balanceOf(supplier), ONE);
    }

    function test_ExecuteRunsSignedCallsOnce() public {
        bytes32 order = keccak256("INV-EXEC");
        SignatoryAccount.Call[] memory calls = new SignatoryAccount.Call[](2);
        calls[0] = SignatoryAccount.Call({
            to: address(token), value: 0, data: abi.encodeCall(IERC20.approve, (address(checkout), 5 * ONE))
        });
        calls[1] = SignatoryAccount.Call({
            to: address(checkout), value: 0, data: abi.encodeCall(Checkout.pay, (order, 5 * ONE))
        });
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory signature = _sign(SEED, account.executeDigest(calls, 0, deadline));

        vm.prank(relayer);
        account.execute(calls, deadline, signature);
        assertEq(checkout.paymentOf(order).payer, address(account));
        assertEq(token.balanceOf(merchant), 5 * ONE);
        assertEq(account.nonce(), 1);

        vm.expectRevert(SignatoryAccount.InvalidSignature.selector);
        account.execute(calls, deadline, signature);
    }

    function test_ExecuteRespectsDeadlineAndFreeze() public {
        SignatoryAccount.Call[] memory calls = new SignatoryAccount.Call[](1);
        calls[0] = SignatoryAccount.Call({to: supplier, value: 0, data: ""});
        uint256 deadline = vm.getBlockTimestamp() + 1 hours;
        bytes memory signature = _sign(SEED, account.executeDigest(calls, 0, deadline));

        vm.prank(brake);
        account.freeze("");
        vm.expectRevert(SignatoryAccount.AccountFrozen.selector);
        account.execute(calls, deadline, signature);

        account.unfreeze(_sign(SEED, _unfreezeDigest(0)));
        vm.warp(deadline + 1);
        vm.expectRevert(SignatoryAccount.Expired.selector);
        account.execute(calls, deadline, signature);
    }

    // ---------------------------------------------------------------- ERC-1271

    function test_IsValidSignatureRejectsGarbage() public view {
        bytes32 digest = keccak256("anything");
        assertEq(account.isValidSignature(digest, ""), INVALID);
        assertEq(account.isValidSignature(digest, new bytes(65)), INVALID);
        assertEq(account.isValidSignature(digest, abi.encodePacked(bytes1(0x01), new bytes(3309))), INVALID);
        assertEq(account.isValidSignature(digest, abi.encodePacked(bytes1(0x01), new bytes(64))), INVALID);
        assertEq(account.isValidSignature(digest, abi.encodePacked(bytes1(0x03), new bytes(64))), INVALID);
        assertEq(
            account.isValidSignature(digest, _runProof(keccak256("no such run"), new bytes32[](0), "")),
            INVALID
        );
    }

    // -------------------------------------------------------------------- gas

    function test_GasReport() public {
        SignatoryAccount.Line memory payment = _line(supplier, ONE, keccak256("gas-inline"), false);
        bytes memory inlineSignature = _inline(account, SEED, _digestOf(payment));
        uint256 before = gasleft();
        _settle(payment, inlineSignature);
        emit log_named_uint("inline payment (one ML-DSA-65 check)", before - gasleft());

        SignatoryAccount.Line[] memory lines = new SignatoryAccount.Line[](10);
        for (uint256 i = 0; i < 10; ++i) {
            lines[i] = _line(supplier, ONE, keccak256(abi.encode("gas-run", i)), false);
        }
        (bytes32[] memory digests,) = _digests(account, address(token), lines);
        bytes32 root = _root(digests);
        uint64 notAfter = _week();
        bytes memory runSignature =
            _sign(SEED, _runDigest(account, address(token), lines, notAfter, address(0), bytes32(0)));
        before = gasleft();
        account.approveRun(address(token), lines, notAfter, address(0), bytes32(0), runSignature);
        emit log_named_uint("approve a 10-line run (one ML-DSA-65 check)", before - gasleft());

        bytes memory proof = _runProof(root, _proof(digests, 3), "");
        before = gasleft();
        _settle(lines[3], proof);
        emit log_named_uint("settle one line of that run (no ML-DSA-65 check)", before - gasleft());
    }

    // ---- external wrappers, so vm.expectRevert applies to the whole settlement ----

    function settleExternal(SignatoryAccount.Line memory line, bytes memory signature) external {
        _settle(line, signature);
    }

    function payOrderExternal(bytes32 order, SignatoryAccount.Line memory line) external {
        _payOrder(order, line);
    }
}
