import type { Address } from "viem";
import { chain } from "./chain";
import {
  accountsOf,
  chainOf,
  connectWallet,
  findWallet,
  onAccess,
  revoke,
  switchToAevum,
  watchWallet,
  type ConnectStep,
  type Connection,
  type FoundWallet,
} from "./injected";
import { walletStore } from "./wallet";

/**
 * The visitor's wallet as it stands right now: connected to this page or not, on which account,
 * on which network. The header's control shows it and the app's first screen offers it.
 *
 * This is the live link only. Which wallet an account was opened with is a fact about that
 * account and is kept with it (see `wallet.ts`); the two can differ, and the app says so when
 * they do.
 */
export interface Live {
  /** `restoring`: after a reload, a remembered wallet is being asked, without opening it, whether it still knows this page. */
  status: "idle" | "restoring" | "connected";
  connection: Connection | null;
  /** The wallet's mark, once the wallet has been found. */
  icon?: string;
  /** The network the wallet is on for this page, when it has said. */
  chainId: number | null;
}

const SLOT = "signatory.connection.v1";
const IDLE: Live = { status: "idle", connection: null, chainId: null };

let live: Live = IDLE;
let started = false;
let watched: FoundWallet | null = null;
let unwatch: (() => void) | null = null;
const listeners = new Set<() => void>();

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function set(next: Live) {
  live = next;
  for (const listener of listeners) listener();
}

function remember(connection: Connection | null) {
  try {
    if (connection) window.localStorage.setItem(SLOT, JSON.stringify(connection));
    else window.localStorage.removeItem(SLOT);
  } catch {
    // Without storage the connection lasts as long as the page does.
  }
}

function remembered(): Connection | undefined {
  try {
    const stored = JSON.parse(window.localStorage.getItem(SLOT) ?? "null") as Partial<Connection> | null;
    if (stored && typeof stored.address === "string" && /^0x[0-9a-fA-F]{40}$/.test(stored.address) && typeof stored.rdns === "string") {
      return { address: stored.address as Address, rdns: stored.rdns, name: typeof stored.name === "string" ? stored.name : "Your wallet" };
    }
  } catch {
    // Unreadable: nothing is remembered.
  }
  return undefined;
}

function show(wallet: FoundWallet, address: Address, chainId: number | null) {
  const connection: Connection = { address, name: wallet.name, rdns: wallet.rdns };
  remember(connection);
  set({ status: "connected", connection, icon: wallet.icon, chainId });
}

/** Follows a wallet as the visitor changes its account or network, or locks and unlocks it. */
function attach(wallet: FoundWallet) {
  if (watched === wallet) return;
  unwatch?.();
  watched = wallet;
  unwatch = watchWallet(wallet, {
    accounts: (accounts) => {
      const address = accounts[0];
      if (!address) {
        // Locked, or taken off the wallet's list of sites. It is still watched: unlocking brings it back.
        if (live.status !== "idle") set(IDLE);
        return;
      }
      if (live.status === "connected" && live.connection && same(live.connection.address, address)) return;
      const known = live.status === "connected" ? live.chainId : null;
      show(wallet, address, known);
      if (known === null) void chainOf(wallet).then((chainId) => live.connection?.address === address && set({ ...live, chainId }));
    },
    chain: (chainId) => {
      if (live.status === "connected") set({ ...live, chainId });
    },
  });
}

function detach() {
  unwatch?.();
  unwatch = null;
  watched = null;
}

/** After a reload: asks the remembered wallet, without opening it, whether it still shares an account. */
function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  // A wallet signing for its account shows it is connected, however the page came to ask it.
  onAccess((wallet, address) => {
    if (live.status === "connected" && live.connection && same(live.connection.address, address)) return;
    attach(wallet);
    show(wallet, address, chain.id);
  });
  const stored = remembered() ?? walletStore.get()?.connection;
  if (!stored) return;
  set({ status: "restoring", connection: stored, chainId: null });
  void (async () => {
    const wallet = await findWallet(stored.rdns);
    // The visitor may have connected by hand in the meantime.
    if (live.status !== "restoring") return;
    if (!wallet) return set(IDLE);
    attach(wallet);
    const [accounts, chainId] = await Promise.all([accountsOf(wallet), chainOf(wallet)]);
    if (live.status !== "restoring") return;
    const address = accounts.find((account) => same(account, stored.address)) ?? accounts[0];
    if (!address) return set(IDLE);
    show(wallet, address, chainId);
  })();
}

export const liveConnection = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    start();
    return () => {
      listeners.delete(listener);
    };
  },
  get: () => live,
  getServer: () => IDLE,

  /** Asks a wallet for its account and to be on Aevum. Throws, in plain words, if the visitor or the wallet says no. */
  async connect(wallet: FoundWallet, onStep?: (step: ConnectStep) => void): Promise<Connection> {
    const connection = await connectWallet(wallet, onStep);
    attach(wallet);
    show(wallet, connection.address, chain.id);
    return connection;
  },

  /** Forgets the connection here and asks the wallet to forget this page. An account opened with it stays as it is. */
  async disconnect(): Promise<void> {
    const wallet = watched;
    detach();
    remember(null);
    set(IDLE);
    if (wallet) await revoke(wallet);
  },

  /** Moves the connected wallet to Aevum now. It is moved anyway before anything is signed. */
  async toAevum(): Promise<void> {
    if (!watched) return;
    await switchToAevum(watched);
    if (live.status === "connected") set({ ...live, chainId: chain.id });
  },
};

// ---------------------------------------------------------------- the picker

// Whether the list of wallets is open. The header's control and the app's first screen both open it.
let open = false;
const pickerListeners = new Set<() => void>();

function setOpen(next: boolean) {
  if (open === next) return;
  open = next;
  for (const listener of pickerListeners) listener();
}

export const picker = {
  subscribe(listener: () => void) {
    pickerListeners.add(listener);
    return () => {
      pickerListeners.delete(listener);
    };
  },
  get: () => open,
  getServer: () => false,
  open: () => setOpen(true),
  close: () => setOpen(false),
};
