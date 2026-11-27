import assert from "node:assert/strict";
import { test } from "node:test";
import { bytesToHex, keccak256, toHex } from "viem";
import { fingerprint, keyHashOf, ML_DSA_65, pqKeyFromMnemonic, pqSign, pqVerify, walletFromMnemonic } from "../src/index";

// The standard BIP-39 test mnemonic: public, never used for anything of value.
const MNEMONIC = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

test("derivation matches qday-pqc-sdk's GenerateFromMnemonic for the BIP-39 test mnemonic", () => {
  // Public key produced by `SIGNATORY_MNEMONIC="abandon … about" signer/bin/signatory public-key`
  // (qday-pqc-sdk at d702532, liboqs 0.16.0). `make compat` repeats the comparison live.
  const { publicKey } = pqKeyFromMnemonic(MNEMONIC);
  assert.equal(publicKey.length, ML_DSA_65.publicKeyBytes);
  assert.equal(bytesToHex(publicKey).slice(0, 34), "0x2ed458f0cc4cd6269f0242ae8519b21b");
});

test("derivation is deterministic and ignores spacing", () => {
  const a = pqKeyFromMnemonic(MNEMONIC);
  const b = pqKeyFromMnemonic(`  ${MNEMONIC.replaceAll(" ", "   ")}  `);
  assert.deepEqual(a.publicKey, b.publicKey);
  assert.throws(() => pqKeyFromMnemonic("not a mnemonic at all"));
});

test("signatures verify for their message and key only", () => {
  const key = pqKeyFromMnemonic(MNEMONIC);
  const digest = keccak256(toHex("pay 0.30 tUSD8 to the supplier"));
  const signature = pqSign(digest, key.secretKey);
  assert.equal((signature.length - 2) / 2, ML_DSA_65.signatureBytes);
  assert.ok(pqVerify(signature, digest, key.publicKey));
  assert.ok(!pqVerify(signature, keccak256(toHex("pay 300 tUSD8 to someone else")), key.publicKey));
  const other = pqKeyFromMnemonic("legal winner thank year wave sausage worth useful legal winner thank yellow");
  assert.ok(!pqVerify(signature, digest, other.publicKey));
  assert.throws(() => pqSign("0x1234", key.secretKey));
});

test("one mnemonic gives today's wallet and the account key", () => {
  const wallet = walletFromMnemonic(MNEMONIC);
  assert.equal(wallet.legacy.address, "0x9858EfFD232B4033E47d90003D41EC34EcaEda94");
  assert.equal(wallet.keyHash, keyHashOf(wallet.publicKey));
  assert.match(fingerprint(wallet.keyHash), /^[0-9a-f]{4}( [0-9a-f]{4}){3}$/);
});
