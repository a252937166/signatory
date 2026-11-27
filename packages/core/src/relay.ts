import type { Address, Hex } from "viem";
import type { Line } from "./payments";

/** A `Line` as it travels in JSON: amounts and times as decimal strings. */
export interface LineJson {
  to: Address;
  value: string;
  validAfter: string;
  validBefore: string;
  nonce: Hex;
  pull: boolean;
  ref: Hex;
}

export const lineToJson = (line: Line): LineJson => ({
  to: line.to,
  value: line.value.toString(),
  validAfter: line.validAfter.toString(),
  validBefore: line.validBefore.toString(),
  nonce: line.nonce,
  pull: line.pull,
  ref: line.ref,
});

export const lineFromJson = (json: LineJson): Line => ({
  to: json.to,
  value: BigInt(json.value),
  validAfter: BigInt(json.validAfter),
  validBefore: BigInt(json.validBefore),
  nonce: json.nonce,
  pull: json.pull,
  ref: json.ref,
});

/**
 * What the app's relayer will submit and pay gas for. Nothing in these requests gives the
 * relayer any authority: every one carries a signature that the chain checks, and anyone with
 * gas could submit the same transaction themselves.
 */
export type RelayRequest =
  | { action: "createAccount"; publicKey: Hex; brake: Address; salt: Hex }
  | {
      action: "migrate";
      from: Address;
      to: Address;
      value: string;
      validAfter: string;
      validBefore: string;
      nonce: Hex;
      signature: Hex;
    }
  | {
      action: "approveRun";
      account: Address;
      lines: LineJson[];
      notAfter: string;
      releaser: Address;
      memo: Hex;
      signature: Hex;
    }
  | { action: "settle"; account: Address; root: Hex; line: LineJson; proof: Hex[]; releaserSignature?: Hex }
  | { action: "inline"; account: Address; line: LineJson; signature: Hex }
  | { action: "stopLine"; account: Address; digest: Hex; authorization: Hex }
  | { action: "stopRun"; account: Address; root: Hex; authorization: Hex }
  | { action: "freeze"; account: Address; authorization: Hex }
  | { action: "unfreeze"; account: Address; signature: Hex };

export type RelayAction = RelayRequest["action"];

export type RelayResponse = { hash: Hex } | { error: string };

/** What `/api/status` reports about the live demo. */
export interface DemoStatus {
  chainId: number;
  /** False when the server has no relayer key: the site still reads the chain and shows the record. */
  live: boolean;
  relayer: Address | null;
  /** Share of today's relayer gas budget still unspent, 0 to 1. */
  budgetLeft: number;
  faucet: { enabled: boolean; drip: string; source: Address | null };
  drill: {
    enabled: boolean;
    busy: boolean;
    wallet: Address | null;
    attacker: Address | null;
    account: Address | null;
  };
}
