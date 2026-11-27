"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseAbi, TransactionReceiptNotFoundError, type Address, type Hex } from "viem";
import { MULTICALL3, readAccount, readRuns, type AccountState, type RunView } from "@signatory/core";
import { client, deployment } from "@/lib/chain";
import { accountAddressOf, balanceOf } from "@/lib/operations";
import { sentStore, type Sent } from "@/lib/sent";
import { nonceBook, noteReceipt } from "@/lib/uses";
import type { AppWallet } from "@/lib/wallet";

// Multicall3 can say which block a batch of reads was answered at.
const clockAbi = parseAbi(["function getBlockNumber() view returns (uint256)"]);

/** Something that went wrong before a transaction was sent: nothing reached the chain. */
export interface Notice {
  tone: "error";
  text: string;
}

/** What an action left on the chain. */
export interface Done {
  hash: Hex;
  gasUsed: bigint;
}

/** How an action is described while its transaction is out and once it is in. */
export interface ActText {
  /** What it does, while it is pending: "Paying INV-8DAD-102". */
  doing: string;
  /** What the page says once it is confirmed. */
  done: string;
  /** What the confirmed transaction's link says, when not its short hash. */
  link?: string;
  /** The guide step it is sent for. */
  step?: string;
}

/**
 * Where a sent transaction stands, as far as this page knows.
 *
 *   pending      sent; no receipt yet, and Aevum is answering
 *   confirmed    mined, and it did what it was sent to do
 *   reverted     mined, and it failed: it changed nothing but its gas
 *   slow         no receipt after the wait; it may still be mined
 *   unreachable  Aevum's RPC is not answering, so where it stands is unknown
 *
 * Only the first three are read from a receipt. The last two keep the transaction, and the page
 * asks Aevum about the same hash again; it never sends the action a second time.
 */
export type TxState = "pending" | "confirmed" | "reverted" | "slow" | "unreachable";

export interface TxView extends Sent {
  state: TxState;
  /** Aevum is being asked about it right now. */
  checking: boolean;
  gasUsed?: bigint;
}

const unresolved = (state: TxState) => state === "pending" || state === "slow" || state === "unreachable";

/** How long the page waits for a receipt after sending, and after the visitor asks it to check again. */
const FIRST_WAIT_MS = 120_000;
const CHECK_WAIT_MS = 30_000;
/** Failed reads in a row after which Aevum is taken to be unreachable. */
const UNREACHABLE_AFTER = 3;

export interface AccountView {
  /** The account's address, known before the account exists. Null until predicted. */
  address: Address | null;
  state: AccountState | null;
  /** tUSD8 in today's wallet: the demo's ordinary key, or the visitor's connected wallet. */
  walletBalance: bigint | null;
  runs: RunView[] | null;
  /** Chain time in seconds, advanced locally between reads. */
  now: number;
  /** Id of the action in flight, if any. */
  busy: string | null;
  notice: Notice | null;
  /** Transactions sent from this page, newest last: those still out, and those settled since it opened. */
  txs: TxView[];
  /** Ids of actions whose transaction is out: none of them may be sent again. */
  outstanding: ReadonlySet<string>;
  /** Could not reach the chain on the last read. */
  offline: boolean;
  /** Reads in a row that could not reach the chain. */
  failures: number;
  /** A read is on its way because the visitor asked for one. */
  retrying: boolean;
  /**
   * Runs an action: sign, submit, keep the hash the relayer answers with, wait for the receipt,
   * then read the chain again. It answers with the mined transaction, or null if it is not (yet)
   * confirmed. An action whose earlier transaction is still out is not sent again: the page asks
   * Aevum about that transaction instead.
   */
  act: (id: string, send: () => Promise<Hex>, text: ActText) => Promise<Done | null>;
  /** Asks Aevum again about a transaction already sent. It only reads. */
  check: (hash: Hex) => void;
  /** Takes a settled transaction off the page. */
  forget: (hash: Hex) => void;
  /** Reads the account again now, without waiting for the next poll. */
  refresh: () => Promise<void>;
  /** The visitor's own "try again": a read now, shown as under way until it answers. */
  retry: () => void;
  dismiss: () => void;
}

/** Everything the console shows about one wallet's account, read from Aevum and kept fresh. */
export function useAccount(wallet: AppWallet | null | undefined): AccountView {
  const [address, setAddress] = useState<Address | null>(null);
  const [state, setState] = useState<AccountState | null>(null);
  const [walletBalance, setWalletBalance] = useState<bigint | null>(null);
  const [runs, setRuns] = useState<RunView[] | null>(null);
  const [skew, setSkew] = useState(0);
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 1000));
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [offline, setOffline] = useState(false);
  const [failures, setFailures] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const generation = useRef(0);
  // Whether this wallet's account has been shown once. Until then the account appears as soon as
  // it is read, ahead of its runs; afterwards both are replaced together so they never disagree.
  const shown = useRef(false);
  // The newest block a reading has come from. The public RPC is several nodes, and one that is a
  // block or two behind would show the account as it was a moment ago (not opened, not funded):
  // a reading older than one already shown is dropped.
  const newest = useRef(0n);

  useEffect(() => {
    generation.current += 1;
    shown.current = false;
    newest.current = 0n;
    setState(null);
    setWalletBalance(null);
    setRuns(null);
    setNotice(null);
    setFailures(0);
    setTxs([]);
    // The address follows from the key alone, so it is known before anything is read.
    setAddress(wallet ? accountAddressOf(wallet) : null);
  }, [wallet]);

  const refresh = useCallback(async () => {
    if (!wallet || !address) return;
    const mine = generation.current;
    try {
      const [next, legacy, block, answeredAt] = await Promise.all([
        readAccount(client, address, deployment.token),
        balanceOf(wallet.legacy.address),
        client.getBlock(),
        // Joins the same aggregated call as the contract reads above, so it dates them.
        client.readContract({ address: MULTICALL3, abi: clockAbi, functionName: "getBlockNumber" }),
      ]);
      if (mine !== generation.current) return;
      // The code check travels with the block, the contract reads with the clock: the older of the two dates the reading.
      const seen = block.number !== null && block.number < answeredAt ? block.number : answeredAt;
      if (seen < newest.current) return;
      newest.current = seen;
      if (!shown.current) {
        setState(next);
        setWalletBalance(legacy);
      }
      const nextRuns =
        next.deployed && next.runCount > 0
          ? await readRuns(client, address, {
              block: { number: block.number ?? seen, timestamp: block.timestamp },
              count: next.runCount,
              uses: nonceBook,
            })
          : [];
      if (mine !== generation.current) return;
      shown.current = true;
      setState(next);
      setWalletBalance(legacy);
      setRuns(nextRuns);
      setSkew(Number(block.timestamp) - Math.floor(Date.now() / 1000));
      setOffline(false);
      setFailures(0);
    } catch {
      if (mine !== generation.current) return;
      setOffline(true);
      setFailures((count) => count + 1);
    }
  }, [wallet, address]);

  const retry = useCallback(() => {
    setRetrying(true);
    void refresh().finally(() => setRetrying(false));
  }, [refresh]);

  useEffect(() => {
    if (!address) return;
    void refresh();
    const timer = window.setInterval(() => document.visibilityState === "visible" && void refresh(), 7_000);
    return () => window.clearInterval(timer);
  }, [address, refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => setTick(Math.floor(Date.now() / 1000)), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  // ----------------------------------------------------------- transactions
  const [txs, setTxs] = useState<TxView[]>([]);
  const put = useCallback((view: TxView) => setTxs((current) => [...current.filter((tx) => tx.hash !== view.hash), view]), []);
  // Hashes being asked about right now, so that two checks of one transaction never overlap.
  const watching = useRef(new Set<Hex>());

  /**
   * Asks Aevum about one sent transaction, once a second, until it has a receipt or `ms` pass.
   * It only reads: nothing here can send anything.
   */
  const watch = useCallback(
    async (entry: Sent, ms: number): Promise<Done | null> => {
      if (!address || watching.current.has(entry.hash)) return null;
      watching.current.add(entry.hash);
      const mine = generation.current;
      const was = txs.find((tx) => tx.hash === entry.hash)?.state;
      put({ ...entry, state: was && was !== "confirmed" && was !== "reverted" ? was : "pending", checking: true });
      const until = Date.now() + ms;
      let failed = 0;
      let answered = false;
      try {
        for (;;) {
          try {
            const receipt = await client.getTransactionReceipt({ hash: entry.hash });
            if (mine !== generation.current) return null;
            sentStore.remove(address, entry.hash);
            if (receipt.status === "success") {
              // A payment this page has just made is known at once; nothing needs looking up.
              noteReceipt(receipt);
              await refresh();
              put({ ...entry, state: "confirmed", checking: false, gasUsed: receipt.gasUsed });
              return { hash: entry.hash, gasUsed: receipt.gasUsed };
            }
            await refresh();
            put({ ...entry, state: "reverted", checking: false, gasUsed: receipt.gasUsed });
            return null;
          } catch (problem) {
            if (problem instanceof TransactionReceiptNotFoundError) {
              answered = true;
              failed = 0;
              put({ ...entry, state: "pending", checking: true });
            } else if (++failed >= UNREACHABLE_AFTER) {
              put({ ...entry, state: "unreachable", checking: false });
              return null;
            }
          }
          if (mine !== generation.current) return null;
          if (Date.now() >= until) {
            put({ ...entry, state: answered ? "slow" : "unreachable", checking: false });
            return null;
          }
          await new Promise((resolve) => window.setTimeout(resolve, 1_000));
        }
      } finally {
        watching.current.delete(entry.hash);
      }
    },
    // `txs` is read once, for the state shown before the first answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [address, put, refresh],
  );

  // Transactions sent before a reload are picked up again: shown as they were, and asked about.
  const resumed = useRef<Address | null>(null);
  useEffect(() => {
    if (!address || resumed.current === address) return;
    resumed.current = address;
    const kept = sentStore.list(address);
    setTxs(kept.map((entry) => ({ ...entry, state: "pending", checking: true })));
    for (const entry of kept) void watch(entry, FIRST_WAIT_MS);
  }, [address, watch]);

  const act = useCallback<AccountView["act"]>(
    async (id, send, text) => {
      if (!address) return null;
      // An action whose transaction is still out is never sent again; the same transaction is asked about.
      const out = sentStore.list(address).find((entry) => entry.id === id);
      if (out) return watch(out, CHECK_WAIT_MS);
      setBusy(id);
      setNotice(null);
      try {
        let hash: Hex;
        try {
          hash = await send();
        } catch (problem) {
          setNotice({ tone: "error", text: problem instanceof Error ? problem.message : "That did not go through." });
          return null;
        }
        // Kept before anything else, so that the hash outlives a reload from this moment on.
        const entry: Sent = { id, hash, ...text, sentAt: Date.now() };
        sentStore.add(address, entry);
        return await watch(entry, FIRST_WAIT_MS);
      } finally {
        setBusy(null);
      }
    },
    [address, watch],
  );

  const check = useCallback<AccountView["check"]>(
    (hash) => {
      if (!address) return;
      const out = sentStore.list(address).find((entry) => entry.hash === hash);
      if (out) void watch(out, CHECK_WAIT_MS);
    },
    [address, watch],
  );

  const forget = useCallback<AccountView["forget"]>(
    (hash) => setTxs((current) => current.filter((tx) => tx.hash !== hash || unresolved(tx.state))),
    [],
  );

  const outstanding = useMemo(() => new Set(txs.filter((tx) => unresolved(tx.state)).map((tx) => tx.id)), [txs]);

  return {
    address,
    state,
    walletBalance,
    runs,
    now: tick + skew,
    busy,
    notice,
    txs,
    outstanding,
    offline,
    failures,
    retrying,
    act,
    check,
    forget,
    refresh,
    retry,
    dismiss: () => setNotice(null),
  };
}
