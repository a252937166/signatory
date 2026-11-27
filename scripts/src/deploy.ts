/**
 * Deploys the three contracts through the standard CREATE2 deployer, so their addresses depend
 * only on their bytecode and constructor arguments:
 *
 *   1. the ML-DSA-65 verifier (eth-act/ml-dsa-fv v3 runtime bytecode, unmodified),
 *   2. SignatoryFactory (which creates the account implementation in its constructor),
 *   3. the organizers' starter-kit Checkout, unmodified, paying the demo merchant.
 *
 * Re-running is safe: anything already at its address is left alone.
 *
 *   scripts/with-keys.sh pnpm --filter @signatory/scripts deploy            # Aevum testnet
 *   CHAIN=fork scripts/with-keys.sh pnpm --filter @signatory/scripts deploy # local fork
 */
import { concat, type Address, type Hex } from "viem";
import { CREATE2_DEPLOYER, TUSD8, signatoryFactoryAbi, type Deployment } from "@signatory/core";
import { SALT, deploymentPlan } from "./initcode";
import { accountFromEnv, log, onFork, publicClient, qday, readJson, send, writeJson } from "./lib";

async function hasCode(address: Address) {
  const code = await publicClient.getCode({ address });
  return Boolean(code && code !== "0x");
}

async function main() {
  const deployer = accountFromEnv("DEPLOYER_PRIVATE_KEY");
  const merchant = accountFromEnv("MERCHANT_PRIVATE_KEY").address;
  log(`chain ${await publicClient.getChainId()}${onFork ? " (local fork)" : ""}, deployer ${deployer.address}`);
  log(`deployer balance ${qday(await publicClient.getBalance({ address: deployer.address }))}`);

  const { verifier, verifierInit, factory, factoryInit, checkout, checkoutInit } = deploymentPlan(merchant);

  const previous = readJson<Partial<Deployment>>("deployments/aevum.json", {});
  const transactions: Deployment["transactions"] = { ...(previous.transactions ?? {}) };
  let fromBlock = previous.fromBlock ?? 0;

  const steps: Array<[keyof Deployment["transactions"], Address, Hex]> = [
    ["verifier", verifier, verifierInit],
    ["factory", factory, factoryInit],
    ["checkout", checkout, checkoutInit],
  ];
  for (const [name, address, initCode] of steps) {
    if (await hasCode(address)) {
      log(`· ${name} already at ${address}`);
      continue;
    }
    const sent = await send(deployer, { to: CREATE2_DEPLOYER, data: concat([SALT, initCode]) }, { label: `deploy ${name}` });
    if (!(await hasCode(address))) throw new Error(`${name} is not at its expected address ${address}`);
    if (!onFork) {
      transactions[name] = sent.hash;
      if (name === "factory") fromBlock = Number(sent.blockNumber);
    }
  }

  const implementation = await publicClient.readContract({
    address: factory,
    abi: signatoryFactoryAbi,
    functionName: "IMPLEMENTATION",
  });
  const boundVerifier = await publicClient.readContract({ address: factory, abi: signatoryFactoryAbi, functionName: "verifier" });
  if (boundVerifier.toLowerCase() !== verifier.toLowerCase()) throw new Error("Factory is bound to another verifier.");

  const result: Deployment = { verifier, factory, implementation, checkout, merchant, token: TUSD8, transactions, fromBlock };
  writeJson("deployments/aevum.json", result);
  log(JSON.stringify(result, null, 2));
  log(`deployer balance ${qday(await publicClient.getBalance({ address: deployer.address }))}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
