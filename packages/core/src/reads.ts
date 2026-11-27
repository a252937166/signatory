import { domainSeparator, parseEventLogs, zeroAddress, type Address, type Hex, type PublicClient, type TransactionReceipt } from "viem";
import { checkoutAbi, fiatTokenAbi, signatoryAccountAbi, signatoryFactoryAbi } from "./abi";
import { MAX_LOG_RANGE } from "./chain";
import { referenceText, refText, type Line, type TokenDomain } from "./payments";

const ZERO_ROOT = `0x${"00".repeat(32)}` as Hex;

/** Reads the token's EIP-712 domain and checks it against the token's own DOMAIN_SEPARATOR. */
export async function readTokenDomain(client: PublicClient, token: Address): Promise<TokenDomain> {
  const [name, version, separator, chainId] = await Promise.all([
    client.readContract({ address: token, abi: fiatTokenAbi, functionName: "name" }),
    client.readContract({ address: token, abi: fiatTokenAbi, functionName: "version" }),
    client.readContract({ address: token, abi: fiatTokenAbi, functionName: "DOMAIN_SEPARATOR" }),
    client.getChainId(),
  ]);
  const domain: TokenDomain = { name, version, chainId, verifyingContract: token };
  const computed = domainSeparator({ domain });
  if (computed.toLowerCase() !== separator.toLowerCase()) {
    throw new Error(`Token ${token} does not use the expected EIP-712 domain.`);
  }
  return domain;
}

export function predictAccount(
  client: PublicClient,
  factory: Address,
  keyHash: Hex,
  brake: Address = zeroAddress,
  salt: Hex = ZERO_ROOT,
): Promise<Address> {
  return client.readContract({
    address: factory,
    abi: signatoryFactoryAbi,
    functionName: "predict",
    args: [keyHash, brake, salt],
  });
}

export interface AccountState {
  address: Address;
  deployed: boolean;
  balance: bigint;
  keyHash: Hex | null;
  brake: Address | null;
  frozen: boolean;
  keyEpoch: number;
  freezeEpoch: number;
  nonce: bigint;
  runCount: number;
}

/**
 * The account's state in one round trip. The contract reads are sent together with the code
 * check; on an address with no account yet they fail, and that is not an error.
 */
export async function readAccount(client: PublicClient, account: Address, token: Address): Promise<AccountState> {
  const base = { address: account, abi: signatoryAccountAbi } as const;
  const orNull = <T>(read: Promise<T>): Promise<T | null> => read.catch(() => null);
  const [code, balance, keyHash, brake, frozen, keyEpoch, freezeEpoch, nonce, runCount] = await Promise.all([
    client.getCode({ address: account }),
    client.readContract({ address: token, abi: fiatTokenAbi, functionName: "balanceOf", args: [account] }),
    orNull(client.readContract({ ...base, functionName: "keyHash" })),
    orNull(client.readContract({ ...base, functionName: "brake" })),
    orNull(client.readContract({ ...base, functionName: "frozen" })),
    orNull(client.readContract({ ...base, functionName: "keyEpoch" })),
    orNull(client.readContract({ ...base, functionName: "freezeEpoch" })),
    orNull(client.readContract({ ...base, functionName: "nonce" })),
    orNull(client.readContract({ ...base, functionName: "runCount" })),
  ]);
  if (!code || code === "0x") {
    return {
      address: account,
      deployed: false,
      balance,
      keyHash: null,
      brake: null,
      frozen: false,
      keyEpoch: 0,
      freezeEpoch: 0,
      nonce: 0n,
      runCount: 0,
    };
  }
  if (
    keyHash === null ||
    brake === null ||
    frozen === null ||
    keyEpoch === null ||
    freezeEpoch === null ||
    nonce === null ||
    runCount === null
  ) {
    throw new Error(`Could not read the account at ${account}.`);
  }
  return {
    address: account,
    deployed: true,
    balance,
    keyHash,
    brake,
    frozen,
    keyEpoch,
    freezeEpoch,
    nonce,
    runCount: Number(runCount),
  };
}

/**
 * Where a line stands.
 *
 *   paid      tUSD8 recorded the transfer (its `AuthorizationUsed` event has been found)
 *   canceled  tUSD8 recorded a cancellation of the authorization (`AuthorizationCanceled`)
 *   closed    tUSD8 will not accept the authorization again, and which of the two it was has
 *             not been read yet
 *   stopped   the account refuses it: the brake or the key stopped the line or its run
 *   expired   its run is no longer live (dates, key rotation), or its own window has passed
 *   scheduled approved, not yet due
 *   payable   approved and due: anyone may settle it now
 *
 * Paying and canceling both use up the authorization's nonce, so the nonce alone never says
 * "paid": only the token's own event does.
 */
export type LineStatus = "scheduled" | "payable" | "paid" | "canceled" | "closed" | "stopped" | "expired";

/** What used up an EIP-3009 nonce: the payment it authorized, or its cancellation. */
export interface NonceUse {
  kind: "paid" | "canceled";
  /** The transaction that used it: the payment's receipt, or the cancellation. */
  tx: Hex;
  block: bigint;
}

/**
 * Somewhere to keep nonce uses once found. They never change, so a caller may keep them as long
 * as it likes (the app keeps them in the browser); without one they are kept for the process.
 */
export interface UseBook {
  get(key: string): NonceUse | undefined;
  set(key: string, use: NonceUse): void;
}

export const nonceKey = (token: Address, authorizer: Address, nonce: Hex) => `${token}:${authorizer}:${nonce}`.toLowerCase();

const processBook: UseBook = new Map<string, NonceUse>();

export interface RunLineView extends Line {
  index: number;
  digest: Hex;
  status: LineStatus;
  pinned: boolean;
  /** For a paid or canceled line, the transaction that did it. */
  use: NonceUse | null;
  /** The reference as a person reads it: its text, or the invoice label its ID was derived from. */
  invoice: string;
}

export interface RunView {
  /** The run's place among the account's runs, 1 for the first approved: the batch in its invoice IDs. */
  number: number;
  root: Hex;
  token: Address;
  approvedAt: bigint;
  approvedBlock: bigint;
  notAfter: bigint;
  total: bigint;
  releaser: Address;
  memo: Hex;
  stopped: boolean;
  live: boolean;
  lines: RunLineView[];
  approvalTx: Hex | null;
}

export interface ReadRunsOptions {
  /** The block the caller has just read: its time decides what is due, its number how far to look for payments. */
  block?: { number: bigint; timestamp: bigint };
  /** `runCount`, when the caller has just read it. */
  count?: number;
  /** Where nonce uses found earlier are kept, and new ones are put. */
  uses?: UseBook;
}

/**
 * Every run an account has approved, rebuilt from the chain alone: the roots from storage,
 * the lines from the events of the approval block, and each line's state from the token.
 *
 * The runs are read side by side, so the whole thing costs four round trips to the node however
 * many runs there are. Pass `count` and `block` when the caller has just read them, and they save
 * a fifth. A line whose nonce has been used is then looked up once (see `findNonceUse`) to tell a
 * payment from a cancellation; what is found is kept in `uses` and never looked up again.
 */
export async function readRuns(client: PublicClient, account: Address, options: ReadRunsOptions = {}): Promise<RunView[]> {
  const base = { address: account, abi: signatoryAccountAbi } as const;
  const [total, block] = await Promise.all([
    options.count ?? client.readContract({ ...base, functionName: "runCount" }).then(Number),
    options.block ?? client.getBlock().then((head) => ({ number: head.number, timestamp: head.timestamp })),
  ]);
  const uses = options.uses ?? processBook;
  const views = await Promise.all(Array.from({ length: total }, (_, i) => readRun(client, account, i, block, uses)));
  return views.reverse();
}

/**
 * Finds the transaction in which tUSD8 used up `nonce` for `authorizer`, and whether it paid or
 * canceled. Nothing but the chain is asked.
 *
 * Aevum answers `eth_getLogs` for at most 1,000 blocks at a time, and a payment may have settled
 * days after its approval. So the span is first narrowed by reading the nonce's state at a few
 * blocks spread across it, which the node answers for any past block, until the block where it
 * changed is within one log query. A span of a million blocks takes three such rounds.
 *
 * Answers null when the nonce has not been used by `head`, or when its event is not found there
 * (a node that is behind): ask again later rather than read anything into it.
 */
export async function findNonceUse(
  client: PublicClient,
  token: Address,
  authorizer: Address,
  nonce: Hex,
  from: bigint,
  head?: bigint,
): Promise<NonceUse | null> {
  let hi = head ?? (await client.getBlockNumber());
  // The nonce is taken to be unused at `lo` and known to be used at `hi`.
  let lo = from > 0n ? from - 1n : 0n;
  while (hi - lo > MAX_LOG_RANGE) {
    const step = (hi - lo) / BigInt(SPLITS);
    const points = Array.from({ length: SPLITS - 1 }, (_, i) => lo + step * BigInt(i + 1));
    const states = await Promise.all(
      points.map((blockNumber) =>
        client.readContract({
          address: token,
          abi: fiatTokenAbi,
          functionName: "authorizationState",
          args: [authorizer, nonce],
          blockNumber,
        }),
      ),
    );
    const first = states.indexOf(true);
    if (first === -1) lo = points[points.length - 1]!;
    else {
      hi = points[first]!;
      if (first > 0) lo = points[first - 1]!;
    }
  }
  const range = { address: token, args: { authorizer, nonce }, fromBlock: lo + 1n, toBlock: hi } as const;
  const [paid, canceled] = await Promise.all([
    client.getContractEvents({ ...range, abi: fiatTokenAbi, eventName: "AuthorizationUsed" }),
    client.getContractEvents({ ...range, abi: fiatTokenAbi, eventName: "AuthorizationCanceled" }),
  ]);
  const log = paid[0] ?? canceled[0];
  if (!log?.transactionHash || log.blockNumber === null) return null;
  return { kind: paid[0] ? "paid" : "canceled", tx: log.transactionHash, block: log.blockNumber };
}

/** Each search round reads the nonce at this many blocks, less one, in a single batch. */
const SPLITS = 16;

/**
 * The nonces a mined transaction used up on `token`, as `findNonceUse` would find them later.
 * An app that has just waited for its own payment can keep these and skip the search.
 */
export function nonceUsesIn(receipt: TransactionReceipt, token: Address): { key: string; use: NonceUse }[] {
  if (receipt.status !== "success") return [];
  return parseEventLogs({ abi: fiatTokenAbi, eventName: ["AuthorizationUsed", "AuthorizationCanceled"], logs: receipt.logs })
    .filter((log) => log.address.toLowerCase() === token.toLowerCase())
    .map((log) => ({
      key: nonceKey(token, log.args.authorizer, log.args.nonce),
      use: { kind: log.eventName === "AuthorizationUsed" ? "paid" : "canceled", tx: receipt.transactionHash, block: receipt.blockNumber },
    }));
}

async function readRun(
  client: PublicClient,
  account: Address,
  i: number,
  block: { number: bigint; timestamp: bigint },
  uses: UseBook,
): Promise<RunView> {
  const timestamp = block.timestamp;
  const base = { address: account, abi: signatoryAccountAbi } as const;
  const root = await client.readContract({ ...base, functionName: "runRoots", args: [BigInt(i)] });
  const [run, live] = await Promise.all([
    client.readContract({ ...base, functionName: "runs", args: [root] }),
    client.readContract({ ...base, functionName: "runLive", args: [root] }),
  ]);
  const [token, approvedAt, , notAfter, , stopped, releaser, approvedBlock, total] = run;

  const [approvals, lineLogs] = await Promise.all([
    client.getContractEvents({
      ...base,
      eventName: "RunApproved",
      args: { root },
      fromBlock: approvedBlock,
      toBlock: approvedBlock,
    }),
    client.getContractEvents({
      ...base,
      eventName: "LineAuthorized",
      args: { root },
      fromBlock: approvedBlock,
      toBlock: approvedBlock,
    }),
  ]);

  const ordered = [...lineLogs].sort((a, b) => Number(a.args.index! - b.args.index!));
  const memo = approvals[0]?.args.memo ?? ZERO_ROOT;
  // A line's invoice ID was derived from the run's number when it was signed: normally its place
  // here, and the app also names that number at the end of the run's memo ("Demo suppliers 2").
  const named = /(\d+)\s*$/.exec(refText(memo) ?? "")?.[1];
  const batches = [i + 1, ...(named && Number(named) !== i + 1 ? [Number(named)] : [])];
  const lines = await Promise.all(
    ordered.map(async (log): Promise<RunLineView> => {
      const a = log.args;
      const digest = a.digest!;
      const [used, lineStopped, pinnedRoot] = await Promise.all([
        client.readContract({
          address: token,
          abi: fiatTokenAbi,
          functionName: "authorizationState",
          args: [account, a.nonce!],
        }),
        client.readContract({ ...base, functionName: "stopped", args: [digest] }),
        client.readContract({ ...base, functionName: "pinned", args: [digest] }),
      ]);
      // A used nonce was either paid or canceled; only the token's event says which.
      let use: NonceUse | null = null;
      if (used) {
        const key = nonceKey(token, account, a.nonce!);
        use = uses.get(key) ?? null;
        if (!use) {
          use = await findNonceUse(client, token, account, a.nonce!, approvedBlock, block.number).catch(() => null);
          if (use) uses.set(key, use);
        }
      }
      let status: LineStatus;
      if (used) status = use ? use.kind : "closed";
      else if (lineStopped || stopped) status = "stopped";
      else if (!live || timestamp >= a.validBefore!) status = "expired";
      else if (timestamp <= a.validAfter!) status = "scheduled";
      else status = "payable";
      return {
        invoice: referenceText(a.ref!, account, Number(a.index!), batches),
        index: Number(a.index!),
        to: a.to!,
        value: a.value!,
        validAfter: a.validAfter!,
        validBefore: a.validBefore!,
        nonce: a.nonce!,
        pull: a.pull!,
        ref: a.ref!,
        digest,
        status,
        pinned: pinnedRoot !== ZERO_ROOT,
        use,
      };
    }),
  );

  return {
    number: i + 1,
    root,
    token,
    approvedAt,
    approvedBlock,
    notAfter,
    total,
    releaser,
    memo,
    stopped,
    live,
    lines,
    approvalTx: approvals[0]?.transactionHash ?? null,
  };
}

/** What the organizers' Checkout recorded for an order. */
export async function readOrder(client: PublicClient, checkout: Address, orderId: Hex) {
  const payment = await client.readContract({
    address: checkout,
    abi: checkoutAbi,
    functionName: "paymentOf",
    args: [orderId],
  });
  return { paid: payment.payer !== zeroAddress, ...payment };
}
