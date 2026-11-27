import { isHex, type Address, type Hex } from "viem";

/**
 * Transactions the relayer has sent for this browser whose outcome is not known yet.
 *
 * One is kept from the moment the relayer answers with its hash until a receipt says how it
 * ended, so a reload, a closed tab or a slow block never loses it. While it is kept, the action it
 * carries out is not sent again: the page can only ask Aevum about the same transaction.
 */
export interface Sent {
  /** The action it carries out, named as the page names it: "approve", "settle:<digest>", … */
  id: string;
  hash: Hex;
  /** What it does, while it is pending: "Paying INV-8DAD-102". */
  doing: string;
  /** What the page says once it is confirmed. */
  done: string;
  /** What the confirmed transaction's link says, when not its short hash. */
  link?: string;
  /** The guide step it was sent for. */
  step?: string;
  sentAt: number;
}

const SLOT = "signatory.sent.v1";

type Book = Record<string, Sent[]>;

function load(): Book {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SLOT) ?? "{}") as Book;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function save(book: Book) {
  try {
    window.localStorage.setItem(SLOT, JSON.stringify(book));
  } catch {
    // Without storage a reload forgets the hash; the relayer still never sends the same request twice.
  }
}

const valid = (entry: Partial<Sent> | null | undefined): entry is Sent =>
  Boolean(entry && typeof entry.id === "string" && isHex(entry.hash) && entry.hash.length === 66 && typeof entry.doing === "string");

export const sentStore = {
  list(account: Address): Sent[] {
    return (load()[account.toLowerCase()] ?? []).filter(valid);
  },
  add(account: Address, entry: Sent) {
    const book = load();
    const key = account.toLowerCase();
    book[key] = [...(book[key] ?? []).filter((kept) => kept.hash !== entry.hash), entry];
    save(book);
  },
  remove(account: Address, hash: Hex) {
    const book = load();
    const key = account.toLowerCase();
    const left = (book[key] ?? []).filter((kept) => kept.hash !== hash);
    if (left.length > 0) book[key] = left;
    else delete book[key];
    save(book);
  },
};
