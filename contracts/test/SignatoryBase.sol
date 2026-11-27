// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {SignatoryAccount} from "../src/SignatoryAccount.sol";
import {SignatoryFactory} from "../src/SignatoryFactory.sol";

/// @notice The FiatToken v2.2 surface the tests call (tUSD8 on Aevum, FiatTokenMock locally).
interface IFiatToken {
    function balanceOf(address) external view returns (uint256);
    function allowance(address owner, address spender) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function authorizationState(address authorizer, bytes32 nonce) external view returns (bool);
    function nonces(address owner) external view returns (uint256);
    // solhint-disable-next-line func-name-mixedcase
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function transferWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        bytes memory signature
    ) external;
    function transferWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external;
    function cancelAuthorization(address authorizer, bytes32 nonce, bytes memory signature) external;
    function permit(address owner, address spender, uint256 value, uint256 deadline, bytes memory signature)
        external;
}

/// @notice Shared setup: the pinned ML-DSA-65 verifier bytecode, real ML-DSA-65 signatures
///         (through test/ffi/pq.mjs) and the same Merkle construction the account uses.
abstract contract SignatoryBase is Test {
    bytes32 internal constant SEED = keccak256("signatory test key");
    bytes32 internal constant OTHER_SEED = keccak256("another key");

    address internal verifier;
    SignatoryFactory internal factory;

    function _deployVerifier() internal returns (address deployed) {
        bytes memory runtime =
            vm.parseBytes(string.concat("0x", vm.trim(vm.readFile("verifier/mldsa65-v3.hex"))));
        // PUSH2 len, DUP1, PUSH1 12, PUSH1 0, CODECOPY, PUSH1 0, RETURN ‖ runtime
        bytes memory initCode =
            abi.encodePacked(hex"61", uint16(runtime.length), hex"80600c6000396000f3", runtime);
        assembly {
            deployed := create(0, add(initCode, 0x20), mload(initCode))
        }
        require(deployed != address(0) && deployed.code.length == runtime.length, "verifier deploy failed");
    }

    // ---- ML-DSA-65 through node ----

    function _publicKey(bytes32 seed) internal returns (bytes memory) {
        string[] memory cmd = new string[](4);
        cmd[0] = "node";
        cmd[1] = "test/ffi/pq.mjs";
        cmd[2] = "pk";
        cmd[3] = vm.toString(seed);
        return vm.ffi(cmd);
    }

    function _sign(bytes32 seed, bytes32 message) internal returns (bytes memory) {
        string[] memory cmd = new string[](5);
        cmd[0] = "node";
        cmd[1] = "test/ffi/pq.mjs";
        cmd[2] = "sign";
        cmd[3] = vm.toString(seed);
        cmd[4] = vm.toString(message);
        return vm.ffi(cmd);
    }

    // ---- signature blobs for isValidSignature ----

    function _inline(SignatoryAccount account, bytes32 seed, bytes32 tokenDigest)
        internal
        returns (bytes memory)
    {
        return abi.encodePacked(bytes1(0x01), _sign(seed, account.authorizeDigest(tokenDigest)));
    }

    function _runProof(bytes32 root, bytes32[] memory proof, bytes memory releaserSignature)
        internal
        pure
        returns (bytes memory)
    {
        return abi.encodePacked(bytes1(0x02), abi.encode(root, proof, releaserSignature));
    }

    // ---- lines and runs ----

    function _line(address to, uint256 value, bytes32 nonce, bool pull)
        internal
        view
        returns (SignatoryAccount.Line memory)
    {
        return SignatoryAccount.Line({
            to: to,
            value: value,
            validAfter: 0,
            validBefore: uint64(block.timestamp + 30 days),
            nonce: nonce,
            pull: pull,
            ref: nonce
        });
    }

    function _digests(SignatoryAccount account, address token, SignatoryAccount.Line[] memory lines)
        internal
        view
        returns (bytes32[] memory digests, uint256 total)
    {
        digests = new bytes32[](lines.length);
        for (uint256 i = 0; i < lines.length; ++i) {
            digests[i] = account.lineDigest(token, lines[i]);
            total += lines[i].value;
        }
    }

    /// @dev keccak256 of the lines' references in order, as the account computes it.
    function _refs(SignatoryAccount.Line[] memory lines) internal pure returns (bytes32) {
        bytes32[] memory references = new bytes32[](lines.length);
        for (uint256 i = 0; i < lines.length; ++i) {
            references[i] = lines[i].ref;
        }
        return keccak256(abi.encodePacked(references));
    }

    function _runDigest(
        SignatoryAccount account,
        address token,
        SignatoryAccount.Line[] memory lines,
        uint64 notAfter,
        address releaser,
        bytes32 memo
    ) internal view returns (bytes32) {
        (bytes32[] memory digests, uint256 total) = _digests(account, token, lines);
        return
            account.runDigest(
                token, _root(digests), _refs(lines), total, lines.length, notAfter, releaser, memo
            );
    }

    function _approve(
        SignatoryAccount account,
        bytes32 seed,
        address token,
        SignatoryAccount.Line[] memory lines,
        uint64 notAfter,
        address releaser
    ) internal returns (bytes32 root, bytes32[] memory digests) {
        (digests,) = _digests(account, token, lines);
        root = _root(digests);
        bytes32 memo = bytes32("supplier run");
        bytes memory signature = _sign(seed, _runDigest(account, token, lines, notAfter, releaser, memo));
        bytes32 returned = account.approveRun(token, lines, notAfter, releaser, memo, signature);
        assertEq(returned, root, "contract and test disagree on the Merkle root");
    }

    // ---- Merkle tree, mirroring SignatoryAccount._merkleRoot ----

    function _leaf(bytes32 digest) internal pure returns (bytes32) {
        return keccak256(abi.encode(digest));
    }

    function _pair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encode(a, b)) : keccak256(abi.encode(b, a));
    }

    function _root(bytes32[] memory digests) internal pure returns (bytes32) {
        (bytes32 root,) = _tree(digests, 0);
        return root;
    }

    function _proof(bytes32[] memory digests, uint256 index) internal pure returns (bytes32[] memory) {
        (, bytes32[] memory proof) = _tree(digests, index);
        return proof;
    }

    function _tree(bytes32[] memory digests, uint256 index)
        private
        pure
        returns (bytes32 root, bytes32[] memory proof)
    {
        uint256 n = digests.length;
        bytes32[] memory nodes = new bytes32[](n);
        for (uint256 i = 0; i < n; ++i) {
            nodes[i] = _leaf(digests[i]);
        }
        bytes32[] memory buffer = new bytes32[](32);
        uint256 depth;
        while (n > 1) {
            uint256 sibling = index ^ 1;
            if (sibling < n) buffer[depth++] = nodes[sibling];
            uint256 half = n / 2;
            for (uint256 i = 0; i < half; ++i) {
                nodes[i] = _pair(nodes[2 * i], nodes[2 * i + 1]);
            }
            if (n % 2 == 1) {
                nodes[half] = nodes[n - 1];
                n = half + 1;
            } else {
                n = half;
            }
            index /= 2;
        }
        root = nodes[0];
        proof = new bytes32[](depth);
        for (uint256 i = 0; i < depth; ++i) {
            proof[i] = buffer[i];
        }
    }
}
