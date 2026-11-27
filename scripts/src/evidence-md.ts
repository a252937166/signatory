/**
 * Renders docs/EVIDENCE.md from the recorded runs, so the document cannot drift from the record.
 *
 *   pnpm --filter @signatory/scripts evidence:md
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatUnits } from "viem";
import { explorer, refText, type Deployment, type DrillEvent } from "@signatory/core";
import { ROOT, readJson } from "./lib";

interface Step {
  id: string;
  title: string;
  what: string;
  expected: "success" | "reverted";
  reason?: string;
  note?: string;
  tx?: { hash: string; status: string; gasUsed: string; blockNumber: string };
  checks?: Record<string, string>;
}
interface Evidence {
  network: { name: string; chainId: number };
  generatedAt: string;
  run: string;
  signer: Record<string, unknown>;
  account: { address: string; keyHash: string; brake: string };
  totals: Record<string, string | number>;
  steps: Step[];
}

const n = (value: string | number | bigint) => Number(value).toLocaleString("en-US");
const tx = (hash: string) => `[\`${hash.slice(0, 10)}…${hash.slice(-6)}\`](${explorer.tx(hash)})`;
const addr = (address: string) => `[\`${address}\`](${explorer.address(address)})`;
const usd = (value: string | bigint) => `${formatUnits(BigInt(value), 6)} tUSD8`;
/** Shows a bytes32 argument as its text when it is one (an order id), shortened otherwise. */
const readable = (reason: string) => reason.replace(/0x[0-9a-fA-F]{64}/g, (hex) => refText(hex as `0x${string}`) ?? `${hex.slice(0, 10)}…`);

const deployment = readJson<Deployment>("deployments/aevum.json", {} as Deployment);
const drillInfo = readJson<{
  account?: string;
  wallet?: string;
  attacker?: string;
  approvals?: { tag: string; bills: number; tx: string; gasUsed: string }[];
}>("deployments/drill.json", {});
const evidence = readJson<Evidence | null>("evidence/aevum-testnet.json", null);
const drill = readJson<{ recordedAt: string; events: DrillEvent[] } | null>("evidence/drill-recorded.json", null);
if (!evidence) throw new Error("evidence/aevum-testnet.json is missing: run the evidence scenario first.");

const out: string[] = [];
out.push(`# Evidence on Aevum testnet`);
out.push("");
out.push(
  `This file is generated from \`evidence/aevum-testnet.json\`, \`evidence/drill-recorded.json\` and \`deployments/\` by \`make evidence\`. Every row is a transaction on ${evidence.network.name} (chain ${evidence.network.chainId}); the links open the organizers' explorer. All funds are test tokens from the QDay faucet, moved between wallets this project controls.`,
);
out.push("");
out.push(`## Contracts`);
out.push("");
out.push(`| Contract | Address | Deployed in |`);
out.push(`|---|---|---|`);
out.push(
  `| ML-DSA-65 verifier (eth-act/ml-dsa-fv v3, unmodified) | ${addr(deployment.verifier)} | ${deployment.transactions.verifier ? tx(deployment.transactions.verifier) : "—"} |`,
);
out.push(
  `| SignatoryFactory | ${addr(deployment.factory)} | ${deployment.transactions.factory ? tx(deployment.transactions.factory) : "—"} |`,
);
out.push(`| SignatoryAccount implementation | ${addr(deployment.implementation)} | created by the factory |`);
out.push(
  `| Checkout (aevum-starter-kit, unmodified) | ${addr(deployment.checkout)} | ${deployment.transactions.checkout ? tx(deployment.transactions.checkout) : "—"} |`,
);
out.push(`| tUSD8 (the organizers' token) | ${addr(deployment.token)} | — |`);
out.push("");
out.push(
  `All three were deployed through the standard CREATE2 deployer with salt 0, so the addresses follow from the bytecode and constructor arguments alone.`,
);
out.push("");

out.push(`## The payment scenario`);
out.push("");
out.push(
  `Run \`${evidence.run}\`, recorded ${evidence.generatedAt.slice(0, 16).replace("T", " ")} UTC. Account ${addr(evidence.account.address)}, brake ${addr(evidence.account.brake)}.`,
);
out.push("");
out.push(
  `Every ML-DSA-65 signature in this run was made by QDay's Go SDK: \`${String(evidence.signer.sdk)}\`, liboqs ${String(evidence.signer.liboqs)}.`,
);
out.push("");
out.push(`| | Step | Expected | Result | Gas | Transaction |`);
out.push(`|---|---|---|---|---|---|`);
evidence.steps.forEach((step, i) => {
  const result = step.tx ? (step.tx.status === "reverted" ? `reverted: \`${readable(step.reason ?? "")}\`` : "success") : "—";
  out.push(
    `| ${i + 1} | ${step.title} | ${step.expected} | ${result} | ${step.tx ? n(step.tx.gasUsed) : "—"} | ${step.tx ? tx(step.tx.hash) : "—"} |`,
  );
});
out.push("");
out.push(
  `Totals: the merchant received ${evidence.totals.merchantReceived} across ${evidence.totals.paymentsSettled} payments; ${evidence.totals.postQuantumChecks} ML-DSA-65 checks ran on-chain; ${evidence.totals.rejectedOnChain} transactions were sent to fail and failed; the relayer spent ${evidence.totals.relayerGasSpent} on gas.`,
);
out.push("");
out.push(`### What each step shows`);
out.push("");
evidence.steps.forEach((step, i) => {
  out.push(`**${i + 1}. ${step.title}.** ${step.what}`);
  if (step.note) out.push(`  Note: ${step.note}`);
  if (step.checks) {
    out.push("");
    for (const [key, value] of Object.entries(step.checks)) out.push(`- ${key}: \`${value}\``);
  }
  out.push("");
});

if (drill) {
  const start = drill.events.find((e) => e.type === "start");
  const done = drill.events.find((e) => e.type === "done");
  out.push(`## The Q-Day drill`);
  out.push("");
  out.push(
    `Recorded ${drill.recordedAt.slice(0, 16).replace("T", " ")} UTC. An ordinary wallet and a Signatory account start with the same balance. The attacker's script is handed the wallet's private key, which stands in for what a quantum computer would compute from the wallet's public key. No quantum computer is involved.`,
  );
  out.push("");
  if (start?.type === "start") {
    out.push(`- Wallet (one ECDSA key): ${addr(start.wallet)}`);
    out.push(`- Signatory account (one ML-DSA-65 key): ${addr(start.account)}`);
    out.push(`- Attacker: ${addr(start.attacker)}`);
    out.push("");
  }
  out.push(`| Step | Result | Gas | Transaction | Wallet after | Account after |`);
  out.push(`|---|---|---|---|---|---|`);
  const label: Record<string, string> = {
    reset: "Reset: the attacker returns earlier loot",
    drain: "The stolen key signs away the wallet's balance",
    forge: "The same key signs the same transfer for the account",
    pay: "The account settles a bill it had approved",
  };
  for (const event of drill.events) {
    if (event.type !== "step") continue;
    const result =
      event.outcome === "reverted"
        ? `reverted: \`${event.note ?? ""}\``
        : event.outcome === "skipped"
          ? `skipped (${event.note ?? ""})`
          : `success${event.reference ? `, order ${refText(event.reference) ?? ""}` : ""}`;
    out.push(
      `| ${label[event.step]} | ${result} | ${event.receipt ? n(event.receipt.gasUsed) : "—"} | ${event.receipt ? tx(event.receipt.hash) : "—"} | ${usd(event.balances.wallet)} | ${usd(event.balances.account)} |`,
    );
  }
  out.push("");
  if (start?.type === "start" && done?.type === "done") {
    out.push(
      `Before: wallet ${usd(start.balances.wallet)}, account ${usd(start.balances.account)}. After: wallet ${usd(done.balances.wallet)}, account ${usd(done.balances.account)}.`,
    );
    out.push("");
  }
  for (const approval of drillInfo.approvals ?? []) {
    out.push(
      `The bill settled in the last step belongs to a run of ${approval.bills} Checkout bills that one ML-DSA-65 signature approved in ${tx(approval.tx)} (${n(approval.gasUsed)} gas for all ${approval.bills}).`,
    );
    out.push("");
  }
}

out.push(`## Check it yourself`);
out.push("");
out.push("```bash");
out.push(`RPC=https://rpc-test.qday.info`);
out.push(`# The verifier's code is the upstream artifact: 23,422 bytes, SHA-256 20b7b62d…ee291a`);
out.push(`cast code ${deployment.verifier} --rpc-url $RPC | xxd -r -p | shasum -a 256`);
out.push(`# The evidence account has no ECDSA owner; its key is 1,952 bytes of ML-DSA-65 public key`);
out.push(`cast call ${evidence.account.address} "publicKey()(bytes)" --rpc-url $RPC | wc -c`);
const inline = evidence.steps.find((s) => s.id === "inline");
if (inline?.tx) {
  out.push(`# A payment sent to the token itself, carrying a 3,309-byte ML-DSA-65 signature`);
  out.push(`cast tx ${inline.tx.hash} input --rpc-url $RPC | wc -c`);
}
out.push("```");
out.push("");
out.push(
  `\`make test-fork\` repeats the same flows against the real tUSD8 code on a fork, and \`make compat\` checks that the Go SDK, the browser signer and the on-chain verifier agree.`,
);
out.push("");

writeFileSync(resolve(ROOT, "docs/EVIDENCE.md"), out.join("\n"));
console.log("wrote docs/EVIDENCE.md");
