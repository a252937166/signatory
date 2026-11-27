import { runDrill, type DrillEvent } from "@signatory/core";
import { deployment, drillAccount, keys, publicClient, revertReason } from "./chain";
import { relayAndWait, RelayError } from "./relayer";

let startedAt = 0;
const MAX_RUN_MS = 150_000;

export const drillBusy = () => Date.now() - startedAt < MAX_RUN_MS;
export const drillAvailable = () => Boolean(keys.relayer() && keys.drillWallet() && keys.drillAttacker() && drillAccount);

/** The drill, run with this server's relayer. Holds the lock for as long as it runs. */
export async function* liveDrill(): AsyncGenerator<DrillEvent> {
  const relayer = keys.relayer();
  const wallet = keys.drillWallet();
  const attacker = keys.drillAttacker();
  if (!relayer || !wallet || !attacker || !drillAccount) throw new RelayError("The live drill is not configured.", 503);

  startedAt = Date.now();
  try {
    yield* runDrill({
      client: publicClient,
      deployment,
      account: drillAccount,
      wallet,
      attacker,
      send: async (tx, options) => {
        const receipt = await relayAndWait(tx, { gas: options.gas, expectRevert: options.expectRevert });
        return { hash: receipt.transactionHash, status: receipt.status, gasUsed: receipt.gasUsed, blockNumber: receipt.blockNumber };
      },
      reason: async (tx) => (await revertReason(relayer.address, tx)) ?? "",
    });
  } finally {
    startedAt = 0;
  }
}
