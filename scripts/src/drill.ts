/**
 * Runs the Q-Day drill once from the command line and records it. The hosted app runs the same
 * sequence (packages/core/src/drill.ts) when a visitor presses the button; the recording is what
 * the page shows when the live relayer is unavailable.
 *
 *   scripts/with-keys.sh pnpm --filter @signatory/scripts drill
 */
import type { Address } from "viem";
import { explorer, runDrill, type Deployment, type DrillEvent } from "@signatory/core";
import { accountFromEnv, chain, log, onFork, publicClient, readJson, revertReason, send, usd, writeJson } from "./lib";

async function main() {
  const deployment = readJson<Deployment>("deployments/aevum.json", {} as Deployment);
  const drill = readJson<{ account?: Address }>("deployments/drill.json", {});
  if (!drill.account) throw new Error("Run drill:setup first.");

  const relayer = accountFromEnv("RELAYER_PRIVATE_KEY");
  const events: DrillEvent[] = [];
  const started = new Date().toISOString();

  for await (const event of runDrill({
    client: publicClient,
    deployment,
    account: drill.account,
    wallet: accountFromEnv("DRILL_VICTIM_PRIVATE_KEY"),
    attacker: accountFromEnv("DRILL_ATTACKER_PRIVATE_KEY"),
    send: async (tx, options) => {
      const sent = await send(relayer, { ...tx, gas: options.gas }, { label: options.label, expectRevert: options.expectRevert });
      return { hash: sent.hash, status: sent.status, gasUsed: sent.gasUsed, blockNumber: sent.blockNumber };
    },
    reason: (tx) => revertReason(relayer.address, tx),
  })) {
    events.push(event);
    if (event.type === "start" || event.type === "done") {
      log(
        `${event.type}: wallet ${usd(event.balances.wallet)}, account ${usd(event.balances.account)}, attacker ${usd(event.balances.attacker)}`,
      );
    } else if (event.type === "step") {
      log(`  ${event.step}: ${event.outcome}${event.note ? ` (${event.note})` : ""}`);
    }
  }

  const file = onFork ? "evidence/drill-rehearsal.json" : "evidence/drill-recorded.json";
  writeJson(file, { network: { name: chain.name, chainId: chain.id, rehearsal: onFork }, recordedAt: started, events });
  log(`wrote ${file}`);
  if (!onFork) log(explorer.address(drill.account));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
