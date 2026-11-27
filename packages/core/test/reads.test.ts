import assert from "node:assert/strict";
import { test } from "node:test";
import { keccak256, type Address, type Hex, type PublicClient } from "viem";
import evidence from "../../../evidence/aevum-testnet.json" with { type: "json" };
import { accountAddress, deployment, findNonceUse, MAX_LOG_RANGE, nonceKey, type NonceUse } from "../src/index";

test("an account's address is worked out locally exactly as the factory predicts it", () => {
  // The recorded run's account was created by this factory on Aevum testnet.
  const { address, keyHash, brake, salt } = evidence.account as { address: Address; keyHash: Hex; brake: Address; salt: Hex };
  assert.equal(accountAddress(deployment.factory, deployment.implementation, keyHash, brake, salt), address);
  assert.notEqual(
    accountAddress(deployment.factory, deployment.implementation, keyHash, "0x0000000000000000000000000000000000000001", salt),
    address,
  );
});

const token = "0x456569838f1d43009A91ebA4263147Afd7233483" as const;
const authorizer = "0x3aCc0CE55B57f1176D650913ab43D7bdA3bFaE23" as const;
const nonce = keccak256("0x01");

/**
 * A node that knows one nonce, used at `usedAt` in transaction `tx`, and refuses log queries
 * wider than Aevum's. It counts the round trips the search makes.
 */
function node(usedAt: bigint, kind: NonceUse["kind"], options: { head: bigint; logsFrom?: bigint }) {
  const calls = { state: 0, logs: 0, widest: 0n };
  const tx = keccak256("0xfeed");
  const client = {
    getBlockNumber: async () => options.head,
    readContract: async ({ blockNumber }: { blockNumber: bigint }) => {
      calls.state++;
      return blockNumber >= usedAt;
    },
    getContractEvents: async ({ eventName, fromBlock, toBlock }: { eventName: string; fromBlock: bigint; toBlock: bigint }) => {
      calls.logs++;
      if (toBlock - fromBlock > MAX_LOG_RANGE) throw new Error("block range too large, max range: 1000");
      if (toBlock - fromBlock > calls.widest) calls.widest = toBlock - fromBlock;
      const wanted = kind === "paid" ? "AuthorizationUsed" : "AuthorizationCanceled";
      // A node that is behind has no logs for the newest blocks yet.
      const known = options.logsFrom === undefined || usedAt < options.logsFrom;
      return eventName === wanted && known && usedAt >= fromBlock && usedAt <= toBlock
        ? [{ transactionHash: tx, blockNumber: usedAt }]
        : [];
    },
  } as unknown as PublicClient;
  return { client, calls, tx };
}

test("a payment is found in the block where its nonce was used, however far from the approval", async () => {
  for (const [from, usedAt, head] of [
    [3_918_600n, 3_918_648n, 3_918_700n],
    [3_918_600n, 3_920_017n, 4_068_881n],
    [3_918_600n, 4_068_880n, 4_068_881n],
    [3_918_600n, 3_918_600n, 5_000_000n],
    [100n, 999_999n, 1_200_000n],
  ] as const) {
    const { client, calls, tx } = node(usedAt, "paid", { head });
    const use = await findNonceUse(client, token, authorizer, nonce, from, head);
    assert.deepEqual(use, { kind: "paid", tx, block: usedAt }, `used at ${usedAt}`);
    assert.ok(calls.widest <= MAX_LOG_RANGE);
    // Three rounds of reads at most for a span of a million blocks, and one round of log queries.
    assert.ok(calls.state <= 3 * 15, `${calls.state} state reads for a span of ${head - from}`);
    assert.equal(calls.logs, 2);
  }
});

test("a cancellation is told apart from a payment", async () => {
  const { client, tx } = node(3_990_123n, "canceled", { head: 4_068_881n });
  assert.deepEqual(await findNonceUse(client, token, authorizer, nonce, 3_918_600n), { kind: "canceled", tx, block: 3_990_123n });
});

test("nothing is concluded when the event cannot be seen yet", async () => {
  const { client } = node(4_068_880n, "paid", { head: 4_068_881n, logsFrom: 4_068_000n });
  assert.equal(await findNonceUse(client, token, authorizer, nonce, 3_918_600n), null);
});

test("nonce keys do not depend on letter case", () => {
  assert.equal(nonceKey(token, authorizer, nonce), nonceKey(token.toLowerCase() as Address, authorizer.toUpperCase() as Address, nonce));
});
