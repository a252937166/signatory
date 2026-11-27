import { isHex, type TransactionReceipt } from "viem";
import { nonceUsesIn, type NonceUse, type UseBook } from "@signatory/core";
import { deployment } from "./chain";

/**
 * Payments and cancellations already found on Aevum, kept in this browser.
 *
 * Whether a line was paid or canceled is always read from the chain (see `findNonceUse`); once
 * found it never changes, so it is kept here to spare the search on the next visit. Clearing this
 * storage costs a few seconds of looking it up again, nothing else.
 */
const SLOT = "signatory.uses.v1";

type Stored = Record<string, { kind: NonceUse["kind"]; tx: string; block: string }>;

let memory: Map<string, NonceUse> | null = null;

function load(): Map<string, NonceUse> {
  if (memory) return memory;
  memory = new Map();
  try {
    const stored = JSON.parse(window.localStorage.getItem(SLOT) ?? "{}") as Stored;
    for (const [key, value] of Object.entries(stored)) {
      if ((value.kind === "paid" || value.kind === "canceled") && isHex(value.tx) && /^\d+$/.test(value.block)) {
        memory.set(key, { kind: value.kind, tx: value.tx, block: BigInt(value.block) });
      }
    }
  } catch {
    // Nothing kept, or no storage: everything is looked up on the chain instead.
  }
  return memory;
}

function save(book: Map<string, NonceUse>) {
  const stored: Stored = {};
  for (const [key, use] of book) stored[key] = { kind: use.kind, tx: use.tx, block: use.block.toString() };
  try {
    window.localStorage.setItem(SLOT, JSON.stringify(stored));
  } catch {
    // Keeping them is only a saving.
  }
}

export const nonceBook: UseBook = {
  get: (key) => load().get(key),
  set: (key, use) => {
    const book = load();
    book.set(key, use);
    save(book);
  },
};

/** Keeps what a transaction this browser has just waited for paid or canceled, so it is known at once. */
export function noteReceipt(receipt: TransactionReceipt) {
  for (const { key, use } of nonceUsesIn(receipt, deployment.token)) nonceBook.set(key, use);
}
