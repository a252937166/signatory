// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SignatoryBase} from "./SignatoryBase.sol";

/// @notice Runs the upstream ML-DSA-65 test vectors (eth-act/ml-dsa-fv, vectors/mldsa65) against
///         the pinned verifier bytecode under Shanghai rules, and checks that keys and
///         signatures made by our own tooling verify the same way.
contract VerifierTest is SignatoryBase {
    function setUp() public {
        verifier = _deployVerifier();
    }

    function test_PinnedBytecodeIsTheUpstreamArtifact() public view {
        // SHA-256 of the runtime bytes. The hex file's own SHA-256 is pinned upstream in
        // scripts/opt_selftest.py (V3_SHA256[65]); see verifier/PROVENANCE.md.
        assertEq(verifier.code.length, 23422);
        assertEq(sha256(verifier.code), 0x20b7b62dbeccab0b5255fb8202c37233611b10aeb7bb9dd4010d2f2817ee291a);
    }

    function test_UpstreamVectors() public {
        string memory path = "test/fixtures/mldsa65-calldata.txt";
        uint256 valid;
        uint256 invalid;
        while (true) {
            string memory row = vm.readLine(path);
            if (bytes(row).length == 0) break;
            string[] memory fields = vm.split(row, " ");
            // "<calldata hex> <0|1> <label…>". One vector has empty calldata, written as "-".
            bytes memory input =
                bytes(fields[0]).length < 2 ? bytes("") : vm.parseBytes(string.concat("0x", fields[0]));
            bool expected = keccak256(bytes(fields[1])) == keccak256("1");

            (bool success, bytes memory output) = verifier.staticcall(input);
            bool accepted = success && output.length == 32 && abi.decode(output, (uint256)) == 1;
            assertEq(accepted, expected, row);
            expected ? ++valid : ++invalid;
        }
        assertEq(valid, 15);
        assertEq(invalid, 42);
    }

    function test_SignaturesFromOurSignerVerify() public {
        bytes memory publicKey = _publicKey(SEED);
        assertEq(publicKey.length, 1952);
        bytes32 message = keccak256("pay 0.1 tUSD8 to the supplier");
        bytes memory signature = _sign(SEED, message);
        assertEq(signature.length, 3309);

        assertTrue(_check(publicKey, signature, message));
        assertFalse(_check(publicKey, signature, keccak256("pay 100 tUSD8 to the attacker")));
        assertFalse(_check(_publicKey(OTHER_SEED), signature, message));

        signature[100] ^= 0x01;
        assertFalse(_check(publicKey, signature, message));
    }

    function test_GasOfOneVerification() public {
        bytes memory input =
            abi.encodePacked(_publicKey(SEED), _sign(SEED, bytes32(uint256(1))), bytes32(uint256(1)));
        uint256 before = gasleft();
        (bool success,) = verifier.staticcall(input);
        emit log_named_uint("ML-DSA-65 verification, 32-byte message", before - gasleft());
        assertTrue(success);
    }

    function _check(bytes memory publicKey, bytes memory signature, bytes32 message)
        private
        view
        returns (bool)
    {
        (bool success, bytes memory output) =
            verifier.staticcall(abi.encodePacked(publicKey, signature, message));
        return success && output.length == 32 && abi.decode(output, (uint256)) == 1;
    }
}
