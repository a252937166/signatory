import type { Address, Hex } from "viem";
import type { DrillEvent } from "@signatory/core";
import evidenceFile from "../../../evidence/aevum-testnet.json" with { type: "json" };
import drillFile from "../../../evidence/drill-recorded.json" with { type: "json" };
import drillSetup from "../../../deployments/drill.json" with { type: "json" };

/** The recorded evidence run: every step is a mined transaction on Aevum testnet. */
export interface EvidenceStep {
  id: string;
  title: string;
  what: string;
  expected: "success" | "reverted";
  reason?: string;
  note?: string;
  tx?: { hash: Hex; status: "success" | "reverted"; gasUsed: string; blockNumber: string; url: string };
  checks?: Record<string, string>;
}

export interface Evidence {
  network: { name: string; chainId: number; rehearsal: boolean };
  generatedAt: string;
  run: string;
  signer: { kind: string; sdk?: string; liboqs?: string; algorithm?: string };
  contracts: Record<"verifier" | "factory" | "checkout" | "token" | "merchant", Address>;
  account: { address: Address; keyHash: Hex; brake: Address; salt: Hex; publicKeyBytes: number };
  totals: {
    merchantReceived: string;
    postQuantumChecks: number;
    paymentsSettled: number;
    rejectedOnChain: number;
    relayerGasSpent: string;
  };
  steps: EvidenceStep[];
}

export const evidence = evidenceFile as unknown as Evidence;

const BIGINTS = new Set(["wallet", "account", "attacker", "gasUsed", "blockNumber", "amount", "block"]);

function revive(value: unknown, key = ""): unknown {
  if (Array.isArray(value)) return value.map((item) => revive(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, revive(v, k)]));
  }
  if (BIGINTS.has(key) && typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  return value;
}

/** The recorded Q-Day drill, with amounts restored to bigints. */
export const recordedDrill = {
  recordedAt: (drillFile as { recordedAt: string }).recordedAt,
  events: revive((drillFile as { events: unknown[] }).events) as DrillEvent[],
};

export const drillSetupRecord = drillSetup as {
  account: Address;
  wallet: Address;
  attacker: Address;
  brake: Address;
  approvals: { tag: string; root: Hex; bills: number; tx: Hex; gasUsed: string }[];
};
