/**
 * Checks that the browser signer and QDay's Go SDK are the same signer.
 *
 * For a few fresh mnemonics made by the SDK:
 *   1. the SDK and the browser derivation give the same ML-DSA-65 public key,
 *   2. the browser implementation verifies the SDK's signature,
 *   3. the SDK verifies the browser implementation's signature,
 *   4. the verifier contract on Aevum accepts both, and rejects one for another message.
 *
 *   pnpm --filter @signatory/scripts compat        (needs `make signer`; reads the chain, sends nothing)
 */
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { bytesToHex, concat, keccak256, toHex, type Hex } from "viem";
import { pqKeyFromMnemonic, pqSign, pqVerify, type Deployment } from "@signatory/core";
import { ROOT, log, publicClient, readJson } from "./lib";

const SIGNER = resolve(ROOT, "signer/bin/signatory");
const sdk = (args: string[], mnemonic?: string) =>
  execFileSync(SIGNER, args, { env: { ...process.env, ...(mnemonic ? { SIGNATORY_MNEMONIC: mnemonic } : {}) }, encoding: "utf8" }).trim();

async function onChain(verifier: Hex, publicKey: Hex, signature: Hex, message: Hex): Promise<boolean> {
  try {
    const { data } = await publicClient.call({ to: verifier, data: concat([publicKey, signature, message]) });
    return data !== undefined && BigInt(data) === 1n;
  } catch {
    return false;
  }
}

async function main() {
  const { verifier } = readJson<Deployment>("deployments/aevum.json", {} as Deployment);
  log(`SDK: ${JSON.stringify(JSON.parse(sdk(["version"])))}`);
  let failures = 0;
  const check = (label: string, ok: boolean) => {
    log(`  ${ok ? "✓" : "✗"} ${label}`);
    if (!ok) failures++;
  };

  for (let round = 1; round <= 3; round++) {
    const mnemonic = sdk(["new-mnemonic", "--words", "24"]);
    const message = keccak256(toHex(`signatory compat ${round}`));
    const other = keccak256(toHex(`another message ${round}`));
    log(`mnemonic ${round} (made by the SDK, discarded after this run)`);

    const sdkKey = sdk(["public-key"], mnemonic) as Hex;
    const browser = pqKeyFromMnemonic(mnemonic);
    const browserKey = bytesToHex(browser.publicKey);
    check("same public key from the SDK and from the browser derivation", sdkKey === browserKey);

    const sdkSignature = sdk(["sign", "--message", message], mnemonic) as Hex;
    const browserSignature = pqSign(message, browser.secretKey);
    check("browser implementation verifies the SDK's signature", pqVerify(sdkSignature, message, browser.publicKey));
    let sdkAccepts = false;
    try {
      sdkAccepts = sdk(["verify", "--message", message, "--signature", browserSignature, "--public-key", sdkKey]) === "true";
    } catch {
      sdkAccepts = false;
    }
    check("SDK verifies the browser implementation's signature", sdkAccepts);

    if (verifier) {
      check("verifier on Aevum accepts the SDK's signature", await onChain(verifier, sdkKey, sdkSignature, message));
      check("verifier on Aevum accepts the browser's signature", await onChain(verifier, sdkKey, browserSignature, message));
      check("verifier on Aevum rejects it for another message", !(await onChain(verifier, sdkKey, sdkSignature, other)));
    }
  }
  if (failures) throw new Error(`${failures} check(s) failed`);
  log("all checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
