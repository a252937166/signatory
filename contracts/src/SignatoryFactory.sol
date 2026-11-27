// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {KeyStore} from "./KeyStore.sol";
import {SignatoryAccount} from "./SignatoryAccount.sol";

/// @title SignatoryFactory
/// @notice Creates Signatory accounts at addresses that depend only on the ML-DSA-65 public key,
///         the brake and a salt. The address is known, and can receive tUSD8, before the
///         account exists on-chain.
/// @dev Creation needs no signature: whoever submits it cannot change what the account is,
///      because every parameter is part of the address.
contract SignatoryFactory {
    address public immutable IMPLEMENTATION;
    /// @notice Number of accounts this factory has created.
    uint256 public accountCount;

    event AccountCreated(
        address indexed account,
        bytes32 indexed keyHash,
        address indexed brake,
        address keyPointer,
        bytes32 salt
    );

    constructor(address verifier_) {
        IMPLEMENTATION = address(new SignatoryAccount(verifier_));
    }

    /// @notice ML-DSA-65 verifier every account created here uses.
    function verifier() external view returns (address) {
        return SignatoryAccount(payable(IMPLEMENTATION)).VERIFIER();
    }

    /// @notice Creates the account for `publicKey`, or returns it if it already exists.
    /// @param publicKey ML-DSA-65 public key, 1,952 bytes.
    /// @param brake Ordinary key that may only stop payments. Zero for none.
    /// @param salt Lets one key hold several accounts.
    function createAccount(bytes calldata publicKey, address brake, bytes32 salt)
        external
        returns (address account)
    {
        bytes32 keyHash = keccak256(publicKey);
        bytes32 cloneSalt = _salt(keyHash, brake, salt);
        account = Clones.predictDeterministicAddress(IMPLEMENTATION, cloneSalt, address(this));
        if (account.code.length != 0) return account;

        address keyPointer = KeyStore.write(publicKey);
        Clones.cloneDeterministic(IMPLEMENTATION, cloneSalt);
        SignatoryAccount(payable(account)).initialize(keyPointer, brake);
        ++accountCount;
        emit AccountCreated(account, keyHash, brake, keyPointer, salt);
    }

    /// @notice The address `createAccount` will produce for a key with hash `keyHash`.
    function predict(bytes32 keyHash, address brake, bytes32 salt) external view returns (address) {
        return Clones.predictDeterministicAddress(IMPLEMENTATION, _salt(keyHash, brake, salt), address(this));
    }

    function _salt(bytes32 keyHash, address brake, bytes32 salt) private pure returns (bytes32) {
        return keccak256(abi.encode(keyHash, brake, salt));
    }
}
