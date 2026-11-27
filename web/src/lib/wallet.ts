import type { Address } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { isValidMnemonic, newMnemonic, walletFromMnemonic, type SignatoryWallet } from "@signatory/core";
import { walletSigner, type Connection, type Signer } from "./injected";

/**
 * What the visitor works the app with. Testnet only.
 *
 * The account's own key is always the same thing: an ML-DSA-65 key derived from a mnemonic that
 * is made in this browser, kept in its local storage and never sent anywhere. No browser wallet
 * can hold such a key, and deriving it from a wallet's signature would make it exactly as weak
 * as that wallet's elliptic-curve key, so it is never taken from a connected wallet.
 *
 * What varies is where the two ordinary keys come from: today's wallet, which funds the account,
 * and the brake, which can only stop things.
 *
 *   demo  both are derived from the same mnemonic (m/44'/60'/0'/0/0 and .../1): nothing to install.
 *   own   both are the visitor's connected wallet, which signs each request itself.
 */
export interface AppWallet extends Omit<SignatoryWallet, "legacy"> {
  mnemonic: string;
  source: "demo" | "own";
  /** Today's wallet: an ordinary ECDSA key. Used only to move funds out of it. */
  legacy: Signer;
  /** The account's brake: an ordinary key that can stop a line, stop a run or freeze, and nothing else. */
  brake: Signer;
  /** The visitor's wallet, when that is the source. */
  connection?: Connection;
}

const STORAGE_KEY = "signatory.demo.mnemonic.v1";
const OWN_KEY = "signatory.wallet.own.v1";
let current: AppWallet | null | undefined;
const listeners = new Set<() => void>();

function build(mnemonic: string, connection?: Connection): AppWallet {
  const normalized = mnemonic.trim().split(/\s+/).join(" ");
  const keys = walletFromMnemonic(normalized);
  if (connection) {
    const signer = walletSigner(connection);
    return { ...keys, mnemonic: normalized, source: "own", legacy: signer, brake: signer, connection };
  }
  return { ...keys, mnemonic: normalized, source: "demo", brake: mnemonicToAccount(normalized, { addressIndex: 1 }) };
}

function readConnection(): Connection | undefined {
  try {
    const stored = JSON.parse(window.localStorage.getItem(OWN_KEY) ?? "null") as Partial<Connection> | null;
    if (stored && typeof stored.address === "string" && /^0x[0-9a-fA-F]{40}$/.test(stored.address) && typeof stored.rdns === "string") {
      return { address: stored.address as Address, rdns: stored.rdns, name: typeof stored.name === "string" ? stored.name : "Your wallet" };
    }
  } catch {
    // Unreadable: treat the key as a demo wallet's.
  }
  return undefined;
}

function emit() {
  for (const listener of listeners) listener();
}

function keep(wallet: AppWallet): AppWallet {
  current = wallet;
  try {
    window.localStorage.setItem(STORAGE_KEY, wallet.mnemonic);
    if (wallet.connection) window.localStorage.setItem(OWN_KEY, JSON.stringify(wallet.connection));
    else window.localStorage.removeItem(OWN_KEY);
  } catch {
    // Without storage the wallet lives until the tab closes.
  }
  emit();
  return wallet;
}

export const walletStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** The stored wallet, or null. Reads local storage once. */
  get(): AppWallet | null {
    if (current !== undefined) return current;
    current = null;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored && isValidMnemonic(stored)) current = build(stored, readConnection());
    } catch {
      // Storage may be blocked; the page then simply starts without a key.
    }
    return current;
  },
  getServer: (): AppWallet | null => null,
  /** A demo wallet: a fresh mnemonic, and every key from it. */
  create(): AppWallet {
    return this.use(newMnemonic());
  },
  /** A demo wallet from a mnemonic the visitor already has. */
  use(mnemonic: string): AppWallet {
    if (!isValidMnemonic(mnemonic)) throw new Error("That is not a valid BIP-39 mnemonic.");
    return keep(build(mnemonic));
  },
  /** The visitor's own wallet as today's wallet and brake, with a fresh (or given) mnemonic for the account's key. */
  adopt(connection: Connection, mnemonic: string = newMnemonic()): AppWallet {
    if (!isValidMnemonic(mnemonic)) throw new Error("That is not a valid BIP-39 mnemonic.");
    return keep(build(mnemonic, connection));
  },
  forget() {
    current = null;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(OWN_KEY);
    } catch {
      // nothing to remove
    }
    emit();
  },
};
