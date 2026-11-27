import {
  BaseError,
  ContractFunctionRevertedError,
  decodeErrorResult,
  encodeFunctionData,
  ExecutionRevertedError,
  zeroHash,
  type Abi,
  type Address,
  type Hex,
} from "viem";
import {
  accountAddress,
  accountDomain,
  authorizeDigest,
  checkoutAbi,
  checkoutLine,
  checkoutPayTx,
  directLine,
  fiatTokenAbi,
  invoiceId,
  lineDigest,
  lineToJson,
  merkleProof,
  MULTICALL3,
  multicall3Abi,
  pinTx,
  planRun,
  pqSign,
  randomNonce,
  readTokenDomain,
  refOf,
  runDigest,
  settleDirectTx,
  signatoryAccountAbi,
  signatoryTypes,
  unfreezeDigest,
  type Line,
  type RunLineView,
  type RunPlan,
  type RunView,
  type TokenDomain,
  type Tx,
} from "@signatory/core";
import { relay } from "./api";
import { chain, client, deployment } from "./chain";
import { codeOf } from "./injected";
import { drillSetupRecord } from "./record";
import type { AppWallet } from "./wallet";

/**
 * Everything the app does, as plain functions. Each one signs (in this browser, or by asking the
 * visitor's own wallet), hands the signed request to the relayer and returns the transaction's
 * hash. None of them sends a key anywhere, and none asks a wallet to send a transaction.
 */

// The EIP-3009 message tUSD8 checks for a transfer, as a wallet shows it.
const TRANSFER_WITH_AUTHORIZATION = [
  { name: "from", type: "address" },
  { name: "to", type: "address" },
  { name: "value", type: "uint256" },
  { name: "validAfter", type: "uint256" },
  { name: "validBefore", type: "uint256" },
  { name: "nonce", type: "bytes32" },
] as const;

let domainCache: TokenDomain | undefined;
export async function tokenDomain(): Promise<TokenDomain> {
  domainCache ??= await readTokenDomain(client, deployment.token);
  return domainCache;
}

/**
 * The address of the wallet's Signatory account, whether or not it exists yet. It follows from
 * the factory, the key and the brake alone, so it is worked out here: showing it needs no network.
 */
export function accountAddressOf(wallet: AppWallet): Address {
  return accountAddress(deployment.factory, deployment.implementation, wallet.keyHash, wallet.brake.address, zeroHash);
}

/** Asks the chain to check a signature before any gas is spent on it. */
async function preflight(account: Address, digest: Hex, signature: Hex) {
  const ok = await client.readContract({ address: account, abi: signatoryAccountAbi, functionName: "verify", args: [digest, signature] });
  if (!ok) throw new Error("The on-chain verifier did not accept this signature. Nothing was sent.");
}

export function openAccount(wallet: AppWallet): Promise<Hex> {
  return relay({ action: "createAccount", publicKey: wallet.publicKey, brake: wallet.brake.address, salt: zeroHash });
}

/**
 * Moves tUSD8 from today's wallet into the account: one ordinary signature, no gas needed. With a
 * connected wallet this is where it is asked to sign, and it shows the transfer in full.
 */
export async function moveIn(wallet: AppWallet, account: Address, value: bigint): Promise<Hex> {
  const now = (await client.getBlock()).timestamp;
  const window = { validAfter: 0n, validBefore: now + 900n };
  const nonce = randomNonce();
  const signature = await wallet.legacy.signTypedData({
    domain: await tokenDomain(),
    types: { TransferWithAuthorization: TRANSFER_WITH_AUTHORIZATION },
    primaryType: "TransferWithAuthorization",
    message: { from: wallet.legacy.address, to: account, value, ...window, nonce },
  });
  return relay({
    action: "migrate",
    from: wallet.legacy.address,
    to: account,
    value: value.toString(),
    validAfter: "0",
    validBefore: window.validBefore.toString(),
    nonce,
    signature,
  });
}

/** A bill as the operator enters it, before it becomes a line. */
export interface Bill {
  payee: string;
  reference: string;
  amount: bigint;
  /** Seconds from now until it may be paid; 0 means payable at once. */
  payableIn: number;
  /** Paid as an order through the starter-kit Checkout, or sent straight to the payee's address. */
  route: "checkout" | "direct";
  /** The payee's address for a direct payment. */
  to?: Address;
}

export interface SignedRun {
  plan: RunPlan;
  digest: Hex;
  signature: Hex;
  /** Milliseconds the browser took to sign. */
  signedInMs: number;
}

/**
 * Turns bills into run number `batch` and signs it with the ML-DSA-65 key. Each line's order ID is
 * derived from the full account address, the run's number and the line's place, so no other
 * account's order can share it; the memo names the number. Nothing leaves the browser here.
 */
export async function signRun(wallet: AppWallet, account: Address, bills: Bill[], batch: number): Promise<SignedRun> {
  const now = (await client.getBlock()).timestamp;
  const validBefore = now + 30n * 86_400n;
  const lines: Line[] = bills.map((bill, index) => {
    const window = { validAfter: bill.payableIn > 0 ? now + BigInt(bill.payableIn) : 0n, validBefore };
    const id = { id: invoiceId(account, batch, index) };
    return bill.route === "checkout"
      ? checkoutLine(deployment.checkout, bill.amount, id, window)
      : directLine(bill.to ?? deployment.merchant, bill.amount, id, window);
  });
  const plan = planRun(await tokenDomain(), account, lines, { notAfter: validBefore, memo: refOf(`Demo suppliers ${batch}`) });
  const digest = runDigest(chain.id, account, plan);
  const started = performance.now();
  const signature = pqSign(digest, wallet.pq.secretKey);
  return { plan, digest, signature, signedInMs: performance.now() - started };
}

export async function submitRun(account: Address, run: SignedRun): Promise<Hex> {
  await preflight(account, run.digest, run.signature);
  return relay({
    action: "approveRun",
    account,
    lines: run.plan.lines.map(lineToJson),
    notAfter: run.plan.notAfter.toString(),
    releaser: run.plan.releaser,
    memo: run.plan.memo,
    signature: run.signature,
  });
}

/** Settles one line of an approved run. No signature is involved: the approval already covers it. */
export function settleLine(account: Address, run: RunView, index: number): Promise<Hex> {
  const view = run.lines[index];
  if (!view) throw new Error("No such line.");
  const proof = merkleProof(
    run.lines.map((line) => line.digest),
    index,
  );
  const line: Line = {
    to: view.to,
    value: view.value,
    validAfter: view.validAfter,
    validBefore: view.validBefore,
    nonce: view.nonce,
    pull: view.pull,
    ref: view.ref,
  };
  return relay({ action: "settle", account, root: run.root, line: lineToJson(line), proof });
}

/** One payment, one ML-DSA-65 signature, sent straight to the token. */
export async function payNow(wallet: AppWallet, account: Address, to: Address, value: bigint, reference: string): Promise<Hex> {
  const now = (await client.getBlock()).timestamp;
  const line = directLine(to, value, reference, { validAfter: 0n, validBefore: now + 3_600n });
  const digest = authorizeDigest(chain.id, account, lineDigest(await tokenDomain(), account, line));
  const signature = pqSign(digest, wallet.pq.secretKey);
  await preflight(account, digest, signature);
  return relay({ action: "inline", account, line: lineToJson(line), signature });
}

/** Stop-payment on one line, signed by the brake: an ordinary key that can only stop things. */
export async function stopLine(wallet: AppWallet, account: Address, digest: Hex): Promise<Hex> {
  const authorization = await wallet.brake.signTypedData({
    domain: accountDomain(chain.id, account),
    types: { StopLine: signatoryTypes.StopLine },
    primaryType: "StopLine",
    message: { digest },
  });
  return relay({ action: "stopLine", account, digest, authorization });
}

/** Freezes the account, signed by the brake. The signature is over typed data, so a wallet can show what it is. */
export async function freezeAccount(wallet: AppWallet, account: Address, epoch: number): Promise<Hex> {
  const authorization = await wallet.brake.signTypedData({
    domain: accountDomain(chain.id, account),
    types: { Freeze: signatoryTypes.Freeze },
    primaryType: "Freeze",
    message: { epoch: BigInt(epoch) },
  });
  return relay({ action: "freeze", account, authorization });
}

/** Only the ML-DSA-65 key lifts a freeze. */
export async function unfreezeAccount(wallet: AppWallet, account: Address, epoch: number): Promise<Hex> {
  const digest = unfreezeDigest(chain.id, account, BigInt(epoch));
  const signature = pqSign(digest, wallet.pq.secretKey);
  await preflight(account, digest, signature);
  return relay({ action: "unfreeze", account, signature });
}

export function balanceOf(address: Address): Promise<bigint> {
  return client.readContract({ address: deployment.token, abi: fiatTokenAbi, functionName: "balanceOf", args: [address] });
}

// ------------------------------------------------------------ altering a payment

/**
 * The address a thief would have the money sent to in the tests below: the drill's attacker,
 * an ordinary wallet this project made for exactly that part.
 */
export const THIEF: Address = drillSetupRecord.attacker;

/** What one attempt came to. Only `rejected` says anything about the account's security. */
export type Verdict =
  /** Aevum would carry it out. */
  | { kind: "accepted" }
  /** A contract refused it, and this is its own reason. */
  | { kind: "rejected"; reason: string }
  /** Aevum could not be asked, so nothing was tested. */
  | { kind: "network" }
  /** The visitor's wallet was asked to sign, and said no. */
  | { kind: "declined" }
  /** The visitor's wallet was asked to sign, and could not. */
  | { kind: "unsigned"; message: string };

/** What can be altered in an approved payment before it is presented to the chain. */
export type Change = "recipient" | "amount" | "forgery";

// The contract errors a settlement can meet; viem adds Solidity's own Error(string) and Panic.
const REVERTS = [...signatoryAccountAbi, ...checkoutAbi].filter((item) => item.type === "error") as Abi;

/** A contract's own words for a failed call, from its revert data. */
function reasonOf(data: Hex): string {
  if (data === "0x") return "it reverted without giving a reason";
  try {
    const decoded = decodeErrorResult({ abi: REVERTS, data });
    if (decoded.errorName === "Error") return String(decoded.args?.[0]);
    if (decoded.errorName === "Panic") return `panic ${String(decoded.args?.[0])}`;
    return decoded.errorName;
  } catch {
    return `it reverted (${data.slice(0, 10)})`;
  }
}

/**
 * Asks Aevum what it would do with one approved line, either exactly as approved or with one thing
 * changed. It is an `eth_call` against live state: nothing is signed by the account and nothing
 * is sent.
 *
 * The calls are the ones the relayer would send to settle the line. A Checkout line is pinned and
 * then collected by the starter-kit Checkout (two calls through Multicall3); a direct line is
 * presented to tUSD8 with its Merkle proof. They go through Multicall3 with failures allowed, so
 * a refusal comes back as the refusing contract's own revert data, not as a failed request.
 *
 *   none       the payment as approved: this must be accepted, or the test proves nothing
 *   amount     the same calls, for 100 times the amount
 *   recipient  the same payment to another address. Checkout always pays its own merchant, so
 *              for a Checkout line the thief goes to tUSD8 directly, with the same 65 bytes
 *              Checkout presents
 *   forgery    a transfer of the line to today's wallet, signed by today's wallet: `forged`
 */
export async function trySettlement(
  account: Address,
  run: RunView,
  index: number,
  change: Change | "none",
  forged?: { to: Address; signature: Hex },
): Promise<Verdict> {
  const view = run.lines[index];
  if (!view) throw new Error("No such line.");
  const proof = merkleProof(
    run.lines.map((line) => line.digest),
    index,
  );
  const line: Line = {
    to: view.to,
    value: change === "amount" ? view.value * 100n : view.value,
    validAfter: view.validAfter,
    validBefore: view.validBefore,
    nonce: view.nonce,
    pull: view.pull,
    ref: view.ref,
  };
  const viaCheckout = view.pull && view.to.toLowerCase() === deployment.checkout.toLowerCase();
  const transfer = (to: Address, signature: Hex): Tx => ({
    to: deployment.token,
    data: encodeFunctionData({
      abi: fiatTokenAbi,
      functionName: "transferWithAuthorization",
      args: [account, to, line.value, line.validAfter, line.validBefore, line.nonce, signature],
    }),
  });

  const calls: Tx[] = [];
  if (viaCheckout) calls.push(pinTx(account, run.root, view.digest, proof));
  if (change === "forgery") {
    if (!forged) throw new Error("The forgery has not been signed.");
    calls.push(transfer(forged.to, forged.signature));
  } else if (change === "recipient") {
    calls.push(
      viaCheckout
        ? transfer(THIEF, `0x${"00".repeat(65)}`)
        : settleDirectTx(deployment.token, account, { ...line, to: THIEF }, run.root, proof),
    );
  } else {
    calls.push(
      viaCheckout ? checkoutPayTx(deployment.checkout, account, line) : settleDirectTx(deployment.token, account, line, run.root, proof),
    );
  }

  try {
    const { result } = await client.simulateContract({
      address: MULTICALL3,
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [calls.map((call) => ({ target: call.to, allowFailure: true, callData: call.data }))],
      account: THIEF,
    });
    const failed = result.find((call) => !call.success);
    return failed ? { kind: "rejected", reason: reasonOf(failed.returnData) } : { kind: "accepted" };
  } catch (problem) {
    // With failures allowed the batch itself only reverts if something else is wrong; anything
    // that is not a revert means the question never reached the chain.
    const reverted =
      problem instanceof BaseError
        ? problem.walk((cause) => cause instanceof ContractFunctionRevertedError || cause instanceof ExecutionRevertedError)
        : null;
    if (reverted instanceof ContractFunctionRevertedError) return { kind: "rejected", reason: reverted.reason ?? reverted.shortMessage };
    if (reverted instanceof ExecutionRevertedError) return { kind: "rejected", reason: reverted.details || reverted.shortMessage };
    return { kind: "network" };
  }
}

/**
 * The forgery from the drill, made for real: today's wallet signs a transfer of one approved line
 * out of the account and to itself. It is a perfectly good elliptic-curve signature, by a key that
 * has no say over the account. A connected wallet is asked to sign it and shows it in full.
 */
export async function forgeTransfer(
  wallet: AppWallet,
  account: Address,
  line: RunLineView,
): Promise<{ to: Address; signature: Hex } | Verdict> {
  const to = wallet.legacy.address;
  try {
    const signature = await wallet.legacy.signTypedData({
      domain: await tokenDomain(),
      types: { TransferWithAuthorization: TRANSFER_WITH_AUTHORIZATION },
      primaryType: "TransferWithAuthorization",
      message: { from: account, to, value: line.value, validAfter: line.validAfter, validBefore: line.validBefore, nonce: line.nonce },
    });
    return { to, signature };
  } catch (problem) {
    if (codeOf(problem) === 4001) return { kind: "declined" };
    return { kind: "unsigned", message: problem instanceof Error ? problem.message : "The wallet did not sign." };
  }
}
