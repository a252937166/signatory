import { concat, encodeAbiParameters, hashTypedData, hexToBytes, keccak256, stringToHex, toHex, type Address, type Hex } from "viem";

/** One payment drawn on a Signatory account: an EIP-3009 authorization. Mirrors `SignatoryAccount.Line`. */
export interface Line {
  /** Payee, or a contract that pulls the money (Checkout). */
  to: Address;
  /** Token units (tUSD8 has 6 decimals). */
  value: bigint;
  /** The token refuses the payment at or before this time (unix seconds). */
  validAfter: bigint;
  /** The token refuses the payment from this time on (unix seconds). */
  validBefore: bigint;
  /** EIP-3009 nonce. The token allows each nonce once. */
  nonce: Hex;
  /** false: TransferWithAuthorization (anyone submits). true: ReceiveWithAuthorization (payee submits). */
  pull: boolean;
  /** Reference for the books, 32 bytes: an invoice number as text, or the Checkout order id. */
  ref: Hex;
}

const AUTHORIZATION_FIELDS = [
  { name: "from", type: "address" },
  { name: "to", type: "address" },
  { name: "value", type: "uint256" },
  { name: "validAfter", type: "uint256" },
  { name: "validBefore", type: "uint256" },
  { name: "nonce", type: "bytes32" },
] as const;

export interface TokenDomain {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: Address;
}

/** The digest the token presents to the account for `line` (EIP-3009, FiatToken v2.2). */
export function lineDigest(domain: TokenDomain, account: Address, line: Line): Hex {
  const message = {
    from: account,
    to: line.to,
    value: line.value,
    validAfter: line.validAfter,
    validBefore: line.validBefore,
    nonce: line.nonce,
  };
  return line.pull
    ? hashTypedData({
        domain,
        types: { ReceiveWithAuthorization: AUTHORIZATION_FIELDS },
        primaryType: "ReceiveWithAuthorization",
        message,
      })
    : hashTypedData({
        domain,
        types: { TransferWithAuthorization: AUTHORIZATION_FIELDS },
        primaryType: "TransferWithAuthorization",
        message,
      });
}

/** The digest the token presents for `cancelAuthorization(account, nonce)`. */
export function cancelDigest(domain: TokenDomain, account: Address, nonce: Hex): Hex {
  return hashTypedData({
    domain,
    types: {
      CancelAuthorization: [
        { name: "authorizer", type: "address" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "CancelAuthorization",
    message: { authorizer: account, nonce },
  });
}

/** The nonce the starter-kit Checkout requires for `orderId`: keccak256(abi.encode(checkout, orderId)). */
export function checkoutNonce(checkout: Address, orderId: Hex): Hex {
  return keccak256(encodeAbiParameters([{ type: "address" }, { type: "bytes32" }], [checkout, orderId]));
}

/**
 * A human reference such as "INV-2026-0042" as 32 bytes of text, zero padded. Used as the
 * Checkout order id and as a line's `ref`, so explorers and this app can read it back.
 */
export function refOf(reference: string): Hex {
  const bytes = new TextEncoder().encode(reference);
  if (bytes.length === 0 || bytes.length > 32) throw new Error("A reference must be 1 to 32 bytes of text.");
  return stringToHex(reference, { size: 32 });
}

/** The text of a reference written by `refOf`, or null if it is not printable text. */
export function refText(ref: Hex): string | null {
  const bytes = hexToBytes(ref);
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end--;
  if (end === 0) return null;
  for (let i = 0; i < end; i++) if (bytes[i]! < 0x20 || bytes[i]! > 0x7e) return null;
  return new TextDecoder().decode(bytes.slice(0, end));
}

/** keccak256 of the lines' references in order: what the run signature commits to. */
export function refsHash(lines: readonly Pick<Line, "ref">[]): Hex {
  return lines.length === 0 ? keccak256("0x") : keccak256(concat(lines.map((line) => line.ref)));
}

// ------------------------------------------------------------- invoice numbers
//
// The starter-kit Checkout records each order ID once, for whoever pays it first, so an order ID
// must be unique across every payer. The app's bills used to take theirs from the invoice text
// ("INV-8DAD-101"), which carries only four hex characters of the account: two accounts sharing
// those four would share order IDs, and the second to settle would be refused. An ID is now a hash
// of the full account address, the run's number and the line's place in it. The short text a
// person reads is worked out from the same three things, so it needs no storage either.

/** The order ID (and line reference) of line `index` of run `batch` of `account`. */
export function invoiceId(account: Address, batch: number, index: number): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "string" }, { type: "address" }, { type: "uint256" }, { type: "uint256" }],
      // Lower case, so that the same address in any letter case gives the same ID.
      ["Signatory invoice", account.toLowerCase() as Address, BigInt(batch), BigInt(index)],
    ),
  );
}

/** The short reference a person reads for that line, e.g. "INV-8DAD-102". Only the ID is unique. */
export function invoiceLabel(account: Address, batch: number, index: number): string {
  return `INV-${account.slice(2, 6).toUpperCase()}-${batch}${String(index + 1).padStart(2, "0")}`;
}

/**
 * The words for a line's reference: its text, for a reference written as text (every reference
 * before invoice IDs, and the scripts' own); the invoice label, for an ID `invoiceId` gives for
 * one of the `batches` tried; otherwise the start of its 32 bytes.
 */
export function referenceText(ref: Hex, account: Address, index: number, batches: readonly number[]): string {
  const text = refText(ref);
  if (text !== null) return text;
  for (const batch of batches) if (invoiceId(account, batch, index) === ref) return invoiceLabel(account, batch, index);
  return `${ref.slice(0, 10)}…`;
}

/** A reference as text (written as 32 bytes of it), or an ID already derived. */
export type Reference = string | { id: Hex };

const refFrom = (reference: Reference): Hex => (typeof reference === "string" ? refOf(reference) : reference.id);

/** A direct payment to `to`. The nonce is derived from the reference, so one reference pays once. */
export function directLine(to: Address, value: bigint, reference: Reference, window: { validAfter: bigint; validBefore: bigint }): Line {
  const ref = refFrom(reference);
  return { to, value, ...window, nonce: keccak256(ref), pull: false, ref };
}

/** A payment of an order through the starter-kit Checkout. The order ID is the reference. */
export function checkoutLine(
  checkout: Address,
  value: bigint,
  reference: Reference,
  window: { validAfter: bigint; validBefore: bigint },
): Line {
  const ref = refFrom(reference);
  return { to: checkout, value, ...window, nonce: checkoutNonce(checkout, ref), pull: true, ref };
}

/** A fresh random EIP-3009 nonce. */
export function randomNonce(): Hex {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

// ---------------------------------------------------------------- Merkle tree
// Same construction as SignatoryAccount._merkleRoot: leaves in line order, sorted-pair hashing,
// an odd node moves up unchanged. Proofs verify with OpenZeppelin's MerkleProof.

export function leafOf(digest: Hex): Hex {
  return keccak256(digest);
}

function hashPair(a: Hex, b: Hex): Hex {
  return BigInt(a) < BigInt(b) ? keccak256(concat([a, b])) : keccak256(concat([b, a]));
}

function build(digests: readonly Hex[], index: number): { root: Hex; proof: Hex[] } {
  if (digests.length === 0) throw new Error("A run needs at least one line.");
  let nodes = digests.map(leafOf);
  const proof: Hex[] = [];
  let position = index;
  while (nodes.length > 1) {
    const sibling = position ^ 1;
    if (sibling < nodes.length) proof.push(nodes[sibling]!);
    const next: Hex[] = [];
    for (let i = 0; i + 1 < nodes.length; i += 2) next.push(hashPair(nodes[i]!, nodes[i + 1]!));
    if (nodes.length % 2 === 1) next.push(nodes[nodes.length - 1]!);
    nodes = next;
    position = Math.floor(position / 2);
  }
  return { root: nodes[0]!, proof };
}

export function merkleRoot(digests: readonly Hex[]): Hex {
  return build(digests, 0).root;
}

export function merkleProof(digests: readonly Hex[], index: number): Hex[] {
  if (index < 0 || index >= digests.length) throw new Error("Line index out of range.");
  return build(digests, index).proof;
}

// --------------------------------------------- signature blobs (isValidSignature)

/** `0x01 ‖ ML-DSA-65 signature`: the key approves one digest directly. */
export function inlineSignature(pqSignature: Hex): Hex {
  return concat(["0x01", pqSignature]);
}

/** `0x02 ‖ abi.encode(root, proof, releaserSignature)`: a line of an approved run. */
export function runLineSignature(root: Hex, proof: readonly Hex[], releaserSignature: Hex = "0x"): Hex {
  return concat([
    "0x02",
    encodeAbiParameters([{ type: "bytes32" }, { type: "bytes32[]" }, { type: "bytes" }], [root, [...proof], releaserSignature]),
  ]);
}

/** A payment run before it is signed: everything the key commits to. */
export interface RunPlan {
  token: Address;
  lines: Line[];
  digests: Hex[];
  root: Hex;
  /** keccak256 of the lines' references in order. */
  refs: Hex;
  total: bigint;
  /** No line settles after this time. */
  notAfter: bigint;
  /** Zero address: anyone may settle approved lines. Otherwise each line needs this key's release. */
  releaser: Address;
  /** Free 32-byte reference for the run, e.g. `refOf("November suppliers")`. */
  memo: Hex;
}

export function planRun(
  domain: TokenDomain,
  account: Address,
  lines: Line[],
  options: { notAfter: bigint; releaser?: Address; memo?: Hex },
): RunPlan {
  const digests = lines.map((line) => lineDigest(domain, account, line));
  return {
    token: domain.verifyingContract,
    lines,
    digests,
    root: merkleRoot(digests),
    refs: refsHash(lines),
    total: lines.reduce((sum, line) => sum + line.value, 0n),
    notAfter: options.notAfter,
    releaser: options.releaser ?? "0x0000000000000000000000000000000000000000",
    memo: options.memo ?? `0x${"00".repeat(32)}`,
  };
}
