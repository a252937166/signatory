/**
 * The creation code of each contract, and the address it lands at.
 *
 * Everything is deployed through the standard CREATE2 deployer with salt 0, so an address is a
 * hash of the creation code and constructor arguments and of nothing else. `deploy.ts` uses this
 * to deploy; `verify.ts` uses it to show that what is on Aevum was created from this source.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { concat, encodeAbiParameters, getContractAddress, numberToHex, zeroHash, type Address, type Hex } from "viem";
import { CREATE2_DEPLOYER, TUSD8 } from "@signatory/core";
import { ROOT } from "./lib";

const VERIFIER_HEX_SHA256 = "00d80d9705f83e6ba7bb7ad457d27013163b75a57b7cde99f3f23c949cb53a3b"; // upstream V3_SHA256[65]
export const SALT = zeroHash;

interface Artifact {
  bytecode: { object: Hex };
  deployedBytecode: { object: Hex; immutableReferences?: Record<string, { start: number; length: number }[]> };
}

/** A compiled contract from `contracts/out`. Run `make build` first. */
export function artifact(name: string, file = name): Artifact {
  return JSON.parse(readFileSync(resolve(ROOT, `contracts/out/${file}.sol/${name}.json`), "utf8")) as Artifact;
}

/** The ML-DSA-65 verifier's runtime bytecode: the upstream artifact, checked against upstream's own hash. */
export function verifierRuntime(): Hex {
  const text = readFileSync(resolve(ROOT, "contracts/verifier/mldsa65-v3.hex"), "utf8");
  const digest = createHash("sha256").update(text).digest("hex");
  if (digest !== VERIFIER_HEX_SHA256) throw new Error("contracts/verifier/mldsa65-v3.hex is not the upstream artifact.");
  return `0x${text.trim()}` as Hex;
}

export function verifierInitCode(): Hex {
  const runtime = verifierRuntime();
  const length = (runtime.length - 2) / 2;
  // PUSH2 length, DUP1, PUSH1 12, PUSH1 0, CODECOPY, PUSH1 0, RETURN ‖ runtime
  return concat(["0x61", numberToHex(length, { size: 2 }), "0x80600c6000396000f3", runtime]);
}

export const create2Address = (initCode: Hex): Address =>
  getContractAddress({ opcode: "CREATE2", from: CREATE2_DEPLOYER, salt: SALT, bytecode: initCode });

/** What a deployment for `merchant` consists of: three creation codes and the addresses they give. */
export function deploymentPlan(merchant: Address) {
  const verifierInit = verifierInitCode();
  const verifier = create2Address(verifierInit);
  const factoryInit = concat([artifact("SignatoryFactory").bytecode.object, encodeAbiParameters([{ type: "address" }], [verifier])]);
  const factory = create2Address(factoryInit);
  const checkoutInit = concat([
    artifact("Checkout").bytecode.object,
    encodeAbiParameters([{ type: "address" }, { type: "address" }], [TUSD8, merchant]),
  ]);
  const checkout = create2Address(checkoutInit);
  return { verifier, verifierInit, factory, factoryInit, checkout, checkoutInit };
}
