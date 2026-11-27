import { BaseError, ExecutionRevertedError, keccak256, type Hex, type TransactionReceipt } from "viem";
import type { Tx } from "@signatory/core";
import { chain, keys, onFork, publicClient, revertReason, walletFor } from "./chain";
import { budget } from "./limits";

/** One ML-DSA-65 check is about 3.7M gas; calls that contain one get this limit. */
export const VERIFY_GAS = 6_000_000n;
/** What such a call is expected to use, for budgeting before the receipt is in. */
const VERIFY_ESTIMATE = 4_000_000n;

export class RelayError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "RelayError";
  }
}

// One transaction at a time, so nonces are handed out in order.
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

// What was sent recently, by what it says. A request for a transaction already sent (a page that
// reloaded before it heard the hash, a button pressed twice) gets that transaction's hash back
// instead of a second one. An entry is dropped when its transaction reverts, so that a retry after
// a revert goes through the usual checks.
const SAME_REQUEST_MS = 30 * 60_000;
const sentRecently = new Map<string, { hash: Hex; at: number }>();

function earlierSend(key: string): Hex | null {
  const now = Date.now();
  if (sentRecently.size > 5_000) {
    for (const [kept, entry] of sentRecently) if (now - entry.at > SAME_REQUEST_MS) sentRecently.delete(kept);
  }
  const entry = sentRecently.get(key);
  return entry && now - entry.at < SAME_REQUEST_MS ? entry.hash : null;
}

async function gasPrice(): Promise<bigint> {
  // A local anvil fork ratchets its own quote upward with every legacy transaction.
  if (onFork) return 1_000_000_000n;
  return ((await publicClient.getGasPrice()) * 11n) / 10n;
}

export interface RelayOptions {
  /** The call contains an ML-DSA-65 verification. */
  heavy?: boolean;
  /** Explicit gas limit. Required with `expectRevert`. */
  gas?: bigint;
  /** Mine it even though it will fail (the drill's forged transfer). */
  expectRevert?: boolean;
}

/**
 * Submits `tx` from the relayer wallet and returns its hash.
 *
 * Whatever is not meant to fail is simulated first, so a bad signature or an expired
 * authorization costs the relayer nothing. The day's gas budget is charged with an estimate
 * now and corrected when the receipt arrives.
 */
export async function relay(tx: Tx, options: RelayOptions = {}): Promise<Hex> {
  const account = keys.relayer();
  if (!account) throw new RelayError("The live relayer is not configured on this server.", 503);

  // The same request twice is answered with the transaction already sent: never a second payment.
  const key = `${tx.to.toLowerCase()}:${keccak256(tx.data)}`;
  if (!options.expectRevert) {
    const earlier = earlierSend(key);
    if (earlier) return earlier;
  }

  const limit = options.gas ?? (options.heavy ? VERIFY_GAS : undefined);
  if (!options.expectRevert) {
    const reason = await revertReason(account.address, { ...tx, gas: limit });
    if (reason) throw new RelayError(reason, reason.includes("out of gas") ? 503 : 422);
  } else if (!options.gas) {
    throw new RelayError("A transaction meant to fail needs an explicit gas limit.", 500);
  }

  let gas = limit;
  let expected = options.heavy ? VERIFY_ESTIMATE : options.gas;
  if (gas === undefined) {
    let estimate: bigint;
    try {
      estimate = await publicClient.estimateGas({ account: account.address, to: tx.to, data: tx.data });
    } catch (error) {
      // The estimate also sees transactions still waiting for a block: one of them (a stop, a
      // freeze) can make this one fail although it passed against the last block. Nothing is sent.
      const reverted = error instanceof BaseError ? error.walk((cause) => cause instanceof ExecutionRevertedError) : null;
      if (reverted instanceof ExecutionRevertedError) {
        throw new RelayError(reverted.details.replace(/^execution reverted:?\s*/i, "") || "The contract refused this call.", 422);
      }
      throw error;
    }
    gas = (estimate * 13n) / 10n + 30_000n;
    expected = estimate;
  }
  const price = await gasPrice();
  const cost = (expected ?? gas) * price;
  if (!budget.allows(cost)) {
    throw new RelayError("The demo has used today's gas budget. It resets at 00:00 UTC; the recorded evidence stays available.", 503);
  }

  const hash = await inOrder(() =>
    walletFor(account).sendTransaction({ account, chain, to: tx.to, data: tx.data, gas, gasPrice: price, type: "legacy" }),
  );
  budget.add(cost);
  if (!options.expectRevert) sentRecently.set(key, { hash, at: Date.now() });
  void publicClient
    .waitForTransactionReceipt({ hash, pollingInterval: 1_000, timeout: 120_000 })
    .then((receipt) => {
      budget.settle(cost, receipt.gasUsed * (receipt.effectiveGasPrice ?? price));
      if (receipt.status !== "success") sentRecently.delete(key);
    })
    .catch(() => undefined);
  return hash;
}

/** Submits `tx` and waits until it is mined. */
export async function relayAndWait(tx: Tx, options: RelayOptions = {}): Promise<TransactionReceipt> {
  const hash = await relay(tx, options);
  return publicClient.waitForTransactionReceipt({ hash, pollingInterval: 1_000, timeout: 120_000 });
}
