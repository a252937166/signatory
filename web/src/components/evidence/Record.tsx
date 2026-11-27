"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import type { Hex } from "viem";
import { refText } from "@signatory/core";
import { RecordChart } from "@/components/atlas/Figures";
import { StateGlyph } from "@/components/atlas/Glyphs";
import { AddressLink, TxLink } from "@/components/atlas/TxLink";
import { Network, Token, withToken } from "@/components/platform/Marks";
import { client, deployment, onFork } from "@/lib/chain";
import { integer, money, utc } from "@/lib/format";
import { drillSetupRecord, evidence, recordedDrill } from "@/lib/record";
import styles from "./Record.module.css";

type Check = "match" | "differs" | "unreachable";

interface Expected {
  hash: Hex;
  status: "success" | "reverted";
  gasUsed: bigint;
}

/** Fetches every recorded transaction's receipt from Aevum, in this browser, and compares. */
function useChainCheck(expected: Expected[]) {
  const [results, setResults] = useState<Record<string, Check>>({});
  const [phase, setPhase] = useState<"idle" | "checking" | "done">("idle");
  const run = useCallback(async () => {
    setPhase("checking");
    const entries = await Promise.all(
      expected.map(async (item): Promise<[string, Check]> => {
        try {
          const receipt = await client.getTransactionReceipt({ hash: item.hash });
          return [item.hash, receipt.status === item.status && receipt.gasUsed === item.gasUsed ? "match" : "differs"];
        } catch {
          return [item.hash, "unreachable"];
        }
      }),
    );
    setResults(Object.fromEntries(entries));
    setPhase("done");
  }, [expected]);
  useEffect(() => {
    void run();
  }, [run]);
  return { results, phase, run };
}

/** The record stores plain text: 32-byte references become invoice numbers, apostrophes are set as apostrophes. */
const readable = (value: string) =>
  value.replace(/0x[0-9a-fA-F]{64}/g, (hex) => refText(hex as Hex) ?? `${hex.slice(0, 10)}…`).replace(/'/g, "\u2019");

/** The record marks code with backticks; those spans are set as code. */
function Marked({ text }: { text: string }) {
  return (
    <>
      {readable(text)
        .split("`")
        .map((part, n) => (n % 2 === 1 ? <code key={n}>{part}</code> : part))}
    </>
  );
}

const DRILL_TITLES = {
  reset: "Both treasuries start equal",
  drain: "The wallet’s key signs away its balance",
  forge: "The same key signs the same transfer for the account",
  pay: "The account settles a bill it had approved",
} as const;

const DRILL_NOTES = {
  reset:
    "The attacker hands back the loot of the previous run, with an ordinary signed transfer, so that the wallet and the account hold the same amount.",
  drain:
    "The attacker’s script holds the wallet’s private key. It signs an EIP-3009 transfer of the whole balance to itself and tUSD8 accepts it: the signature is valid.",
  forge:
    "The script signs the same transfer out of the account with the same key. tUSD8 asks the account, the account has no use for an elliptic-curve signature, and the transaction reverts.",
  pay: "The account settles one bill of a run that was approved earlier with one ML-DSA-65 signature. No key is involved in this step.",
} as const;

/** A receipt's verdict. `order` is its place in the record: the verdicts land one after another, in that order. */
function ChainMark({ check, order }: { check: Check | undefined; order: number }) {
  if (onFork) return null;
  if (!check) return <span className={styles.mark}>checking Aevum</span>;
  const turn = { "--i": order } as CSSProperties;
  if (check === "match")
    return (
      <span className={styles.mark} data-check="match" style={turn}>
        matches Aevum
      </span>
    );
  return (
    <span className={styles.mark} data-check={check} style={turn}>
      {check === "differs" ? "differs from Aevum" : "Aevum did not answer"}
    </span>
  );
}

/** The record as a document: the payment run, the drill, the contracts, and how to check them. */
export function Record() {
  const steps = evidence.steps.filter((step) => step.tx);
  const drillSteps = recordedDrill.events.filter((event) => event.type === "step");
  const expected = useMemo<Expected[]>(
    () => [
      ...steps.map((step) => ({ hash: step.tx!.hash, status: step.tx!.status, gasUsed: BigInt(step.tx!.gasUsed) })),
      ...drillSteps.flatMap((event) =>
        event.type === "step" && event.receipt
          ? [{ hash: event.receipt.hash, status: event.receipt.status, gasUsed: event.receipt.gasUsed }]
          : [],
      ),
    ],
    // The record is a constant of the build.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const { results, phase, run } = useChainCheck(expected);
  const matched = expected.filter((item) => results[item.hash] === "match").length;
  const approval = drillSetupRecord.approvals.at(-1);

  return (
    <article className={styles.article}>
      <header>
        <h1 className="name title">What was paid, and what Aevum refused.</h1>
        <p className="lede">
          One account paid four supplier bills in <Token /> on <Network /> testnet, and five transactions that had to fail were sent and
          failed. This page is that record: {expected.length} transactions, each linked to the organizers&rsquo; explorer and re-read from
          the chain by your browser.
        </p>
        {!onFork && (
          <p className={styles.summary} role="status">
            <span>
              <StateGlyph kind={phase !== "done" ? "working" : matched === expected.length ? "done" : "refused"} />
              {phase !== "done"
                ? `Reading ${expected.length} receipts from Aevum.`
                : matched === expected.length
                  ? `All ${expected.length} recorded transactions match Aevum: same outcome, same gas. Checked by this browser, not by our server.`
                  : `${matched} of ${expected.length} recorded transactions match Aevum. The rest are marked below.`}
            </span>
            <button type="button" className="btn small" onClick={() => void run()} disabled={phase === "checking"}>
              Check again
            </button>
          </p>
        )}
      </header>

      <section id="run" aria-labelledby="run-title">
        <h2 id="run-title" className="name heading">
          The payment run
        </h2>
        <p className="prose">
          Recorded {utc(Date.parse(evidence.generatedAt) / 1000)}. The account is <AddressLink address={evidence.account.address} />, its
          brake <AddressLink address={evidence.account.brake} />. Every ML-DSA-65 signature was made by QDay&rsquo;s Go SDK (
          <span className="figure">{evidence.signer.sdk?.replace("github.com/", "")}</span>, liboqs {evidence.signer.liboqs}). The merchant
          received {withToken(evidence.totals.merchantReceived)} in {evidence.totals.paymentsSettled} payments; three signature checks ran
          on-chain.
        </p>
        <figure className={styles.chart}>
          <RecordChart steps={steps} width={820} />
          <figcaption>
            Height and size are gas, on a logarithmic scale. Amber rings contain a signature check; red rings were sent to fail and failed.
          </figcaption>
        </figure>
        <ol className={styles.steps}>
          {steps.map((step, n) => {
            const refused = step.expected === "reverted";
            return (
              <li key={step.id} id={`step-${n + 1}`}>
                <span className={`figure ${styles.ordinal}`}>{String(n + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="name">{readable(step.title)}</h3>
                  <p className="prose">
                    <Marked text={step.what} />
                  </p>
                  <p className={styles.outcome} data-refused={refused}>
                    <StateGlyph kind={refused ? "refused" : "done"} />
                    <span>{refused ? `Refused: ${readable(step.reason ?? "reverted")}` : "Mined"}</span>
                    <span className="figure">{integer(BigInt(step.tx!.gasUsed))} gas</span>
                    <span className="figure">block {integer(BigInt(step.tx!.blockNumber))}</span>
                    <TxLink hash={step.tx!.hash} />
                    <ChainMark check={results[step.tx!.hash]} order={n} />
                  </p>
                  {step.checks && (
                    <dl className={styles.checks}>
                      {Object.entries(step.checks).map(([key, value]) => (
                        <div key={key}>
                          <dt>{key}</dt>
                          <dd className={/^0x|^\d/.test(value) ? "figure" : undefined}>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section id="drill" aria-labelledby="drill-title">
        <h2 id="drill-title" className="name heading">
          The Q-Day drill
        </h2>
        <p className="prose">
          Recorded {utc(Date.parse(recordedDrill.recordedAt) / 1000)}. An ordinary wallet (<AddressLink address={drillSetupRecord.wallet} />
          ) and a Signatory account (<AddressLink address={drillSetupRecord.account} />) start with the same balance. The attacker (
          <AddressLink address={drillSetupRecord.attacker} />) is handed the wallet&rsquo;s private key. No quantum computer is involved.
        </p>
        <ol className={styles.steps}>
          {drillSteps.map((event, n) => {
            if (event.type !== "step") return null;
            const refused = event.outcome === "reverted";
            return (
              <li key={event.step}>
                <span className={`figure ${styles.ordinal}`}>{String(n + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="name">{DRILL_TITLES[event.step]}</h3>
                  <p className="prose">{DRILL_NOTES[event.step]}</p>
                  <p className={styles.outcome} data-refused={refused}>
                    <StateGlyph kind={refused ? "refused" : event.outcome === "skipped" ? "none" : "done"} />
                    <span>{refused ? `Refused: ${event.note}` : event.outcome === "skipped" ? `Skipped: ${event.note}` : "Mined"}</span>
                    {event.receipt && (
                      <>
                        <span className="figure">{integer(event.receipt.gasUsed)} gas</span>
                        <span className="figure">block {integer(event.receipt.blockNumber)}</span>
                        <TxLink hash={event.receipt.hash} />
                        <ChainMark check={results[event.receipt.hash]} order={steps.length + n} />
                      </>
                    )}
                  </p>
                  <dl className={styles.checks}>
                    <div>
                      <dt>Wallet after</dt>
                      <dd className="figure">
                        {money(event.balances.wallet)} <Token quiet />
                      </dd>
                    </div>
                    <div>
                      <dt>Account after</dt>
                      <dd className="figure">
                        {money(event.balances.account)} <Token quiet />
                      </dd>
                    </div>
                    {event.reference && (
                      <div>
                        <dt>Order paid</dt>
                        <dd className="figure">{refText(event.reference)}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </li>
            );
          })}
        </ol>
        {approval && (
          <p className="prose">
            The bill in the last step belongs to a run of {approval.bills} Checkout bills that one ML-DSA-65 signature approved in{" "}
            <TxLink hash={approval.tx} />, using {integer(BigInt(approval.gasUsed))} gas for all of them.
          </p>
        )}
      </section>

      <section id="contracts" aria-labelledby="contracts-title">
        <h2 id="contracts-title" className="name heading">
          Contracts
        </h2>
        <div className="scroll-x">
          <table className={`table ${styles.contracts}`}>
            <thead>
              <tr>
                <th scope="col">Contract</th>
                <th scope="col">Address on Aevum</th>
                <th scope="col">Deployed in</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">ML-DSA-65 verifier, eth-act/ml-dsa-fv v3, unmodified</th>
                <td>
                  <AddressLink address={deployment.verifier} form="full" />
                </td>
                <td>{deployment.transactions.verifier && <TxLink hash={deployment.transactions.verifier} />}</td>
              </tr>
              <tr>
                <th scope="row">SignatoryFactory</th>
                <td>
                  <AddressLink address={deployment.factory} form="full" />
                </td>
                <td>{deployment.transactions.factory && <TxLink hash={deployment.transactions.factory} />}</td>
              </tr>
              <tr>
                <th scope="row">SignatoryAccount implementation</th>
                <td>
                  <AddressLink address={deployment.implementation} form="full" />
                </td>
                <td className="muted">created by the factory</td>
              </tr>
              <tr>
                <th scope="row">Checkout, from the organizers&rsquo; starter kit, unmodified</th>
                <td>
                  <AddressLink address={deployment.checkout} form="full" />
                </td>
                <td>{deployment.transactions.checkout && <TxLink hash={deployment.transactions.checkout} />}</td>
              </tr>
              <tr>
                <th scope="row">
                  <Token quiet />, the organizers&rsquo; token
                </th>
                <td>
                  <AddressLink address={deployment.token} form="full" />
                </td>
                <td className="muted">not ours</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="prose">
          All three of ours went through the standard CREATE2 deployer with salt 0, so each address follows from the bytecode and
          constructor arguments alone.
        </p>
      </section>

      <section id="yourself" aria-labelledby="yourself-title">
        <h2 id="yourself-title" className="name heading">
          Check it yourself
        </h2>
        <p className="prose">Three commands against the public RPC, with Foundry&rsquo;s cast. None of them needs this site.</p>
        <pre className={styles.code}>
          <code>{`RPC=https://rpc-test.qday.info

# The verifier is the upstream artifact: 23,422 bytes, SHA-256 20b7b62d…ee291a
cast code ${deployment.verifier} --rpc-url $RPC | xxd -r -p | shasum -a 256

# The account has no ECDSA owner; its key is 1,952 bytes of ML-DSA-65 public key
cast call ${evidence.account.address} "publicKey()(bytes)" --rpc-url $RPC | wc -c

# A payment sent to the token itself, carrying a 3,309-byte signature
cast tx ${evidence.steps.find((step) => step.id === "inline")?.tx?.hash ?? ""} input --rpc-url $RPC | wc -c`}</code>
        </pre>
        <p className="prose">
          The repository&rsquo;s <span className="figure">make test-fork</span> repeats these flows against the real tUSD8 code on a fork,
          and <span className="figure">make compat</span> checks that QDay&rsquo;s SDK, the browser signer and the on-chain verifier agree.
        </p>
      </section>

      <section id="limits" aria-labelledby="limits-title">
        <h2 id="limits-title" className="name heading">
          What this record does not show
        </h2>
        <ul className={`prose ${styles.limits}`}>
          <li>
            <strong>Only the account&rsquo;s spending authority is post-quantum.</strong> Aevum&rsquo;s operators, its bridge and
            tUSD8&rsquo;s administrators still sign with elliptic curves. Someone who forged tUSD8&rsquo;s owner key could replace the
            token&rsquo;s logic, and no account built on the token can prevent that.
          </li>
          <li>
            <strong>The verifier is borrowed.</strong> It is third-party bytecode whose formal proof targets a newer EVM than Aevum runs.
            Our own evidence is its 57 upstream test vectors under Aevum&rsquo;s rules and the transactions above.
          </li>
          <li>
            <strong>The drill hands over a private key.</strong> It does not break one, and it says nothing about when a quantum computer
            could.
          </li>
          <li>
            <strong>Signing happens in ordinary software.</strong> The browser signer is a JavaScript implementation and the command-line
            signer uses liboqs. Neither is a hardware-backed key store.
          </li>
          <li>
            <strong>It is test money.</strong> Every balance came from the QDay faucet and moves between wallets this project controls. None
            of it is revenue, volume or usage, and nothing here has been audited.
          </li>
        </ul>
      </section>
    </article>
  );
}
