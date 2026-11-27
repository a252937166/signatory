import { createWalletClient, custom, getAddress, isAddress, type Address, type EIP1193Provider, type Hex, type WalletClient } from "viem";
import { toAccount, type LocalAccount } from "viem/accounts";
import { chain } from "./chain";
import { KNOWN_WALLETS, knownByFlags, knownByRdns } from "./wallets";

/**
 * The visitor's own wallet, if they choose to bring one.
 *
 * A browser wallet holds an elliptic-curve key, so it can never be a Signatory account's spending
 * key. What it can be is today's wallet, which funds the account, and the account's brake, which
 * can only stop things. To connect, it is asked for its address and to be on Aevum testnet. After
 * that this page asks it for exactly three kinds of signature, all typed data the wallet shows in
 * full, and never for a transaction:
 *
 *   - a tUSD8 transfer from the wallet into the visitor's own account,
 *   - a stop on one line, or a freeze, of that account,
 *   - and, only if the visitor presses the button for it, the forgery from the drill: a transfer
 *     out of the account, which the chain is then asked about and refuses.
 */
export interface FoundWallet {
  name: string;
  /** The wallet's reverse-DNS name (EIP-6963), or `window.ethereum` for one found the old way. */
  rdns: string;
  provider: EIP1193Provider;
  /** Its mark as a data: image: this page's own drawing for a wallet it knows, else the one the wallet announced. */
  icon?: string;
}

/** A wallet the visitor has connected: enough to show it, and to find it again after a reload. */
export interface Connection {
  address: Address;
  name: string;
  rdns: string;
}

/** What signs for today's wallet and for the brake: a key in this browser, or the visitor's wallet. */
export type Signer = Pick<LocalAccount, "address" | "signTypedData">;

/** The two things a wallet is asked while it connects, in order. */
export type ConnectStep = "account" | "network";

interface Announcement extends Event {
  detail?: { info?: { name?: unknown; rdns?: unknown; icon?: unknown }; provider?: EIP1193Provider };
}

type Ask = (request: { method: string; params?: unknown }) => Promise<unknown>;
const ask = (provider: EIP1193Provider) => provider.request as unknown as Ask;

// The network as the pages name it.
const AEVUM = "QDay Aevum testnet";
const LEGACY = "window.ethereum";
// Wallets answer the request in the same task or the next; this is how long the page waits before
// it settles for a bare `window.ethereum`.
const LISTEN_MS = 150;
const NONE: FoundWallet[] = [];

// ------------------------------------------------------------------ finding

const announced = new Map<string, FoundWallet>();
const watchers = new Set<() => void>();
let wallets: FoundWallet[] = NONE;
let looked: Promise<void> | null = null;
let settled = false;
let bare: FoundWallet | null = null;

/** A wallet's picture of itself is shown only if it is what the standard says it is: an inline image. */
function pictured(icon: unknown): string | undefined {
  return typeof icon === "string" && icon.length < 400_000 && /^data:image\/(svg\+xml|png|jpeg|webp|gif)[;,]/.test(icon) ? icon : undefined;
}

/** The wallet behind `window.ethereum`, for a browser where nothing announced itself. */
function bareWallet(): FoundWallet | null {
  const provider = (window as { ethereum?: EIP1193Provider }).ethereum;
  if (!provider || typeof provider.request !== "function") return null;
  if (bare?.provider !== provider) {
    const known = knownByFlags(provider);
    bare = { name: known?.name ?? "Browser wallet", rdns: LEGACY, provider, icon: known?.icon };
  }
  return bare;
}

const rank = (wallet: FoundWallet) => {
  const at = KNOWN_WALLETS.findIndex((known) => known.rdns.includes(wallet.rdns));
  return at < 0 ? KNOWN_WALLETS.length : at;
};

function publish() {
  const next = [...announced.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  if (next.length === 0 && settled) {
    const fallback = bareWallet();
    if (fallback) next.push(fallback);
  }
  if (next.length === wallets.length && next.every((wallet, n) => wallet === wallets[n])) return;
  wallets = next;
  for (const watcher of watchers) watcher();
}

function hear(event: Event) {
  const { info, provider } = (event as Announcement).detail ?? {};
  const rdns = info?.rdns;
  if (!provider || typeof provider.request !== "function" || typeof rdns !== "string" || rdns === "" || rdns.length > 120) return;
  if (announced.get(rdns)?.provider === provider) return;
  const known = knownByRdns(rdns);
  const said = typeof info?.name === "string" ? info.name.trim().slice(0, 40) : "";
  announced.set(rdns, { name: known?.name ?? (said || "Browser wallet"), rdns, provider, icon: known?.icon ?? pictured(info?.icon) });
  publish();
}

/** Listens for wallets from the first call on, and asks them to announce themselves on every call. */
function look(): Promise<void> {
  if (!looked) {
    window.addEventListener("eip6963:announceProvider", hear);
    looked = new Promise((resolve) => {
      window.setTimeout(() => {
        settled = true;
        publish();
        resolve();
      }, LISTEN_MS);
    });
  }
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  return looked;
}

/**
 * The wallets in this browser, kept current: those that announce themselves (EIP-6963), in the
 * order a visitor would look for them, else whatever set `window.ethereum`.
 */
export const foundWallets = {
  subscribe(watcher: () => void) {
    watchers.add(watcher);
    void look();
    return () => {
      watchers.delete(watcher);
    };
  },
  get: () => wallets,
  getServer: () => NONE,
};

export async function findWallets(): Promise<FoundWallet[]> {
  if (typeof window === "undefined") return NONE;
  await look();
  return wallets;
}

export async function findWallet(rdns: string): Promise<FoundWallet | undefined> {
  const found = (await findWallets()).find((wallet) => wallet.rdns === rdns);
  return found ?? (rdns === LEGACY ? (bareWallet() ?? undefined) : undefined);
}

// ------------------------------------------------------------------- asking

/** The numeric code a wallet attached to its refusal, wherever in the chain of causes it sits. */
export function codeOf(problem: unknown): number | undefined {
  for (
    let at = problem as { code?: unknown; cause?: unknown } | undefined, depth = 0;
    at && depth < 6;
    at = at.cause as typeof at, depth++
  ) {
    if (typeof at.code === "number") return at.code;
  }
  return undefined;
}

/**
 * A wallet's error in words a visitor can act on. Messages written by this page pass through. The
 * wallet's code stays on the error, so a caller can still tell a refusal from a failure.
 */
function explain(problem: unknown, name: string): Error {
  const code = codeOf(problem);
  const said = (message: string) => Object.assign(new Error(message), { code });
  if (code === 4001) return said(`You declined it in ${name}. Nothing was signed or sent.`);
  if (code === -32002) return said(`${name} already has a request waiting. Open it and answer, then try again.`);
  if (code === 4100) return said(`${name} has not approved this account for this page. Unlock it, connect the account, and try again.`);
  if (problem instanceof Error && problem.name === "Error") return problem;
  return said(`${name} did not complete the request. Nothing was sent.`);
}

/** The visitor said no, or has not answered an earlier request yet: nothing else is to be tried. */
const declined = (problem: unknown) => codeOf(problem) === 4001 || codeOf(problem) === -32002;

/**
 * Puts the wallet on Aevum, adding the network first if the wallet has never heard of it.
 * `asking` is called if the wallet has to be asked anything at all.
 */
async function ensureChain(client: WalletClient, name: string, asking?: () => void): Promise<void> {
  if ((await client.getChainId()) === chain.id) return;
  asking?.();
  try {
    await client.switchChain({ id: chain.id });
  } catch (problem) {
    const unknown =
      codeOf(problem) === 4902 ||
      /unrecognized chain|not been added|unknown chain|unsupported chain|chain (id )?(is )?not supported|not configured/i.test(
        String((problem as Error)?.message),
      );
    if (!unknown) throw problem;
    try {
      await client.addChain({ chain });
    } catch (refusal) {
      if (declined(refusal)) throw refusal;
      throw new Error(
        `${name} could not add ${AEVUM} (chain ${chain.id}). Add the network in the wallet by hand, or carry on with the demo wallet.`,
      );
    }
    // Most wallets switch as they add. One that does not is asked once more.
    if ((await client.getChainId()) !== chain.id) await client.switchChain({ id: chain.id });
  }
  if ((await client.getChainId()) !== chain.id) {
    throw new Error(`${name} is still on another network. Switch it to ${AEVUM} and try again.`);
  }
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const addresses = (list: unknown): Address[] =>
  Array.isArray(list)
    ? list.filter((entry): entry is string => typeof entry === "string" && isAddress(entry)).map((entry) => getAddress(entry))
    : [];
const chainNumber = (id: unknown): number | null => {
  const value = typeof id === "string" ? Number.parseInt(id, 16) : typeof id === "number" ? id : Number.NaN;
  return Number.isFinite(value) ? value : null;
};

/**
 * Asks a wallet to be on Aevum and for its account. The wallet shows each request itself.
 *
 * The network is asked for first. MetaMask approves an account network by network: connected
 * first and given the network afterwards, it shows the page the account and then refuses to sign
 * with it there (error 4100). Asked for the network first, it approves the account for that
 * network as it connects. A wallet that takes no network request from a page it does not know
 * yet is asked for its account first instead, and for the network after.
 */
export async function connectWallet(wallet: FoundWallet, onStep?: (step: ConnectStep) => void): Promise<Connection> {
  const client = createWalletClient({ chain, transport: custom(wallet.provider) });
  const network = () => ensureChain(client, wallet.name, () => onStep?.("network"));
  try {
    try {
      await network();
    } catch (problem) {
      if (declined(problem)) throw problem;
    }
    onStep?.("account");
    const [address] = await client.requestAddresses();
    if (!address) throw new Error(`${wallet.name} returned no account.`);
    // Nothing to do if the network was settled above.
    await network();
    return { address, name: wallet.name, rdns: wallet.rdns };
  } catch (problem) {
    throw explain(problem, wallet.name);
  }
}

/** The accounts a wallet already lets this page see, asked without opening the wallet. */
export async function accountsOf(wallet: FoundWallet): Promise<Address[]> {
  try {
    return addresses(await ask(wallet.provider)({ method: "eth_accounts" }));
  } catch {
    return [];
  }
}

/** The network a wallet is on for this page, or null if it would not say. */
export async function chainOf(wallet: FoundWallet): Promise<number | null> {
  try {
    return chainNumber(await ask(wallet.provider)({ method: "eth_chainId" }));
  } catch {
    return null;
  }
}

/** Asks the wallet to move to Aevum now, instead of when something is next signed. */
export async function switchToAevum(wallet: FoundWallet): Promise<void> {
  try {
    await ensureChain(createWalletClient({ chain, transport: custom(wallet.provider) }), wallet.name);
  } catch (problem) {
    throw explain(problem, wallet.name);
  }
}

/** Asks the wallet to forget this page. Not every wallet can; one that cannot simply keeps knowing it. */
export async function revoke(wallet: FoundWallet): Promise<void> {
  try {
    await ask(wallet.provider)({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
  } catch {
    // The connection is forgotten on this side either way.
  }
}

/** Hears a wallet change its account or its network. Answers with the way to stop listening. */
export function watchWallet(
  wallet: FoundWallet,
  on: { accounts: (accounts: Address[]) => void; chain: (chainId: number) => void },
): () => void {
  const { provider } = wallet;
  if (typeof provider.on !== "function") return () => undefined;
  const accountsChanged = (list: unknown) => on.accounts(addresses(list));
  const chainChanged = (id: unknown) => {
    const value = chainNumber(id);
    if (value !== null) on.chain(value);
  };
  provider.on("accountsChanged", accountsChanged);
  provider.on("chainChanged", chainChanged);
  return () => {
    provider.removeListener?.("accountsChanged", accountsChanged);
    provider.removeListener?.("chainChanged", chainChanged);
  };
}

/** Some wallets and hardware bridges answer with a recovery id of 0 or 1 where the chain expects 27 or 28. */
function normalized(signature: Hex): Hex {
  if (signature.length !== 132) return signature;
  const v = parseInt(signature.slice(130), 16);
  return v < 27 ? (`${signature.slice(0, 130)}${(v + 27).toString(16)}` as Hex) : signature;
}

// Told whenever a wallet has just shown, while signing, that it is on an account: the header's
// control then says so without the visitor connecting a second time.
let accessed: ((wallet: FoundWallet, address: Address) => void) | null = null;
export function onAccess(listener: (wallet: FoundWallet, address: Address) => void) {
  accessed = listener;
}

/**
 * A signer backed by the visitor's wallet. The wallet is found again each time something is to be
 * signed, so a reload needs no reconnection until then, and it is checked to be on the same
 * account and on Aevum before it is asked.
 */
export function walletSigner(connection: Connection): Signer {
  const { address, name, rdns } = connection;
  return toAccount({
    address,
    signMessage: async () => {
      throw new Error("This page never asks a connected wallet to sign a plain message.");
    },
    signTransaction: async () => {
      throw new Error("This page never asks a connected wallet to send a transaction.");
    },
    signTypedData: async (typedData) => {
      const wallet = await findWallet(rdns);
      if (!wallet) throw new Error(`${name} was not found in this browser. Open or unlock it and try again.`);
      const client = createWalletClient({ chain, transport: custom(wallet.provider) });
      const mine = (accounts: readonly Address[]) => accounts.some((account) => same(account, address));
      const sign = () => client.signTypedData({ account: address, ...typedData } as Parameters<typeof client.signTypedData>[0]);
      try {
        let accounts = await client.getAddresses();
        if (!mine(accounts)) accounts = await client.requestAddresses();
        if (!mine(accounts)) {
          throw new Error(`${name} is on another account. Switch it to ${address.slice(0, 6)}…${address.slice(-4)} and try again.`);
        }
        await ensureChain(client, name);
        let signature: Hex;
        try {
          signature = await sign();
        } catch (problem) {
          if (codeOf(problem) !== 4100) throw problem;
          // The wallet shows the account and still will not sign with it here: it is locked, or
          // (MetaMask) the account was approved before this network was added. Asking for the
          // account again settles both, and then the signature is asked for once more.
          try {
            await client.requestPermissions({ eth_accounts: {} });
          } catch (refusal) {
            if (declined(refusal)) throw refusal;
            await client.requestAddresses();
          }
          await ensureChain(client, name);
          signature = await sign();
        }
        accessed?.(wallet, address);
        return normalized(signature);
      } catch (problem) {
        throw explain(problem, name);
      }
    },
  });
}
