import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeAbiParameters, keccak256, type Hex } from "viem";
import {
  checkoutLine,
  checkoutNonce,
  cloneCode,
  directLine,
  invoiceId,
  invoiceLabel,
  leafOf,
  lineDigest,
  lineFromJson,
  lineToJson,
  merkleProof,
  merkleRoot,
  planRun,
  referenceText,
  refOf,
  refsHash,
  refText,
  type TokenDomain,
} from "../src/index";

const digests = (n: number): Hex[] => Array.from({ length: n }, (_, i) => keccak256(`0x${(i + 1).toString(16).padStart(4, "0")}`));

// OpenZeppelin MerkleProof.processProof: fold the proof with sorted-pair hashing.
function fold(leaf: Hex, proof: Hex[]): Hex {
  return proof.reduce<Hex>((node, sibling) => {
    const [a, b] = BigInt(node) < BigInt(sibling) ? [node, sibling] : [sibling, node];
    return keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "bytes32" }], [a, b]));
  }, leaf);
}

test("every line of every run size proves against the root", () => {
  for (let n = 1; n <= 40; n++) {
    const d = digests(n);
    const root = merkleRoot(d);
    for (let i = 0; i < n; i++) assert.equal(fold(leafOf(d[i]!), merkleProof(d, i)), root, `n=${n} i=${i}`);
  }
});

test("a single-line run is its own root and needs no proof", () => {
  const d = digests(1);
  assert.equal(merkleRoot(d), leafOf(d[0]!));
  assert.deepEqual(merkleProof(d, 0), []);
});

test("a digest that is not in the run does not prove", () => {
  const d = digests(7);
  const outsider = keccak256("0xdead");
  for (let i = 0; i < 7; i++) assert.notEqual(fold(leafOf(outsider), merkleProof(d, i)), merkleRoot(d));
});

test("changing any line changes the root", () => {
  const d = digests(9);
  const root = merkleRoot(d);
  for (let i = 0; i < 9; i++) {
    const changed = [...d];
    changed[i] = keccak256(`0xbeef${i.toString(16).padStart(2, "0")}`);
    assert.notEqual(merkleRoot(changed), root);
  }
});

test("references round-trip as readable text and are bounded to 32 bytes", () => {
  assert.equal(refText(refOf("INV-20261123B-1002")), "INV-20261123B-1002");
  assert.equal(refOf("A").length, 66);
  assert.throws(() => refOf(""));
  assert.throws(() => refOf("x".repeat(33)));
  assert.equal(refText(keccak256("0x01")), null);
});

const domain: TokenDomain = {
  name: "tUSD8",
  version: "2",
  chainId: 44005,
  verifyingContract: "0x456569838f1d43009A91ebA4263147Afd7233483",
};
const account = "0x9e31C9Dc9c30825E20a3b5e552A3648703Db04c9" as const;
const checkout = "0xda42197CdffB52f4A870A20f3ABD917AaCD9a035" as const;
const window = { validAfter: 0n, validBefore: 1_800_000_000n };

test("a Checkout line uses the nonce the starter-kit Checkout derives from the order id", () => {
  const line = checkoutLine(checkout, 200_000n, "INV-1002", window);
  assert.equal(line.pull, true);
  assert.equal(line.ref, refOf("INV-1002"));
  assert.equal(line.nonce, checkoutNonce(checkout, refOf("INV-1002")));
  assert.equal(line.nonce, keccak256(encodeAbiParameters([{ type: "address" }, { type: "bytes32" }], [checkout, refOf("INV-1002")])));
});

test("the token digest depends on every field of the payment, and not on the reference", () => {
  const base = directLine("0x071b3f4f8c8A137448440891D3f3704BDB5e0eA6", 50_000n, "INV-1004", window);
  const digest = lineDigest(domain, account, base);
  assert.notEqual(lineDigest(domain, account, { ...base, to: "0x0EA0bC7277A18b4f08d44101E9f9cD314131B527" }), digest);
  assert.notEqual(lineDigest(domain, account, { ...base, value: 50_001n }), digest);
  assert.notEqual(lineDigest(domain, account, { ...base, validAfter: 1n }), digest);
  assert.notEqual(lineDigest(domain, account, { ...base, validBefore: 1_800_000_001n }), digest);
  assert.notEqual(lineDigest(domain, account, { ...base, pull: true }), digest);
  assert.notEqual(lineDigest({ ...domain, chainId: 440050 }, account, base), digest);
  assert.notEqual(lineDigest(domain, checkout, base), digest);
  assert.equal(lineDigest(domain, account, { ...base, ref: refOf("something else") }), digest);
});

test("a run plan commits to the lines, their total and their references", () => {
  const lines = [checkoutLine(checkout, 200_000n, "INV-1002", window), checkoutLine(checkout, 300_000n, "INV-1003", window)];
  const plan = planRun(domain, account, lines, { notAfter: 1_800_000_000n });
  assert.equal(plan.total, 500_000n);
  assert.equal(plan.root, merkleRoot(plan.digests));
  assert.equal(plan.refs, refsHash(lines));
  assert.notEqual(refsHash([lines[1]!, lines[0]!]), plan.refs);
});

test("lines survive the trip through JSON", () => {
  const line = checkoutLine(checkout, 123_456n, "INV-JSON", { validAfter: 5n, validBefore: 9_999_999_999n });
  assert.deepEqual(lineFromJson(JSON.parse(JSON.stringify(lineToJson(line)))), line);
});

test("an account is recognized by its EIP-1167 clone code", () => {
  const code = cloneCode("0x43F9AD914Ddb51CFB6e97c4a3D5bfEc2Ca655b4F");
  assert.equal(code.length, 2 + 45 * 2);
  assert.ok(code.includes("43f9ad914ddb51cfb6e97c4a3d5bfec2ca655b4f"));
});

test("two accounts that share their first four hex characters get the same label but never the same order ID", () => {
  const a = "0x8DaD0ec5667F774F20c13ac64e3D6885aC19D7e8" as const;
  const b = "0x8dad111111111111111111111111111111111111" as const;
  assert.equal(invoiceLabel(a, 1, 0), "INV-8DAD-101");
  assert.equal(invoiceLabel(b, 1, 0), "INV-8DAD-101");
  assert.notEqual(invoiceId(a, 1, 0), invoiceId(b, 1, 0));
  // The text references used before were the same for both, which is what collided in Checkout.
  assert.equal(refOf(invoiceLabel(a, 1, 0)), refOf(invoiceLabel(b, 1, 0)));
  const lineA = checkoutLine(checkout, 10_000n, { id: invoiceId(a, 1, 0) }, window);
  const lineB = checkoutLine(checkout, 10_000n, { id: invoiceId(b, 1, 0) }, window);
  assert.notEqual(lineA.ref, lineB.ref);
  assert.notEqual(lineA.nonce, lineB.nonce);
  // Letter case does not change an ID.
  assert.equal(invoiceId(a, 1, 0), invoiceId(a.toLowerCase() as typeof a, 1, 0));
});

test("an invoice ID depends on the run's number and the line's place in it", () => {
  const ids = new Set<string>();
  for (let batch = 1; batch <= 5; batch++) for (let index = 0; index < 12; index++) ids.add(invoiceId(account, batch, index));
  assert.equal(ids.size, 60);
  assert.equal(invoiceLabel(account, 2, 2), "INV-9E31-203");
});

test("a reference reads as its text, as its invoice label, or as the start of its bytes", () => {
  const id = invoiceId(account, 3, 1);
  assert.equal(referenceText(refOf("INV-20261123-1002"), account, 0, [1]), "INV-20261123-1002");
  assert.equal(referenceText(id, account, 1, [1, 3]), "INV-9E31-302");
  assert.equal(referenceText(id, account, 1, [1, 2]), `${id.slice(0, 10)}…`);
  assert.equal(referenceText(id, account, 0, [3]), `${id.slice(0, 10)}…`);
});
