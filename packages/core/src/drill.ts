import type { Address, Hex, LocalAccount, PublicClient } from "viem";
import { fiatTokenAbi, signatoryAccountAbi } from "./abi";
import { ecdsaTransferTx, settleCheckoutTx, type Tx } from "./actions";
import type { Deployment } from "./deployment";
import { merkleProof, randomNonce, type Line, type TokenDomain } from "./payments";
import { readRuns, readTokenDomain, type RunView } from "./reads";

/**
 * The Q-Day drill.
 *
 * Two treasuries hold the same balance: an ordinary wallet (one ECDSA key) and a Signatory
 * account (one ML-DSA-65 key). The attacker is handed the wallet's private key. That stands in
 * for what a quantum computer running Shor's algorithm would compute from the wallet's public
 * key, which is on-chain as soon as the wallet has signed anything. No quantum computer is
 * involved here.
 *
 *   1. reset   the attacker returns earlier loot so both treasuries start equal
 *   2. drain   with the stolen key, the attacker signs away the wallet's whole balance
 *   3. forge   with the same key, the attacker signs the same transfer for the account;
 *              the transaction is mined and reverts
 *   4. pay     the account settles one bill it had already approved, through Checkout
 *
 * Every step is a transaction on Aevum. The account's own key takes no part: the bill in step 4
 * belongs to a run approved earlier with one ML-DSA-65 signature.
 */
export type DrillStepId = "reset" | "drain" | "forge" | "pay";

export interface DrillBalances {
  wallet: bigint;
  account: bigint;
  attacker: bigint;
}

export interface DrillReceipt {
  hash: Hex;
  status: "success" | "reverted";
  gasUsed: bigint;
  blockNumber: bigint;
}

export type DrillEvent =
  | { type: "start"; wallet: Address; account: Address; attacker: Address; balances: DrillBalances; block: bigint }
  | { type: "sending"; step: DrillStepId }
  | {
      type: "step";
      step: DrillStepId;
      outcome: "success" | "reverted" | "skipped";
      receipt?: DrillReceipt;
      /** Revert reason, or why the step was skipped. */
      note?: string;
      amount?: bigint;
      reference?: Hex;
      balances: DrillBalances;
    }
  | { type: "done"; balances: DrillBalances; block: bigint };

export interface DrillContext {
  client: PublicClient;
  deployment: Deployment;
  /** The Signatory account under attack. */
  account: Address;
  /** The ordinary wallet, and the key the attacker was handed. */
  wallet: LocalAccount;
  attacker: LocalAccount;
  /** Submits a transaction and waits for it. `expectRevert` means: mine it even though it fails. */
  send: (tx: Tx, options: { label: string; gas?: bigint; expectRevert?: boolean }) => Promise<DrillReceipt>;
  /** Reads why a call fails. */
  reason: (tx: Tx) => Promise<string>;
}

const FORGE_GAS = 250_000n;

async function balances(ctx: DrillContext): Promise<DrillBalances> {
  const read = (who: Address) =>
    ctx.client.readContract({ address: ctx.deployment.token, abi: fiatTokenAbi, functionName: "balanceOf", args: [who] });
  const [wallet, account, attacker] = await Promise.all([read(ctx.wallet.address), read(ctx.account), read(ctx.attacker.address)]);
  return { wallet, account, attacker };
}

const AUTHORIZATION_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

/** An EIP-3009 transfer of `value` out of `from`, signed by `signer` (who may or may not be `from`). */
async function signedTransfer(
  domain: TokenDomain,
  signer: LocalAccount,
  from: Address,
  to: Address,
  value: bigint,
  now: bigint,
): Promise<Tx> {
  const window = { validAfter: 0n, validBefore: now + 900n };
  const nonce = randomNonce();
  const signature = await signer.signTypedData({
    domain,
    types: AUTHORIZATION_TYPES,
    primaryType: "TransferWithAuthorization",
    message: { from, to, value, ...window, nonce },
  });
  return ecdsaTransferTx(domain.verifyingContract, from, to, value, window, nonce, signature);
}

/** The next bill of an approved run that Checkout can collect right now. */
export async function nextCheckoutLine(
  client: PublicClient,
  deployment: Deployment,
  account: Address,
): Promise<{ run: RunView; index: number } | null> {
  const runs = await readRuns(client, account);
  for (const run of runs) {
    if (!run.live) continue;
    const index = run.lines.findIndex(
      (line) => line.status === "payable" && line.pull && line.to.toLowerCase() === deployment.checkout.toLowerCase(),
    );
    if (index >= 0) return { run, index };
  }
  return null;
}

export async function* runDrill(ctx: DrillContext): AsyncGenerator<DrillEvent> {
  const { client, deployment } = ctx;
  const domain = await readTokenDomain(client, deployment.token);
  const head = await client.getBlock();
  let current = await balances(ctx);
  yield {
    type: "start",
    wallet: ctx.wallet.address,
    account: ctx.account,
    attacker: ctx.attacker.address,
    balances: current,
    block: head.number,
  };

  // 1. reset: both treasuries start equal
  const shortfall = current.account - current.wallet;
  const refill = shortfall > current.attacker ? current.attacker : shortfall;
  if (refill > 0n) {
    yield { type: "sending", step: "reset" };
    const tx = await signedTransfer(domain, ctx.attacker, ctx.attacker.address, ctx.wallet.address, refill, head.timestamp);
    const receipt = await ctx.send(tx, { label: "drill: reset" });
    current = await balances(ctx);
    yield { type: "step", step: "reset", outcome: receipt.status, receipt, amount: refill, balances: current };
  } else {
    yield { type: "step", step: "reset", outcome: "skipped", note: "Both treasuries already hold the same balance.", balances: current };
  }

  // 2. drain: the stolen key signs away the wallet
  if (current.wallet > 0n) {
    yield { type: "sending", step: "drain" };
    const tx = await signedTransfer(domain, ctx.wallet, ctx.wallet.address, ctx.attacker.address, current.wallet, head.timestamp);
    const amount = current.wallet;
    const receipt = await ctx.send(tx, { label: "drill: drain wallet" });
    current = await balances(ctx);
    yield { type: "step", step: "drain", outcome: receipt.status, receipt, amount, balances: current };
  } else {
    yield { type: "step", step: "drain", outcome: "skipped", note: "The wallet is already empty.", balances: current };
  }

  // 3. forge: the same key, the same request, against the account
  yield { type: "sending", step: "forge" };
  const forged = await signedTransfer(domain, ctx.wallet, ctx.account, ctx.attacker.address, current.account, head.timestamp);
  const note = await ctx.reason(forged);
  const forgeReceipt = await ctx.send(forged, { label: "drill: forged transfer", gas: FORGE_GAS, expectRevert: true });
  current = await balances(ctx);
  yield {
    type: "step",
    step: "forge",
    outcome: forgeReceipt.status,
    receipt: forgeReceipt,
    note,
    amount: current.account,
    balances: current,
  };

  // 4. pay: the account settles a bill it had approved. The drill's point is made by step 3;
  //    if no bill can be settled, say why and finish.
  const next = await nextCheckoutLine(client, deployment, ctx.account).catch(() => null);
  if (next) {
    yield { type: "sending", step: "pay" };
    const { run, index } = next;
    const view = run.lines[index]!;
    const line: Line = {
      to: view.to,
      value: view.value,
      validAfter: view.validAfter,
      validBefore: view.validBefore,
      nonce: view.nonce,
      pull: view.pull,
      ref: view.ref,
    };
    const proof = merkleProof(
      run.lines.map((l) => l.digest),
      index,
    );
    const tx = settleCheckoutTx(deployment.checkout, ctx.account, line, view.digest, run.root, proof, {
      alreadyPinned: view.pinned,
    });
    try {
      const receipt = await ctx.send(tx, { label: "drill: account pays a bill" });
      current = await balances(ctx);
      yield {
        type: "step",
        step: "pay",
        outcome: receipt.status,
        receipt,
        amount: line.value,
        reference: line.ref,
        balances: current,
      };
    } catch (problem) {
      yield {
        type: "step",
        step: "pay",
        outcome: "skipped",
        note: `the bill could not be settled (${problem instanceof Error ? problem.message : "unknown reason"})`,
        balances: current,
      };
    }
  } else {
    yield { type: "step", step: "pay", outcome: "skipped", note: "no approved bill is waiting on the account", balances: current };
  }

  yield { type: "done", balances: current, block: await client.getBlockNumber() };
}

/** Whether `account` is frozen, for display beside the drill. */
export function readFrozen(client: PublicClient, account: Address): Promise<boolean> {
  return client.readContract({ address: account, abi: signatoryAccountAbi, functionName: "frozen" });
}
