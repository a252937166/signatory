/**
 * Shows that the contracts on Aevum testnet were created from the source in this repository.
 *
 * The organizers' explorer cannot verify source at the moment, so this does the equivalent by
 * hand. Every contract here went through the standard CREATE2 deployer with salt 0, which makes
 * its address a hash of its creation code and constructor arguments. So:
 *
 *   1. the address computed from a fresh build must equal the address on record, and
 *   2. the code at that address must equal the build's runtime code (immutables aside).
 *
 * The verifier is checked byte for byte against the upstream artifact in contracts/verifier.
 * Nothing is sent; this only reads.
 *
 *   make verify
 */
import { keccak256, type Address, type Hex } from "viem";
import { signatoryFactoryAbi, type Deployment } from "@signatory/core";
import { artifact, deploymentPlan, verifierRuntime } from "./initcode";
import { log, publicClient, readJson } from "./lib";

type Outcome = { what: string; ok: boolean; detail: string };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Runtime code with the immutables blanked, so a build can be compared with a deployment. */
function withoutImmutables(code: Hex, name: string): Hex {
  const references = artifact(name).deployedBytecode.immutableReferences ?? {};
  const bytes = code.slice(2).split("");
  for (const ranges of Object.values(references)) {
    for (const { start, length } of ranges) bytes.fill("0", start * 2, (start + length) * 2);
  }
  return `0x${bytes.join("")}`;
}

async function codeAt(address: Address): Promise<Hex> {
  return (await publicClient.getCode({ address })) ?? "0x";
}

async function runtimeMatches(address: Address, name: string): Promise<Outcome> {
  const deployed = await codeAt(address);
  const built = artifact(name).deployedBytecode.object;
  const ok = deployed !== "0x" && same(withoutImmutables(deployed, name), withoutImmutables(built, name));
  return {
    what: `${name} runtime code at ${address}`,
    ok,
    detail: ok
      ? `${(deployed.length - 2) / 2} bytes, equal to this build`
      : deployed === "0x"
        ? "no code there"
        : "differs from this build",
  };
}

async function main() {
  const record = readJson<Deployment | null>("deployments/aevum.json", null);
  if (!record) throw new Error("deployments/aevum.json is missing.");
  const plan = deploymentPlan(record.merchant);
  const outcomes: Outcome[] = [];
  const address = (what: string, computed: Address, recorded: Address) =>
    outcomes.push({
      what: `${what} address`,
      ok: same(computed, recorded),
      detail: same(computed, recorded) ? `${recorded}, as computed from the creation code` : `computed ${computed}, on record ${recorded}`,
    });

  log(`chain ${await publicClient.getChainId()}, reading only\n`);

  address("verifier", plan.verifier, record.verifier);
  const verifierCode = await codeAt(record.verifier);
  outcomes.push({
    what: `verifier runtime code at ${record.verifier}`,
    ok: same(verifierCode, verifierRuntime()),
    detail: same(verifierCode, verifierRuntime())
      ? `${(verifierCode.length - 2) / 2} bytes, equal to contracts/verifier/mldsa65-v3.hex (keccak ${keccak256(verifierCode).slice(0, 18)}…)`
      : "differs from contracts/verifier/mldsa65-v3.hex",
  });

  address("SignatoryFactory", plan.factory, record.factory);
  outcomes.push(await runtimeMatches(record.factory, "SignatoryFactory"));
  const [bound, implementation] = await Promise.all([
    publicClient.readContract({ address: record.factory, abi: signatoryFactoryAbi, functionName: "verifier" }),
    publicClient.readContract({ address: record.factory, abi: signatoryFactoryAbi, functionName: "IMPLEMENTATION" }),
  ]);
  outcomes.push({
    what: "the factory's verifier",
    ok: same(bound, record.verifier),
    detail: same(bound, record.verifier) ? "is the verifier above" : `is ${bound}`,
  });
  outcomes.push({
    what: "the factory's account implementation",
    ok: same(implementation, record.implementation),
    detail: same(implementation, record.implementation)
      ? `${implementation}, as on record`
      : `is ${implementation}, on record ${record.implementation}`,
  });
  outcomes.push(await runtimeMatches(record.implementation, "SignatoryAccount"));

  address("Checkout", plan.checkout, record.checkout);
  outcomes.push(await runtimeMatches(record.checkout, "Checkout"));

  for (const outcome of outcomes) log(`${outcome.ok ? "ok  " : "FAIL"}  ${outcome.what}: ${outcome.detail}`);
  const failed = outcomes.filter((outcome) => !outcome.ok).length;
  log(
    failed === 0
      ? `\nAll ${outcomes.length} checks pass: what is deployed was created from this source.`
      : `\n${failed} of ${outcomes.length} checks failed.`,
  );
  if (failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
