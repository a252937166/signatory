import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { shake256 } from "@noble/hashes/sha3.js";
import { mnemonicToSeedSync, generateMnemonic, validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { bytesToHex, hexToBytes, keccak256, type Hex } from "viem";

/** ML-DSA-65 (FIPS 204), the scheme QDay's SDK defaults to. */
export const ML_DSA_65 = {
  name: "ML-DSA-65",
  publicKeyBytes: 1952,
  signatureBytes: 3309,
  nistLevel: 3,
} as const;

export interface PqKeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

/**
 * The ML-DSA-65 key pair qday-pqc-sdk's `GenerateFromMnemonic` derives from a mnemonic.
 *
 * The SDK seeds liboqs key generation from SHAKE256("qday-pqc-sdk/v1/" ‖ algorithm ‖ 0x00 ‖
 * BIP-39 seed). ML-DSA key generation draws exactly 32 random bytes, so those first 32 bytes
 * of the stream are the FIPS 204 key-generation seed. `scripts/src/compat.ts` checks this
 * against the Go SDK itself: same public key, and each side verifies the other's signatures.
 */
export function pqKeyFromMnemonic(mnemonic: string, passphrase = ""): PqKeyPair {
  const normalized = mnemonic.trim().split(/\s+/).join(" ");
  if (!validateMnemonic(normalized, wordlist)) throw new Error("Not a valid BIP-39 English mnemonic.");
  const seed = mnemonicToSeedSync(normalized, passphrase);
  const text = new TextEncoder();
  const xi = shake256
    .create({ dkLen: 32 })
    .update(text.encode("qday-pqc-sdk/v1/"))
    .update(text.encode(ML_DSA_65.name))
    .update(Uint8Array.of(0))
    .update(seed)
    .digest();
  const { publicKey, secretKey } = ml_dsa65.keygen(xi);
  seed.fill(0);
  xi.fill(0);
  return { publicKey, secretKey };
}

/** A fresh 24-word mnemonic. */
export function newMnemonic(): string {
  return generateMnemonic(wordlist, 256);
}

export function isValidMnemonic(mnemonic: string): boolean {
  return validateMnemonic(mnemonic.trim().split(/\s+/).join(" "), wordlist);
}

/** Signs a 32-byte digest. Pure ML-DSA with an empty context, as `pqc.Signer.Sign` does. */
export function pqSign(digest: Hex, secretKey: Uint8Array): Hex {
  const message = hexToBytes(digest);
  if (message.length !== 32) throw new Error("Signatory accounts sign 32-byte digests.");
  return bytesToHex(ml_dsa65.sign(message, secretKey));
}

export function pqVerify(signature: Hex, digest: Hex, publicKey: Uint8Array | Hex): boolean {
  const key = typeof publicKey === "string" ? hexToBytes(publicKey) : publicKey;
  try {
    return ml_dsa65.verify(hexToBytes(signature), hexToBytes(digest), key);
  } catch {
    return false;
  }
}

/** keccak256 of the public key: what the factory uses to derive the account address. */
export function keyHashOf(publicKey: Uint8Array | Hex): Hex {
  return keccak256(typeof publicKey === "string" ? publicKey : bytesToHex(publicKey));
}

/** Short, readable form of a key hash for display: `a1b2 c3d4 e5f6 0718`. */
export function fingerprint(keyHash: Hex): string {
  return keyHash.slice(2, 18).match(/.{4}/g)!.join(" ");
}
