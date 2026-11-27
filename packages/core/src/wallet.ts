import { mnemonicToAccount, type HDAccount } from "viem/accounts";
import { bytesToHex, type Hex } from "viem";
import { keyHashOf, pqKeyFromMnemonic, type PqKeyPair } from "./pq";

/**
 * One mnemonic, two accounts.
 *
 * The same words give the address a business holds today (secp256k1, BIP-44 m/44'/60'/0'/0/0)
 * and the ML-DSA-65 key that controls its Signatory account. The Signatory account's address is
 * derived on-chain from `keyHash` by the factory.
 */
export interface SignatoryWallet {
  /** Today's account: an ordinary ECDSA key. Used only to move funds out of it. */
  legacy: HDAccount;
  /** The post-quantum key pair. `secretKey` never leaves the device that derived it. */
  pq: PqKeyPair;
  /** ML-DSA-65 public key, 1,952 bytes. */
  publicKey: Hex;
  /** keccak256(publicKey). */
  keyHash: Hex;
}

export function walletFromMnemonic(mnemonic: string): SignatoryWallet {
  const normalized = mnemonic.trim().split(/\s+/).join(" ");
  const pq = pqKeyFromMnemonic(normalized);
  return {
    legacy: mnemonicToAccount(normalized),
    pq,
    publicKey: bytesToHex(pq.publicKey),
    keyHash: keyHashOf(pq.publicKey),
  };
}
