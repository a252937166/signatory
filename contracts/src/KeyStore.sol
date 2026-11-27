// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title KeyStore
/// @notice Stores an ML-DSA-65 public key (1,952 bytes) as the code of a tiny data contract.
/// @dev Reading 1,952 bytes of code costs a few thousand gas; reading them from storage would
///      take 61 cold slots. The data contract's code is `0x00 ‖ key`: the leading STOP makes it
///      inert if anyone calls it. The address is CREATE2-derived from the key hash, so the same
///      key always lands at the same pointer for a given deployer.
library KeyStore {
    uint256 internal constant KEY_LENGTH = 1952;

    error InvalidKeyLength(uint256 length);
    error KeyWriteFailed();

    /// @notice Writes `key` and returns the data contract's address. Reuses it if already written.
    function write(bytes calldata key) internal returns (address pointer) {
        if (key.length != KEY_LENGTH) revert InvalidKeyLength(key.length);
        bytes32 keyHash = keccak256(key);
        // PUSH2 size, DUP1, PUSH1 10, RETURNDATASIZE, CODECOPY, RETURNDATASIZE, RETURN ‖ STOP ‖ key
        bytes memory initCode =
            abi.encodePacked(hex"61", uint16(KEY_LENGTH + 1), hex"80600a3d393df3", hex"00", key);
        pointer = address(
            uint160(
                uint256(
                    keccak256(abi.encodePacked(bytes1(0xff), address(this), keyHash, keccak256(initCode)))
                )
            )
        );
        if (pointer.code.length == KEY_LENGTH + 1) return pointer;
        address created;
        assembly ("memory-safe") {
            created := create2(0, add(initCode, 0x20), mload(initCode), keyHash)
        }
        if (created != pointer || pointer.code.length != KEY_LENGTH + 1) revert KeyWriteFailed();
    }

    /// @notice Reads the key back from a pointer written by `write`.
    function read(address pointer) internal view returns (bytes memory key) {
        key = new bytes(KEY_LENGTH);
        assembly ("memory-safe") {
            extcodecopy(pointer, add(key, 0x20), 1, KEY_LENGTH)
        }
    }
}
