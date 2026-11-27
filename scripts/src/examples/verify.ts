/**
 * Check a post-quantum signature on Aevum. It only reads: no key of yours, no gas.
 *
 *   pnpm example:verify
 */
import { bytesToHex, concat, createPublicClient, http, keccak256, toHex, type Hex } from "viem";
import { aevumTestnet, deployment, newMnemonic, pqKeyFromMnemonic, pqSign } from "@signatory/core";

const client = createPublicClient({ chain: aevumTestnet, transport: http() });

// 1. An ML-DSA-65 key, derived from a mnemonic the way QDay's PQC SDK derives it.
const key = pqKeyFromMnemonic(newMnemonic());

// 2. Sign a 32-byte message with it.
const message = keccak256(toHex("hello, Aevum"));
const signature = pqSign(message, key.secretKey);

// 3. Ask the verifier contract: public key ‖ signature ‖ message. It answers 1 or 0.
async function accepted(what: Hex): Promise<boolean> {
  const call = concat([bytesToHex(key.publicKey), signature, what]);
  const { data } = await client.call({ to: deployment.verifier, data: call });
  return data !== undefined && BigInt(data) === 1n;
}

console.log("the signed message:", await accepted(message));
console.log("another message:   ", await accepted(keccak256(toHex("hello, Aevum!"))));
