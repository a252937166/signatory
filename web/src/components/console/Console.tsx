"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Address, Hex } from "viem";
import { fingerprint, invoiceLabel, isValidMnemonic, ML_DSA_65, type DemoStatus, type RunLineView, type RunView } from "@signatory/core";
import { Onward, StateGlyph } from "@/components/atlas/Glyphs";
import { LiveBlock } from "@/components/atlas/LiveBlock";
import { AddressLink, TxLink } from "@/components/atlas/TxLink";
import { Network, Token, Usd8Mark, withToken } from "@/components/platform/Marks";
import { WalletMark } from "@/components/wallet/WalletMark";
import { borrow } from "@/lib/api";
import { deployment } from "@/lib/chain";
import { picker } from "@/lib/connection";
import { amount, integer, money, relative, shortAddress, utc } from "@/lib/format";
import { retryStatus, useConnection, useFoundWallets, useHeld, useStatus, useWallet } from "@/lib/hooks";
import { useTween } from "@/lib/motion";
import { evidence, recordedDrill } from "@/lib/record";
import {
  balanceOf,
  forgeTransfer,
  freezeAccount,
  moveIn,
  openAccount,
  payNow,
  settleLine,
  signRun,
  stopLine,
  submitRun,
  trySettlement,
  unfreezeAccount,
  type Bill,
  type Change,
  type SignedRun,
  type Verdict,
} from "@/lib/operations";
import { sentStore } from "@/lib/sent";
import { walletStore, type AppWallet } from "@/lib/wallet";
import { beginGuide, Guide, GUIDE_STEPS, useGuide, type Exercise, type GuideStep, type GuideStepView } from "./Guide";
import { payeeOf, RunCard } from "./RunCard";
import { useAccount, type ActText, type Done, type TxView } from "./useAccount";
import styles from "./Console.module.css";

/** Demo bills. Every one of them pays this project's own test merchant. */
const DEMO_BILLS: Array<Omit<Bill, "reference">> = [
  {
    payee: "Kestrel Freight",
    amount: 10_000n,
    payableIn: 0,
    route: "checkout",
  },
  {
    payee: "Juniper Packaging",
    amount: 12_000n,
    payableIn: 0,
    route: "checkout",
  },
  {
    payee: "Orchard Print Works",
    amount: 8_000n,
    payableIn: 120,
    route: "direct",
  },
];

/** Which demo bills an amount covers, taken in order while it lasts: what a run from it would hold. */
function fitting(amount: bigint): boolean[] {
  let left = amount;
  return DEMO_BILLS.map((bill) => {
    if (bill.amount > left) return false;
    left -= bill.amount;
    return true;
  });
}

/**
 * What a connected wallet's balance pays for in the guided demo, worked out before anything is
 * opened or signed. Too little for any bill, and the site lends it the demo's amount instead.
 *
 *   loan  nothing to speak of: the loan pays for all three bills
 *   all   the wallet covers all three
 *   some  it covers the first bill, which the guide pays at once, but not all three
 *   late  it covers only a bill that falls due later, so the guide would have nothing to pay at once
 */
type Funding = { kind: "loan" | "all" | "some" | "late"; bills: number[]; moves: bigint };

function fundingFor(held: bigint): Funding {
  if (held < SMALLEST_BILL) return { kind: "loan", bills: DEMO_BILLS.map((_, n) => n), moves: 0n };
  const moves = held > BILLS_TOTAL ? BILLS_TOTAL : held;
  const covered = fitting(moves);
  const bills = covered.flatMap((on, n) => (on ? [n] : []));
  if (bills.length === DEMO_BILLS.length) return { kind: "all", bills, moves };
  return { kind: covered[0] ? "some" : "late", bills, moves };
}

const ORDINALS = ["first", "second", "third"];
/** "the first bill", "the first two bills", "the first and third bills". */
function billsNamed(bills: number[]): string {
  if (bills.length === 1) return `the ${ORDINALS[bills[0]!]} bill`;
  if (bills.length === 2 && bills[0] === 0 && bills[1] === 1) return "the first two bills";
  return `the ${bills.map((n) => ORDINALS[n]).join(" and ")} bills`;
}

/** Below this the account cannot cover any demo bill, so it may borrow again. */
const SMALLEST_BILL = DEMO_BILLS.reduce((least, bill) => (bill.amount < least ? bill.amount : least), DEMO_BILLS[0]!.amount);
/** What the three bills come to. A connected wallet is never asked to move more than this at a time. */
const BILLS_TOTAL = DEMO_BILLS.reduce((sum, bill) => sum + bill.amount, 0n);

const NAMES_KEY = "signatory.demo.payees.v1";

// What a first visit will do, with the gas each step used when it was recorded on Aevum.
const recordedGas = (id: string) => BigInt(evidence.steps.find((step) => step.id === id)?.tx?.gasUsed ?? 0);
const recordedSettle = recordedDrill.events.find((event) => event.type === "step" && event.step === "pay");
const ROUTE: Array<[string, bigint]> = [
  ["Open the account", recordedGas("create")],
  ["Approve three bills with one signature", recordedGas("approve-run")],
  ["Settle a bill through Checkout", recordedSettle?.type === "step" ? (recordedSettle.receipt?.gasUsed ?? 0n) : 0n],
  ["Stop a bill with the brake", recordedGas("stop")],
];

/** A balance that counts to its new value, to the thousandth, so a payment is seen leaving. */
function Tally({ value }: { value: bigint }) {
  const shown = useTween(Number(value), { duration: 700 });
  return <>{money(BigInt(Math.round(shown / 1000)) * 1000n)}</>;
}

function loadNames(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(NAMES_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * The mark of one option in a choice: a ring in the tone that bounds anything pressable, inked and
 * holding a point when it is the one taken. It is not a state glyph: a filled disc there means
 * that something has happened.
 */
function ChoiceMark({ chosen }: { chosen: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
      {chosen && <circle cx="8" cy="8" r="2.5" fill="currentColor" />}
    </svg>
  );
}

type Status = DemoStatus | null | undefined;

/** What a connected wallet is to an account, as the first-run choice says it. */
const OWN_TEXT = "It funds the account and holds its brake, and cannot spend from the account.";

const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Where a visitor goes when the live demo cannot run: the recorded run, which says it is one. */
const RECORDED_RUN = "/evidence#run";

/** The words a visitor sees for an invoice: its text, its invoice label, or the start of its 32 bytes. */
const invoiceOf = (line: Pick<RunLineView, "invoice">) => line.invoice;

/** One attempt to alter an approved payment, as it goes: the payment as approved first, then the change. */
interface Probe {
  phase: "control" | "signing" | "change" | "done";
  /** The payment exactly as approved, simulated through the same calls that settle it. */
  control?: Verdict;
  /** The same payment with one thing changed, or the wallet's answer when it was asked to forge it. */
  result?: Verdict;
}

const CHANGES: Record<Change, { button: string; as: string }> = {
  recipient: { button: "Send it to another address", as: "With another recipient" },
  amount: { button: "Raise the amount 100 times", as: "At 100 times the amount" },
  forgery: { button: "Forge it with today’s wallet", as: "Signed by today’s wallet" },
};

/**
 * What an attempt came to, in words that keep its three possible failures apart: a contract that
 * refused, a network that did not answer, and a wallet that was not willing to sign.
 */
function verdictText(verdict: Verdict, as: string): { tone: "accepted" | "refused" | "unknown"; text: string } {
  switch (verdict.kind) {
    case "accepted":
      return { tone: "accepted", text: `${as}: Aevum would accept it.` };
    case "rejected":
      return { tone: "refused", text: `${as}: Rejected by contract: “${verdict.reason}”.` };
    case "network":
      return { tone: "unknown", text: `Network unavailable: Aevum did not answer, so nothing was tested. Try again.` };
    case "declined":
      return { tone: "unknown", text: "Wallet request declined: nothing was signed, so nothing was tested." };
    case "unsigned":
      return { tone: "unknown", text: `Your wallet did not sign, so nothing was tested. ${verdict.message}` };
  }
}

/** An attempt's lines: the approved payment's answer, named `approved`, then the changed one's, named `as`. */
function ProbeAnswer({ probe, as, approved = "As approved" }: { probe: Probe | undefined; as: string; approved?: string }) {
  if (!probe) return null;
  const lines: { tone: string; text: string }[] = [];
  if (probe.control) {
    lines.push(
      probe.control.kind === "accepted"
        ? { tone: "accepted", text: `${approved}: Aevum would accept it.` }
        : probe.control.kind === "rejected"
          ? {
              tone: "unknown",
              text: `${approved}: Aevum would not settle it now (“${probe.control.reason}”), so changing it would prove nothing.`,
            }
          : verdictText(probe.control, approved),
    );
  }
  if (probe.result) {
    // A changed payment that would go through is a fault in the account, and is shown as one.
    lines.push(
      probe.result.kind === "accepted"
        ? { tone: "alarm", text: `${as}: Aevum would accept it. That is a fault in the account; nothing was sent.` }
        : verdictText(probe.result, as),
    );
  }
  const working =
    probe.phase === "control"
      ? "Asking Aevum about the payment as approved."
      : probe.phase === "signing"
        ? "Waiting for the wallet to sign."
        : probe.phase === "change"
          ? "Asking Aevum about the changed payment."
          : null;
  return (
    <span className={styles.answers} role="status">
      {lines.map((line) => (
        <span key={line.text} data-tone={line.tone}>
          <StateGlyph kind={line.tone === "refused" ? "refused" : line.tone === "accepted" ? "done" : "none"} />
          {line.text}
        </span>
      ))}
      {working && (
        <span data-tone="working">
          <StateGlyph kind="working" />
          {working}
        </span>
      )}
    </span>
  );
}

/** What a payment's transaction link says, wherever a paid bill is shown. */
const RECEIPT = "View payment receipt on Aevum";

const paidText = (line: RunLineView) => `${invoiceOf(line)} paid${line.pull ? " through Checkout" : ""}: ${amount(line.value)} tUSD8.`;

function ReceiptLink({ tx }: { tx: Hex }) {
  return <TxLink hash={tx} label={RECEIPT} voice="text" />;
}

/**
 * The bill the guide paid, as a receipt: invoice, payee, amount and outcome together, then the
 * way to Aevum's own record of the payment. The gas is a detail under it.
 */
function Receipt({ line, tx, payee, gasUsed }: { line: RunLineView; tx: Hex; payee: string; gasUsed?: bigint }) {
  return (
    <div className={styles.receipt} role="group" aria-label={`Payment receipt for invoice ${invoiceOf(line)}`}>
      <StateGlyph kind="done" />
      <div>
        <p className={styles.receiptHead}>
          <strong>Paid</strong>
          <span className="figure">{invoiceOf(line)}</span>
          <span>{payee}</span>
          <span>
            <span className="figure">{amount(line.value)}</span> <Token />
          </span>
        </p>
        <p>
          {line.pull ? "Through the Checkout from QDay’s starter kit" : "Straight to the payee"}, on the approval alone: nobody signed
          again.
        </p>
        <p className={styles.receiptFoot}>
          <ReceiptLink tx={tx} />
          {gasUsed !== undefined && <span>{integer(gasUsed)} gas, paid by this site&rsquo;s relayer</span>}
        </p>
      </div>
    </div>
  );
}

/** A line's state in words, where an exercise can no longer be done on it. */
function lineWords(line: RunLineView, now: number): ReactNode {
  switch (line.status) {
    case "paid":
      return "Paid.";
    case "canceled":
      return "Its authorization was canceled on tUSD8, so it can no longer be paid.";
    case "closed":
      return "tUSD8 will not pay it again; reading from Aevum whether it was paid or canceled.";
    case "stopped":
      return "Stopped: the account refuses it.";
    case "expired":
      return "Expired: it can no longer be paid.";
    case "scheduled":
      return <>Falls due {relative(Number(line.validAfter), now)}.</>;
    default:
      return undefined;
  }
}

/**
 * One sent transaction, from the moment the relayer answers with its hash. A pending transaction,
 * a confirmed one, a mined revert and an RPC that cannot say are four different things, and each
 * says so. Checking again only reads Aevum: the action is never sent a second time.
 */
function TxNotice({ tx, onCheck, onForget }: { tx: TxView; onCheck: (hash: Hex) => void; onForget: (hash: Hex) => void }) {
  const onAevum = <TxLink hash={tx.hash} label="View on Aevum" voice="text" />;
  const again = (
    <button type="button" className="btn small" disabled={tx.checking} data-busy={tx.checking} onClick={() => onCheck(tx.hash)}>
      Check again
    </button>
  );
  const dismiss = (
    <button type="button" className={styles.dismiss} onClick={() => onForget(tx.hash)}>
      Dismiss
    </button>
  );
  switch (tx.state) {
    case "pending":
      return (
        <p className={styles.notice} data-tone="pending" role="status">
          <StateGlyph kind="working" />
          <span>
            Pending: {withToken(tx.doing)}. Sent, and waiting for a block. {onAevum}
          </span>
        </p>
      );
    case "confirmed":
      return (
        <p className={styles.notice} data-tone="done" role="status">
          <StateGlyph kind="done" />
          <span>
            {withToken(tx.done)} <TxLink hash={tx.hash} label={tx.link} voice={tx.link ? "text" : "figure"} />
            {tx.gasUsed !== undefined && <span className="muted"> {integer(tx.gasUsed)} gas, paid by the relayer.</span>}
          </span>
          {dismiss}
        </p>
      );
    case "reverted":
      return (
        <p className={styles.notice} data-tone="error" role="status">
          <StateGlyph kind="refused" />
          <span>
            Mined, but reverted: {withToken(tx.doing.charAt(0).toLowerCase() + tx.doing.slice(1))} did not happen, and nothing is sent again
            for it. {onAevum}
          </span>
          {dismiss}
        </p>
      );
    case "slow":
      return (
        <p className={styles.notice} data-tone="pending" role="status">
          <StateGlyph kind={tx.checking ? "working" : "scheduled"} />
          <span>
            Still pending: {withToken(tx.doing)}. It was sent once; checking again only asks Aevum about it. {onAevum}
          </span>
          {again}
        </p>
      );
    case "unreachable":
      return (
        <p className={styles.notice} data-tone="unknown" role="status">
          <StateGlyph kind="none" />
          <span>
            Aevum&rsquo;s RPC is not answering, so where &ldquo;{withToken(tx.doing)}&rdquo; stands is unknown. It was sent once and is not
            sent again. {onAevum}
          </span>
          {again}
        </p>
      );
  }
}

/**
 * The way forward when the live demo cannot run: try again, or read the recorded run, which is
 * labelled as one where it opens.
 */
function WayForward({ retry, retrying }: { retry?: () => void; retrying?: boolean }) {
  return (
    <span className={styles.pairActions}>
      {retry && (
        <button type="button" className="btn small" disabled={retrying} data-busy={retrying} onClick={retry}>
          Retry connection
        </button>
      )}
      <Link href={RECORDED_RUN} className="btn small">
        View a recorded run
      </Link>
    </span>
  );
}

/** Where the app runs, what it pays in and who pays the gas: one ruled line under the header. Whose wallet is in use is the header's to say. */
function Environment({ status }: { status: Status }) {
  return (
    <dl className={styles.env} aria-label="Where this runs">
      <div>
        <dt>Network</dt>
        <dd>
          <Network>QDay Aevum</Network> testnet
        </dd>
      </div>
      <div>
        <dt>Pays in</dt>
        <dd>
          <Token />
        </dd>
      </div>
      <div>
        <dt>Block</dt>
        <dd className="figure">
          <LiveBlock fallback={deployment.fromBlock} />
        </dd>
      </div>
      <div>
        <dt>Gas</dt>
        <dd>{status === undefined ? "asking the relayer" : status?.live ? "paid by this site’s relayer" : "no relayer on this server"}</dd>
      </div>
    </dl>
  );
}

/** The app: a key in this browser, and the account that key controls on Aevum. */
export function Console() {
  const wallet = useWallet();
  const status = useStatus();
  // On a wide screen the environment line sits under the header. On a phone it follows the page,
  // so that the invitation and its button, or the guide and its receipt, are on the first screen.
  return (
    <div className={styles.first}>
      {wallet === undefined ? (
        <p className={styles.loading}>Looking for a key in this browser.</p>
      ) : wallet === null ? (
        <Start status={status} />
      ) : (
        <Desk key={wallet.keyHash} wallet={wallet} status={status} />
      )}
      <Environment status={status} />
    </div>
  );
}

/**
 * No key yet. The invitation leads: what the demo does, and the button that starts it. Under it
 * the visitor may change whose wallet funds the account, a demo wallet made here (the default) or
 * their own; their own is connected from the header's control or from its cell here, and both open
 * the same list. Recovering a test account from its words is kept out of the way.
 */
function Start({ status }: { status: Status }) {
  const live = useConnection();
  const found = useFoundWallets();
  // The visitor's wallet is something to choose only once it is connected.
  const linked = live.status === "connected" ? live.connection : null;
  const [source, setSource] = useState<"demo" | "own">("demo");
  const [mnemonic, setMnemonic] = useState("");
  const [asking, setAsking] = useState(false);
  const absent = status !== undefined && status?.live !== true;
  const loan = status ? money(BigInt(status.faucet.drip)) : "0.03";
  const retry = () => {
    setAsking(true);
    void retryStatus().finally(() => setAsking(false));
  };

  // A wallet that has just been connected is the one the visitor means to use; one that goes away leaves the demo wallet.
  const address = linked?.address;
  useEffect(() => setSource(address ? "own" : "demo"), [address]);
  const balance = useHeld(address);

  const own = source === "own" && linked !== null;
  const demoText = `Nothing to install. This site makes one in your browser and lends it ${loan} test tUSD8.`;
  // Until a wallet is connected the cell says which ones it means: those found in this browser, else the ones a visitor is likely to have.
  const which =
    found.length === 1
      ? `${found[0]!.name} is in this browser.`
      : found.length > 1
        ? `${found.length} wallets are in this browser.`
        : "MetaMask, OKX, Rabby, Coinbase, Trust or another.";
  // What its balance pays for, said before anything is opened or signed.
  const funding = balance === null ? null : fundingFor(balance);
  const missing = funding ? DEMO_BILLS.map((_, n) => n).filter((n) => !funding.bills.includes(n)) : [];
  const covers = funding ? funding.bills.reduce((sum, n) => sum + DEMO_BILLS[n]!.amount, 0n) : 0n;
  const fundingText =
    funding === null
      ? "Reading what it holds."
      : funding.kind === "loan"
        ? `It holds no test tUSD8 to speak of, so this site lends it ${loan}: enough for all three bills.`
        : funding.kind === "all"
          ? `It holds ${amount(balance!)} test tUSD8; ${amount(funding.moves)} of it moves into the account, enough for all three bills.`
          : funding.kind === "some"
            ? `It holds ${amount(balance!)} test tUSD8: enough for ${billsNamed(funding.bills)} (${amount(covers)}). The guided demo pays the first; ${billsNamed(missing)} ${missing.length === 1 ? "is" : "are"} left out.`
            : `It holds ${amount(balance!)} test tUSD8: enough only for ${billsNamed(funding.bills)} (${amount(covers)}), which falls due two minutes after approval, so the guided demo would have nothing to pay at once.`;
  const ownText = !linked ? `${which} ${OWN_TEXT}` : `${fundingText} It keeps the account\u2019s brake, and cannot spend from the account.`;
  // The guided demo needs a bill it can pay at once: with only a later one, it is the demo wallet's.
  const ownCannotGuide = own && funding?.kind === "late";
  const begin = (guided: boolean, words?: string) => {
    const wallet = own && linked ? walletStore.adopt(linked, words) : words ? walletStore.use(words) : walletStore.create();
    if (guided) beginGuide(wallet.keyHash);
  };

  return (
    <section className={styles.start} aria-labelledby="start-title">
      <div>
        <h1 id="start-title" className="name title">
          Approve three supplier bills with one <span className={styles.together}>post-quantum</span> signature.
        </h1>
        <p className="prose">
          The demo opens a test account on <Network /> and funds it with test <Token />. Aevum verifies one ML-DSA-65 signature for all
          three bills, then pays the first through the Checkout from QDay&rsquo;s starter kit.{" "}
          <strong>About a minute, then every control is yours.</strong>
        </p>

        <div className={styles.startActions}>
          <button type="button" className="btn primary" disabled={absent || ownCannotGuide} onClick={() => begin(true)}>
            Start the guided demo
          </button>
          <button type="button" className="btn" onClick={() => begin(false)}>
            Step through it myself
          </button>
        </div>
        {own && funding && linked && (funding.kind === "some" || funding.kind === "late") && (
          <p className={styles.funding} role="status">
            <span>
              {withToken(
                funding.kind === "late"
                  ? `${linked.name} holds ${amount(balance!)} test tUSD8, enough only for a bill that falls due two minutes after approval, so the guided demo needs the demo wallet. You can still step through it yourself with ${linked.name}.`
                  : `${linked.name} holds ${amount(balance!)} test tUSD8, enough for ${billsNamed(funding.bills)}. For all three, use the demo wallet; it needs nothing installed.`,
              )}
            </span>
            <button type="button" className="btn small" onClick={() => setSource("demo")}>
              Use the demo wallet
            </button>
          </p>
        )}
        {absent && (
          <p className={styles.unavailable} role="status">
            <span>
              {status === null
                ? "This site’s server is not answering, so the demo cannot submit anything right now."
                : "This server has no relayer right now, so the demo cannot submit anything. You can still make a key and read its account."}
            </span>
            <WayForward retry={status === null ? retry : undefined} retrying={asking} />
          </p>
        )}

        <p className={styles.sourceLabel} id="source-label">
          Funded by
        </p>
        <div className={styles.source} role={linked ? "radiogroup" : "group"} aria-labelledby="source-label">
          <label data-chosen={!own}>
            <input type="radio" name="source" className="sr-only" checked={!own} onChange={() => setSource("demo")} />
            <ChoiceMark chosen={!own} />
            <span>
              <span className="name">A demo wallet</span>
              <span className={styles.sourceText}>{withToken(demoText)}</span>
            </span>
          </label>
          {linked ? (
            <label data-chosen={own}>
              <input type="radio" name="source" className="sr-only" checked={own} onChange={() => setSource("own")} />
              <ChoiceMark chosen={own} />
              <span>
                <span className="name">Your own wallet</span>
                <span className={styles.sourceWallet}>
                  <WalletMark icon={live.icon} size={20} />
                  <span className="figure">{shortAddress(linked.address)}</span>
                  <span>{linked.name}</span>
                </span>
                <span className={styles.sourceText}>{withToken(ownText)}</span>
              </span>
            </label>
          ) : (
            <button type="button" onClick={picker.open}>
              <ChoiceMark chosen={false} />
              <span>
                <span className={styles.sourceAsk}>
                  <span className="name">Your own wallet</span>
                  <span className={styles.sourceGo}>
                    Connect wallet <Onward />
                  </span>
                </span>
                <span className={styles.sourceText}>{withToken(ownText)}</span>
              </span>
            </button>
          )}
        </div>
        {/* On a narrow screen the two names sit one over the other and only the chosen one is described. */}
        <p className={styles.sourceNote}>
          {withToken(own && linked ? `${linked.name}, ${shortAddress(linked.address)}. ${ownText}` : demoText)}
        </p>

        <p className={styles.fine}>
          Either way there is no sign-up and no gas to pay: this site&rsquo;s relayer submits what you sign and cannot change it. The
          account&rsquo;s own key is made in this browser and never leaves it. Test money only.
        </p>
        <details className={styles.recovery}>
          <summary>Advanced test-account recovery</summary>
          <form
            className={styles.import}
            onSubmit={(event) => {
              event.preventDefault();
              if (isValidMnemonic(mnemonic)) begin(false, mnemonic);
            }}
          >
            <label htmlFor="mnemonic">
              Open the account of a key you already have: its BIP-39 mnemonic, made by QDay&rsquo;s SDK, by this page or by any wallet. Test
              keys only; the words stay in this browser.
            </label>
            <textarea
              id="mnemonic"
              rows={3}
              spellCheck={false}
              autoComplete="off"
              value={mnemonic}
              onChange={(event) => setMnemonic(event.target.value)}
            />
            <button type="submit" className="btn" disabled={!isValidMnemonic(mnemonic)}>
              Use this mnemonic
            </button>
            {mnemonic.trim() !== "" && !isValidMnemonic(mnemonic) && (
              <p className={styles.fieldError}>That is not a valid BIP-39 mnemonic yet.</p>
            )}
          </form>
        </details>
      </div>
      <div className={styles.route}>
        <table className="table">
          <caption className="sr-only">What the demo does on Aevum, and the gas each step used when it was recorded</caption>
          <thead>
            <tr>
              <th scope="col">On Aevum</th>
              <th scope="col" className="num">
                Gas when recorded
              </th>
            </tr>
          </thead>
          <tbody>
            {ROUTE.map(([label, gas]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className="num">{integer(gas)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={styles.fine}>
          The figures come from <Link href="/evidence">the recorded run</Link>, where each one is a transaction you can open. Building on
          it? <Link href="/developers">The developer guide</Link> has the code.
        </p>
      </div>
    </section>
  );
}

/** A key is here: its account, the bills, the runs, and the guide if one is running. */
function Desk({ wallet, status }: { wallet: AppWallet; status: Status }) {
  const view = useAccount(wallet);
  const { address, state, walletBalance, runs, busy, notice, act } = view;
  const guide = useGuide(wallet.keyHash);

  // Boxes the visitor has ticked or cleared themselves, by run number and bill: `${batch}:${n}`.
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState<SignedRun | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  // Attempts to alter a payment, by line and change: `${digest}:${change}`.
  const [probes, setProbes] = useState<Record<string, Probe>>({});
  const [revealed, setRevealed] = useState(false);
  // Asked, in place, before the key is forgotten.
  const [forgetting, setForgetting] = useState(false);

  useEffect(() => setNames(loadNames()), []);

  // Runs that were already there when the account was first read. A run approved after that is
  // plotted as it arrives; the ones that were there are simply shown.
  const present = useRef<Set<string> | null>(null);
  if (runs !== null && present.current === null) present.current = new Set(runs.map((run) => run.root));

  const live = status?.live === true;
  // Today's wallet and the brake are the visitor's own wallet, which signs each request itself.
  const own = wallet.source === "own";
  // The visitor's wallet as it stands now, which need not be the one this account was opened with.
  const link = useConnection();
  const linked = link.status === "connected" ? link.connection : null;
  // Their wallet holds this account's brake but is locked, disconnected or on another address just now.
  const away = own && link.status !== "restoring" && (!linked || !sameAddress(linked.address, wallet.legacy.address));
  // A wallet connected while a demo account is open is not in use by it. That is said once, with the way to use it.
  const [offer, setOffer] = useState<string | null>(null);
  const [offerSure, setOfferSure] = useState(false);
  const linkWas = useRef(link.status);
  useEffect(() => {
    if (link.status === "connected" && linkWas.current === "idle" && !own && link.connection) setOffer(link.connection.address);
    if (link.status !== "connected") setOffer(null);
    linkWas.current = link.status;
  }, [link.status, link.connection, own]);
  const deployed = state?.deployed === true;
  const balance = state?.balance ?? 0n;
  const tag = address ? address.slice(2, 6).toUpperCase() : "";
  const batch = (state?.runCount ?? 0) + 1;
  // What approved lines will still take out of the balance.
  const committed = (runs ?? []).reduce(
    (sum, run) =>
      sum + run.lines.reduce((inner, line) => (line.status === "payable" || line.status === "scheduled" ? inner + line.value : inner), 0n),
    0n,
  );
  const free = balance > committed ? balance - committed : 0n;
  // Until the visitor chooses otherwise, a bill is included when the uncommitted balance covers it.
  const fits = useMemo(() => fitting(free), [free]);
  const included = DEMO_BILLS.map((_, n) => picked[`${batch}:${n}`] ?? fits[n] === true);
  // An included bill is numbered by its place in the run it will be signed into, which is what its
  // order ID is derived from; a bill left out has no number yet.
  const bills: Array<Bill & { included: boolean }> = useMemo(() => {
    let place = 0;
    return DEMO_BILLS.map((bill, n) => {
      const on = included[n] === true;
      return { ...bill, included: on, reference: on && address ? invoiceLabel(address, batch, place++) : "" };
    });
    // `included` is rebuilt on every render; what it says is in the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, batch, included.join()]);
  const selected = bills.filter((bill) => bill.included);
  const total = selected.reduce((sum, bill) => sum + bill.amount, 0n);

  // ---------------------------------------------------------------------- actions
  const needOpen = state !== null && !deployed;
  const waiting = walletBalance ?? 0n;
  // Today's wallet can cover at least one bill, so nothing needs borrowing.
  const funded = waiting >= SMALLEST_BILL;
  // A loan that has gone out through the bills can be borrowed again, so the flow can be repeated.
  const canBorrow = live && state !== null && balance < SMALLEST_BILL && !funded && committed === 0n;
  const canMove = deployed && funded;
  // A demo wallet holds only what it was lent, so all of it moves. A visitor's own wallet is never
  // asked for more than the bills come to.
  const moving = (held: bigint) => (own && held > BILLS_TOTAL ? BILLS_TOTAL : held);
  // Which panel to show is only known once the account has been read, and its runs if it has any.
  const known = state !== null && (!deployed || runs !== null);
  const ready = known && deployed && (balance > 0n || (runs?.length ?? 0) > 0);
  const loan = status ? money(BigInt(status.faucet.drip)) : "0.03";
  // Nothing owed and too little left for any bill: what was lent has been paid out.
  const spent = ready && balance < SMALLEST_BILL && committed === 0n;
  const billsNote = state?.frozen
    ? "The account is frozen. It approves nothing until the account key lifts the freeze."
    : spent
      ? funded
        ? own
          ? `Your wallet holds ${amount(waiting)} tUSD8. Another run moves ${amount(moving(waiting))} of it in.`
          : `Today\u2019s wallet holds ${amount(waiting)} tUSD8, ready to move in.`
        : balance === 0n
          ? `The account is empty: everything ${own ? "it held" : "it was lent"} has been paid out. Borrow again to approve another run.`
          : `The account holds ${amount(balance)} tUSD8, less than any bill here. Borrow again to approve another run.`
      : selected.length === 0
        ? free === 0n
          ? `All ${amount(balance)} tUSD8 in the account is committed to approved lines. Stop one to free its amount.`
          : free < SMALLEST_BILL
            ? `Only ${amount(free)} tUSD8 is free, less than any bill here. The rest is committed to approved lines.`
            : `Tick the bills to include. ${amount(free)} tUSD8 is free to approve.`
        : total > free
          ? `Only ${amount(free)} tUSD8 is free: the account holds ${amount(balance)}${committed > 0n ? `, ${amount(committed)} of it committed to approved lines` : ""}.`
          : selected.length === 1
            ? "One signature approves it."
            : "One signature will cover all of them.";

  const movedNote = own ? "Moved into the account, signed by your wallet." : "Moved into the account, signed by the old wallet's key.";
  const borrowedNote = own ? "Test tUSD8 arrived in your wallet." : "Test tUSD8 arrived in today's wallet.";

  // What each action says while its transaction is out, and once it is in.
  const texts = {
    open: { doing: "Opening the account", done: "The account is open on Aevum." },
    borrow: { doing: `Borrowing ${loan} test tUSD8`, done: borrowedNote },
    move: (value: bigint) => ({ doing: `Moving ${money(value)} tUSD8 into the account`, done: movedNote }),
    approve: {
      doing: "Approving the run: Aevum is checking its post-quantum signature",
      done: "Run approved. The signature was checked on-chain.",
    },
    settle: (line: RunLineView) => ({ doing: `Paying ${invoiceOf(line)}`, done: paidText(line), link: RECEIPT }),
  } satisfies Record<string, ActText | ((...args: never[]) => ActText)>;

  const setUp = async () => {
    if (!address) return;
    if (needOpen && !(await act("open", () => openAccount(wallet), texts.open))) return;
    if (canBorrow && !(await act("borrow", async () => (await borrow(wallet.legacy.address)).hash, texts.borrow))) return;
    const held = moving(await balanceOf(wallet.legacy.address));
    if (held > 0n) await act("move", () => moveIn(wallet, address, held), texts.move(held));
  };

  /** Signs the ticked bills as one run and shows what was signed. Nothing is sent. */
  const sign = async (): Promise<SignedRun> => {
    if (!address) throw new Error("The account's address is not known yet.");
    if (selected.length === 0) throw new Error("The account cannot cover any of these bills.");
    const signed = await signRun(wallet, address, selected, batch);
    const next = { ...loadNames() };
    signed.plan.lines.forEach((line, n) => (next[line.ref.toLowerCase()] = selected[n]!.payee));
    try {
      window.localStorage.setItem(NAMES_KEY, JSON.stringify(next));
    } catch {
      // Names are a convenience; the chain holds everything that matters.
    }
    setNames(next);
    setDraft(signed);
    return signed;
  };

  const submit = async () => {
    if (!address || !draft) return;
    if (await act("approve", () => submitRun(address, draft), texts.approve)) setDraft(null);
  };

  // ------------------------------------------------------------- the guided demo
  const lines = (runs ?? []).flatMap((run) => run.lines);
  const paid = lines.filter((line) => line.status === "paid").length;
  const hasRuns = (runs?.length ?? 0) > 0;
  // The run the guide approved, known by its approval transaction; until then, the newest.
  const guideRun = (runs ?? []).find((run) => guide.log.approve && run.approvalTx === guide.log.approve.hash) ?? runs?.[0];
  // How far the account has come, read from the chain. The guide never counts steps itself.
  const reached: Record<GuideStep, boolean> = {
    key: true,
    open: deployed,
    borrow: deployed && (funded || balance > 0n || hasRuns),
    move: deployed && (balance > 0n || hasRuns),
    approve: hasRuns,
    settle: paid > 0,
  };
  const ahead = known ? GUIDE_STEPS.find((step) => !reached[step]) : undefined;

  /** Works one step's control, exactly as pressing its button would. */
  const drive = async (step: GuideStep): Promise<Done | null> => {
    if (!address) return null;
    switch (step) {
      case "open":
        return act("open", () => openAccount(wallet), { ...texts.open, step });
      case "borrow":
        return act("borrow", async () => (await borrow(wallet.legacy.address)).hash, { ...texts.borrow, step });
      case "move":
        return act("move", () => moveIn(wallet, address, moving(waiting)), { ...texts.move(moving(waiting)), step });
      case "approve": {
        const done = await act("approve", async () => submitRun(address, await sign()), { ...texts.approve, step });
        if (done) setDraft(null);
        return done;
      }
      case "settle": {
        const run = guideRun;
        const line = run?.lines.find((candidate) => candidate.status === "payable");
        if (!run || !line) return null;
        return act(`settle:${line.digest}`, () => settleLine(address, run, line.index), { ...texts.settle(line), step });
      }
      default:
        return null;
    }
  };

  // The step in hand whose transaction is out, from this page load or an earlier one.
  const aheadTx = ahead ? view.txs.find((tx) => tx.step === ahead && view.outstanding.has(tx.id)) : undefined;
  // The guide's run has nothing to pay at once, only a bill that falls due later: the guide waits for it.
  const dueLater =
    ahead === "settle" && guideRun && !guideRun.lines.some((line) => line.status === "payable")
      ? guideRun.lines.find((line) => line.status === "scheduled")
      : undefined;

  // The autopilot. It looks after every render, takes at most one step at a time, and sends a
  // step once: if the chain does not show a mined step yet, it waits for the next reading. A step
  // whose transaction is out is never sent again; Aevum is only asked about it.
  const driving = useRef(false);
  const sent = useRef(new Set<GuideStep>());
  const nudge = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (guide.mode !== "auto" || !known || !live || busy !== null || driving.current) return;
    if (!ahead) {
      // The strip has said what each step did; the last step's notice would only repeat it.
      view.dismiss();
      guide.finish();
      return;
    }
    if (aheadTx) {
      if (!aheadTx.checking && (aheadTx.state === "slow" || aheadTx.state === "unreachable")) {
        nudge.current ??= window.setTimeout(() => {
          nudge.current = undefined;
          view.check(aheadTx.hash);
        }, 10_000);
      }
      return;
    }
    if (dueLater) {
      nudge.current ??= window.setTimeout(
        () => {
          nudge.current = undefined;
          void view.refresh();
        },
        Math.min(10_000, Math.max(1_500, (Number(dueLater.validAfter) - view.now) * 1_000)),
      );
      return;
    }
    if (sent.current.has(ahead)) {
      nudge.current ??= window.setTimeout(() => {
        nudge.current = undefined;
        void view.refresh();
      }, 1_500);
      return;
    }
    driving.current = true;
    sent.current.add(ahead);
    void drive(ahead)
      .catch(() => null)
      .then((done) => {
        driving.current = false;
        if (done) guide.record(ahead, done);
        else {
          sent.current.delete(ahead);
          // A step whose transaction is still out is waited for; anything else stops the guide.
          if (!(address && sentStore.list(address).some((entry) => entry.step === ahead))) guide.stop();
        }
      });
  });
  useEffect(() => () => window.clearTimeout(nudge.current), []);

  // A step confirmed after a reload is logged as if the guide had seen it through.
  useEffect(() => {
    for (const tx of view.txs) {
      const step = tx.step as GuideStep | undefined;
      if (tx.state === "confirmed" && step && tx.gasUsed !== undefined && !guide.log[step]) {
        guide.record(step, { hash: tx.hash, gasUsed: tx.gasUsed });
      }
    }
    // `guide` changes identity with its log, which this effect writes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.txs]);

  // How many bills the guide's run holds: once approved, the run's; before, what the account will cover.
  const billCount = guideRun?.lines.length ?? (selected.length || DEMO_BILLS.length);
  const billWords = billCount === 1 ? "the bill" : `${["", "one", "two", "three"][billCount] ?? billCount} bills`;
  const stepLabels: Record<GuideStep, [string, string]> = {
    key: ["Key made", "ML-DSA-65, in this browser"],
    open: ["Open the account", "on Aevum"],
    // A connected wallet that already holds test tUSD8 funds the account itself; nothing is borrowed.
    borrow:
      own && !guide.log.borrow && (funded || balance > 0n || hasRuns)
        ? ["Your own funds", "test tUSD8 in your wallet"]
        : ["Borrow", `${loan} test tUSD8`],
    move: ["Move it in", own ? "your wallet signs" : "from today\u2019s wallet"],
    approve: [`Approve ${billWords}`, "with one signature"],
    settle: ["Pay the first", "through Checkout"],
  };
  // A step the guide logged as mined counts as done while the chain is still being read after a reload.
  const steps: GuideStepView[] = GUIDE_STEPS.map((id) => ({
    id,
    label: stepLabels[id][0],
    note: withToken(stepLabels[id][1]),
    state: reached[id] || (!known && guide.log[id]) ? "done" : guide.mode === "auto" && id === ahead ? "working" : "waiting",
    pending: reached[id] ? undefined : view.txs.find((tx) => tx.step === id && view.outstanding.has(tx.id))?.hash,
  }));
  const narration: Record<Exclude<GuideStep, "key">, string> = {
    open: "Opening the account. The factory stores your 1,952-byte public key and creates the account at an address that already depended on it. Nobody signs for this.",
    borrow: own
      ? `Your wallet holds no test tUSD8 to speak of, so this site is lending it ${loan}.`
      : `Borrowing ${loan} test tUSD8. It arrives in today\u2019s wallet, the ordinary kind with one elliptic-curve key.`,
    move: own
      ? `Your wallet is asking you to sign one transfer of ${money(moving(waiting))} tUSD8 into the account; it shows the value in millionths, as ${integer(moving(waiting))}. Confirm it there; it needs no gas. From here on your wallet\u2019s key cannot move that money.`
      : "Moving it into the account. The old wallet\u2019s key signs one transfer, and from here on that key is of no use to whoever steals it.",
    approve: `Approving ${billWords} with one signature. Your browser signed ${billCount === 1 ? "it" : "them together"} with the ML-DSA-65 key, and Aevum is checking those 3,309 bytes now, for about 4 million gas.`,
    settle:
      "Paying the first bill through the Checkout from QDay\u2019s starter kit. Nothing is signed: the approval Aevum has just verified already covers it.",
  };

  const guideDone = `What Aevum verified: one ML-DSA-65 signature that approves ${billCount === 3 ? "all three" : billCount === 1 ? "the" : `all ${billCount}`} ${billCount === 1 ? "bill" : "bills"}, checked on-chain before any money moved. The first was then paid on that approval alone. Now try these, in order:`;
  // A guide that cannot move says why, and offers the recorded run instead.
  const unavailable = status === null || (status !== undefined && !live);
  const guideNow =
    guide.mode === "done" || (known && !ahead)
      ? guideDone
      : status === null
        ? "This site\u2019s server is not answering, so the demo cannot submit anything right now."
        : status !== undefined && !live
          ? "This server has no relayer right now, so the demo cannot submit anything."
          : state === null
            ? view.offline
              ? "Aevum is not answering yet, so the account cannot be read. Your key is kept in this browser."
              : "Reading the account from Aevum."
            : !ahead || ahead === "key"
              ? "Reading the account\u2019s runs from Aevum."
              : aheadTx && aheadTx.state === "slow"
                ? `Still waiting for Aevum to include \u201c${aheadTx.doing}\u201d. It was sent once; the guide only asks about it again.`
                : aheadTx && aheadTx.state === "unreachable"
                  ? `Aevum\u2019s RPC is not answering, so the guide cannot tell whether \u201c${aheadTx.doing}\u201d is in. It was sent once and is not sent again.`
                  : dueLater && guide.mode === "auto"
                    ? `${invoiceOf(dueLater)} is the only bill this run can pay, and it falls due ${relative(Number(dueLater.validAfter), view.now)}. The guide pays it then.`
                    : guide.mode === "auto"
                      ? narration[ahead]
                      : notice?.tone === "error"
                        ? `The demo stopped at \u201c${stepLabels[ahead][0]}\u201d: ${notice.text} Continue to try that step again, or carry on by hand.`
                        : `Paused before \u201c${stepLabels[ahead][0]}\u201d. Continue the demo, or carry on by hand below.`;

  const settle = (run: RunView, index: number) => {
    if (!address) return;
    const line = run.lines[index]!;
    void act(`settle:${line.digest}`, () => settleLine(address, run, index), texts.settle(line));
  };

  const stop = (run: RunView, index: number) => {
    if (!address) return;
    const line = run.lines[index]!;
    void act(`stop:${line.digest}`, () => stopLine(wallet, address, line.digest), {
      doing: `Stopping ${invoiceOf(line)}`,
      done: `${invoiceOf(line)} stopped by the brake.`,
    });
  };

  const freeze = () => {
    if (!address || !state) return;
    void act("freeze", () => freezeAccount(wallet, address, state.freezeEpoch), {
      doing: "Freezing the account",
      done: "Frozen by the brake.",
    });
  };

  /** The visitor's "try again": Aevum for the account, and this site's server for the relayer. */
  const retryAll = () => {
    view.retry();
    void retryStatus();
  };

  /**
   * Tries to alter one approved line. Aevum is first asked about the payment exactly as approved,
   * through the calls that would settle it; only if that is accepted is the altered payment tried,
   * so a refusal can only come from the alteration. Nothing is sent either way.
   */
  const tryChange = async (run: RunView, line: RunLineView, change: Change) => {
    if (!address) return;
    const key = `${line.digest}:${change}`;
    const put = (probe: Probe) => setProbes((current) => ({ ...current, [key]: probe }));
    put({ phase: "control" });
    const control = await trySettlement(address, run, line.index, "none");
    if (control.kind !== "accepted") return put({ phase: "done", control });
    let forged: { to: Address; signature: Hex } | undefined;
    if (change === "forgery") {
      // Today's wallet signs the transfer for real. A connected wallet shows it in full and may decline.
      put({ phase: "signing", control });
      const signed = await forgeTransfer(wallet, address, line);
      if ("kind" in signed) return put({ phase: "done", control, result: signed });
      forged = signed;
    }
    put({ phase: "change", control });
    const result = await trySettlement(address, run, line.index, change, forged);
    put({ phase: "done", control, result });
    if (change === "amount" && result.kind === "rejected") guide.noteAltered(invoiceOf(line), result.reason);
  };

  // While the guide is still opening and funding the account, the bills it will approve are shown.
  const preview = !ready && guide.mode === "auto" && address !== null;
  const latest = runs?.[0];
  // Only a line that could still settle can show what altering it does: as approved it must be accepted first.
  const probeRun = runs?.find((run) => run.lines.some((line) => line.status === "payable"));
  const target = probeRun?.lines.find((line) => line.status === "payable");
  // The next line that will fall due, when none can be tried yet.
  const comingDue = runs?.flatMap((run) => run.lines).find((line) => line.status === "scheduled");

  // --------------------------------------------------- what to try after the guide
  // The guide pays the first bill; what is left of its run is for the visitor, in an order in
  // which every exercise still has a bill to work on: try to raise the second bill's amount while
  // it is payable, pay it as approved, then stop the third before it is paid.
  const [, second, third] = guideRun?.lines ?? [];
  // The guided test makes one claim about one bill: the second, through the calls that settle it
  // (for a Checkout bill, pin and then the starter kit's Checkout), as approved and then with only
  // its amount changed. The panel further down tries the other changes on any payable bill.
  const alterable = second?.status === "payable" ? second : undefined;
  const alterRun = guideRun;
  const alterPath = second?.pull ? "through Checkout" : "to the token directly";
  // The panel further down tries every change, on the guide's second bill while it can be paid,
  // otherwise on whichever approved bill can.
  const onTrial = alterable ?? target;
  const trialRun = alterable ? guideRun : probeRun;
  // The answer stays with the exercise once the bill is paid or stopped; after a reload, the
  // answer the guide kept.
  const tryProbe = second ? probes[`${second.digest}:amount`] : undefined;
  const altered = guide.notes.altered;
  const altering =
    tryProbe ??
    (altered
      ? ({ phase: "done", control: { kind: "accepted" }, result: { kind: "rejected", reason: altered.reason } } satisfies Probe)
      : undefined);
  const alteredInvoice = second ? invoiceOf(second) : altered?.invoice;
  const firstPaid = guideRun?.lines[0]?.status === "paid" ? guideRun.lines[0] : undefined;
  const relayed = !live || busy !== null;
  const exercises: Exercise[] = [];
  if (guideRun) {
    exercises.push({
      id: "alter",
      text: alteredInvoice ? (
        <>
          Try to raise <span className="figure">{alteredInvoice}</span> to 100 times its amount.
        </>
      ) : (
        "Try to raise an approved bill to 100 times its amount."
      ),
      // Done only when a contract refused the raised amount, after the bill as approved was accepted.
      done: altered !== undefined || altering?.result?.kind === "rejected",
      action:
        alterable && alterRun
          ? {
              label: "Try it",
              name: `Try it: raise invoice ${invoiceOf(alterable)} to 100 times its amount`,
              run: () => void tryChange(alterRun, alterable, "amount"),
              busy: altering !== undefined && altering.phase !== "done",
            }
          : undefined,
      result: altering ? (
        <ProbeAnswer probe={altering} as={`At 100 times the amount, ${alterPath}`} approved={`As approved, ${alterPath}`} />
      ) : alterable ? (
        `Aevum is asked twice, ${alterPath}: about the bill as approved, then with only its amount changed. Nothing is sent.`
      ) : second ? (
        `${invoiceOf(second)} can no longer be paid, so it cannot be tried.`
      ) : (
        "This run has no second bill to try it on."
      ),
    });
    if (second) {
      exercises.push({
        id: "pay",
        text: (
          <>
            Pay <span className="figure">{invoiceOf(second)}</span> as approved.
          </>
        ),
        done: second.status === "paid",
        action:
          second.status === "payable"
            ? {
                label: "Pay",
                name: `Pay invoice ${invoiceOf(second)}`,
                run: () => settle(guideRun, second.index),
                busy: busy === `settle:${second.digest}` || view.outstanding.has(`settle:${second.digest}`),
                disabled: relayed || state?.frozen === true,
              }
            : undefined,
        result: second.status === "paid" && second.use ? <ReceiptLink tx={second.use.tx} /> : lineWords(second, view.now),
      });
    }
    if (third) {
      const open = third.status === "payable" || third.status === "scheduled";
      exercises.push({
        id: "stop",
        text: (
          <>
            Stop <span className="figure">{invoiceOf(third)}</span> before it is paid.
          </>
        ),
        done: third.status === "stopped",
        action: open
          ? {
              label: "Stop",
              name: `Stop invoice ${invoiceOf(third)}`,
              run: () => stop(guideRun, third.index),
              busy: busy === `stop:${third.digest}` || view.outstanding.has(`stop:${third.digest}`),
              disabled: relayed,
              danger: true,
            }
          : undefined,
        result: open ? undefined : lineWords(third, view.now),
      });
    }
    exercises.push({
      id: "freeze",
      text: "Freeze the account with the brake.",
      done: state?.frozen === true || (state?.freezeEpoch ?? 0) > 0,
      action:
        deployed && state && !state.frozen
          ? {
              label: "Freeze",
              name: "Freeze the account",
              run: freeze,
              busy: busy === "freeze" || view.outstanding.has("freeze"),
              disabled: relayed,
              danger: true,
            }
          : undefined,
      result: state?.frozen ? "Frozen: it approves nothing until the account key lifts the freeze." : undefined,
    });
  }
  const receipt = firstPaid?.use ? (
    <Receipt
      line={firstPaid}
      tx={firstPaid.use.tx}
      payee={payeeOf(firstPaid, names).name}
      gasUsed={guide.log.settle && guide.log.settle.hash === firstPaid.use.tx ? BigInt(guide.log.settle.gasUsed) : undefined}
    />
  ) : null;

  // ------------------------------------------------------------------------ view
  return (
    <div className={styles.console} data-guided={guide.mode !== "off"}>
      {guide.mode !== "off" && (
        <Guide
          guide={guide}
          steps={steps}
          now={withToken(guideNow)}
          receipt={receipt}
          exercises={exercises}
          blocked={unavailable}
          away={unavailable || (view.offline && state === null) ? <WayForward retry={retryAll} retrying={view.retrying} /> : undefined}
        />
      )}
      <aside className={styles.rail} aria-label="Account">
        <h1 className="name heading">Your account</h1>
        <p className={styles.address}>
          {address ? <AddressLink address={address} form="split" /> : <span className={styles.skeleton} style={{ width: "100%" }} />}
        </p>
        <p className={styles.balance}>
          {state ? <Tally value={balance} /> : <span className={styles.skeleton} style={{ width: "5ch" }} />}
          <span className={styles.unit}>
            <Usd8Mark size={26} />
            tUSD8
          </span>
        </p>
        <p className={styles.badge} data-tone={state?.frozen ? "stop" : deployed ? "ok" : "wait"}>
          <StateGlyph kind={state?.frozen ? "refused" : deployed ? "done" : "scheduled"} />
          {state === null ? "Reading Aevum" : state.frozen ? "Frozen: approves nothing" : deployed ? "Open on Aevum" : "Not opened yet"}
        </p>

        <dl className={styles.facts}>
          <div>
            <dt>Account key</dt>
            <dd>
              <span className="figure">{fingerprint(wallet.keyHash)}</span>
              <small>
                {ML_DSA_65.name}, {integer(ML_DSA_65.publicKeyBytes)} bytes
              </small>
            </dd>
          </div>
          {own ? (
            <div>
              <dt>Your wallet</dt>
              <dd>
                <span className="figure">{shortAddress(wallet.legacy.address)}</span>
                <small>
                  {walletBalance === null ? (
                    "reading"
                  ) : (
                    <>
                      {money(walletBalance)} <Token quiet />
                    </>
                  )}
                  , through {wallet.connection?.name ?? "your wallet"}
                </small>
                <small>
                  {away
                    ? linked
                      ? `${linked.name} is on another address now`
                      : "not connected right now; asked when it must sign"
                    : "funds the account, holds its brake"}
                </small>
              </dd>
            </div>
          ) : (
            <>
              <div>
                <dt>Brake</dt>
                <dd>
                  <span className="figure">{shortAddress(wallet.brake.address)}</span>
                  <small>an ordinary key; can only stop</small>
                </dd>
              </div>
              <div>
                <dt>Today&rsquo;s wallet</dt>
                <dd>
                  <span className="figure">{shortAddress(wallet.legacy.address)}</span>
                  <small>
                    {walletBalance === null ? (
                      "reading"
                    ) : (
                      <>
                        {money(walletBalance)} <Token quiet />, one ECDSA key
                      </>
                    )}
                  </small>
                </dd>
              </div>
            </>
          )}
        </dl>

        {deployed && state && address && (
          <div className={styles.brake} id="brake">
            {state.frozen ? (
              <>
                <p>The account is frozen and approves nothing. Only the account key lifts a freeze.</p>
                <button
                  type="button"
                  className="btn small primary"
                  disabled={!live || busy !== null}
                  data-busy={busy === "unfreeze" || view.outstanding.has("unfreeze")}
                  onClick={() =>
                    void act("unfreeze", () => unfreezeAccount(wallet, address, state.freezeEpoch), {
                      doing: "Lifting the freeze: Aevum is checking the account key's signature",
                      done: "Unfrozen by the account key.",
                    })
                  }
                >
                  Unfreeze with the account key
                </button>
              </>
            ) : (
              <>
                <p>
                  {own
                    ? "Your wallet holds the brake: one signature from it freezes the account. Stopping is all it can do."
                    : "The brake can freeze the account in one cheap transaction. Stopping is all it can do."}
                </p>
                <button
                  type="button"
                  className="btn small danger"
                  disabled={!live || busy !== null}
                  data-busy={busy === "freeze" || view.outstanding.has("freeze")}
                  onClick={freeze}
                >
                  Freeze the account
                </button>
              </>
            )}
          </div>
        )}

        <details className={styles.words} onToggle={(event) => setRevealed((event.target as HTMLDetailsElement).open)}>
          <summary>Show the mnemonic</summary>
          {revealed && <p className="figure">{wallet.mnemonic}</p>}
          <p>
            {own
              ? "The account\u2019s key comes from these words, and they stay in this browser. Your wallet\u2019s own key is never seen by this page."
              : "All three keys above come from these words. They stay in this browser."}
          </p>
          {forgetting ? (
            <>
              <p role="status">
                {own
                  ? "Forgetting it also drops your wallet\u2019s connection. The account stays on Aevum, but this browser will no longer be able to approve payments from it."
                  : "The account stays on Aevum, but this browser will no longer be able to sign for it."}
              </p>
              <div className={styles.pairActions}>
                <button type="button" className="btn small" onClick={() => setForgetting(false)}>
                  Keep it
                </button>
                <button type="button" className="btn small danger" onClick={() => walletStore.forget()}>
                  {own ? "Forget the key and wallet" : "Forget the key"}
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn small danger" onClick={() => setForgetting(true)}>
              {own ? "Forget this key and wallet" : "Forget this key"}
            </button>
          )}
        </details>
      </aside>

      <div className={styles.work}>
        {view.offline && (
          <p className={styles.notice} data-tone="error" role="status">
            <span>
              {state === null
                ? `Aevum’s RPC is not answering, so your account cannot be read yet${view.failures > 1 ? ` (tried ${view.failures} times)` : ""}. Your key is kept in this browser; nothing is lost, and this page keeps asking.`
                : "Aevum’s RPC is not answering. What you see may be out of date; it will refresh when it does."}
            </span>
            {state === null ? (
              <WayForward retry={retryAll} retrying={view.retrying} />
            ) : (
              <span className={styles.pairActions}>
                <button type="button" className="btn small" disabled={view.retrying} data-busy={view.retrying} onClick={retryAll}>
                  Retry connection
                </button>
              </span>
            )}
          </p>
        )}
        {status === null && (
          <p className={styles.notice} data-tone="error" role="status">
            <span>This site&rsquo;s server is not answering, so nothing can be submitted right now.</span>
            {!view.offline && <WayForward retry={retryAll} retrying={view.retrying} />}
          </p>
        )}
        {status && !live && (
          <p className={styles.notice}>
            <span>The live relayer is not configured on this server. You can read your account here; submitting needs the relayer.</span>
            <WayForward />
          </p>
        )}
        {offer && linked && sameAddress(offer, linked.address) && (
          <p className={styles.notice} role="status">
            {/* One sentence, kept as one piece: the strip lays its children out side by side. */}
            {offerSure ? (
              <>
                <span>
                  Starting again forgets the demo key in this browser. The demo account stays on Aevum, but nothing here will be able to
                  sign for it.
                </span>
                <span className={styles.pairActions}>
                  <button type="button" className="btn small" onClick={() => setOfferSure(false)}>
                    Keep it
                  </button>
                  <button type="button" className="btn small danger" onClick={() => walletStore.forget()}>
                    Forget the demo key
                  </button>
                </span>
              </>
            ) : (
              <>
                <span>
                  {linked.name} is connected as <span className="figure">{shortAddress(linked.address)}</span>, but this account was started
                  with the demo wallet, which holds its brake.{" "}
                  <button type="button" className={styles.inlineAction} onClick={() => setOfferSure(true)}>
                    Start a new account with your wallet
                  </button>
                </span>
                <button type="button" className={styles.dismiss} onClick={() => setOffer(null)}>
                  Dismiss
                </button>
              </>
            )}
          </p>
        )}
        {own && busy !== null && /^(move|freeze|stop:)/.test(busy) && (
          <p className={styles.notice} role="status">
            If your wallet is asking you to sign, answer it there. After that this waits for a block.
          </p>
        )}
        {notice && (
          <p className={styles.notice} data-tone="error" role="status">
            <span>{notice.text}</span>
            <button type="button" className={styles.dismiss} onClick={view.dismiss}>
              Dismiss
            </button>
          </p>
        )}
        {/* The guide reports its own steps while they are in hand; here go the rest, and any step that needs the visitor. */}
        {view.txs
          .filter((tx) =>
            tx.state === "confirmed"
              ? tx.step === undefined &&
                tx === [...view.txs].reverse().find((other) => other.state === "confirmed" && other.step === undefined)
              : tx.step === undefined || tx.state !== "pending",
          )
          .map((tx) => (
            <TxNotice key={tx.hash} tx={tx} onCheck={view.check} onForget={view.forget} />
          ))}

        {!known && !view.offline && guide.mode === "off" && (
          <p className={styles.loading}>
            {state === null ? "Reading your account from Aevum." : "Reading this account\u2019s runs from Aevum."}
          </p>
        )}

        {known && !ready && guide.mode !== "auto" && (
          <section className={styles.panel} aria-labelledby="setup-title">
            <div className={styles.panelHead}>
              <h2 id="setup-title" className="name heading">
                Set up
              </h2>
              <div className={styles.pairActions}>
                {guide.mode === "off" && (
                  <button type="button" className="btn" disabled={!live || busy !== null} onClick={guide.start}>
                    Run the guided demo
                  </button>
                )}
                <button
                  type="button"
                  className="btn primary"
                  disabled={!live || busy !== null || state === null}
                  data-busy={["open", "borrow", "move"].some((id) => busy === id || view.outstanding.has(id))}
                  onClick={() => void setUp()}
                >
                  {deployed ? "Fund the account" : "Open and fund the account"}
                </button>
              </div>
            </div>
            <ol className={styles.steps}>
              <li data-state={deployed ? "done" : busy === "open" ? "working" : "open"}>
                <StateGlyph kind={deployed ? "done" : busy === "open" ? "working" : "open"} />
                <div>
                  <strong>Open the account on Aevum.</strong> The factory stores your 1,952-byte public key and creates the account at the
                  address above. Nobody signs for this: the address already depends on the key.
                </div>
              </li>
              <li data-state={funded || balance > 0n ? "done" : busy === "borrow" ? "working" : "open"}>
                <StateGlyph kind={funded || balance > 0n ? "done" : busy === "borrow" ? "working" : "open"} />
                <div>
                  {own && funded ? (
                    <>
                      <strong>
                        Your wallet holds {money(waiting)} test <Token quiet />.
                      </strong>{" "}
                      That covers a bill, so nothing more is borrowed.
                    </>
                  ) : (
                    <>
                      <strong>
                        Borrow {loan} test <Token quiet />.
                      </strong>{" "}
                      It arrives in {own ? "your wallet" : "today\u2019s wallet, the ordinary one"}, from this project&rsquo;s test
                      merchant.
                    </>
                  )}
                </div>
              </li>
              <li data-state={balance > 0n ? "done" : busy === "move" ? "working" : "open"}>
                <StateGlyph kind={balance > 0n ? "done" : busy === "move" ? "working" : "open"} />
                <div>
                  {own ? (
                    <>
                      <strong>Move {money(funded ? moving(waiting) : BILLS_TOTAL)} into the account.</strong> Your wallet asks you to sign
                      one transfer, with the value in millionths; it needs no gas. From then on your wallet&rsquo;s key cannot move that
                      money.
                    </>
                  ) : (
                    <>
                      <strong>Move it into the account.</strong> The old wallet&rsquo;s key signs one transfer. From then on that key is of
                      no use to anyone who steals it.
                    </>
                  )}
                </div>
              </li>
            </ol>
            {canMove && !canBorrow && balance === 0n && busy === null && !own && (
              <p className={styles.fine}>
                Today&rsquo;s wallet holds {money(waiting)} <Token quiet />, ready to move in.
              </p>
            )}
          </section>
        )}

        {(ready || preview) && (
          <section className={styles.panel} aria-labelledby="bills-title">
            <div className={styles.panelHead}>
              <h2 id="bills-title" className="name heading">
                Bills to pay
              </h2>
              <p className={styles.fine}>
                {own
                  ? "Demo suppliers. Every bill here pays this project\u2019s test merchant: what your wallet moved in is spent on them."
                  : "Demo suppliers. Every bill here pays this project\u2019s own test merchant, so the money can be lent again."}
              </p>
            </div>

            {!draft && (
              <>
                <div className="scroll-x">
                  <table className={`table ${styles.lines} ${styles.bills}`}>
                    <thead>
                      <tr>
                        <th scope="col">
                          <span className="sr-only">Include</span>
                        </th>
                        <th scope="col">Reference</th>
                        <th scope="col">Payee</th>
                        <th scope="col">Payable</th>
                        <th scope="col" className="num">
                          <Token quiet />
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {bills.map((bill, n) => (
                        <tr key={bill.payee}>
                          <td>
                            <input
                              type="checkbox"
                              className={styles.check}
                              checked={preview || included[n]}
                              disabled={preview}
                              aria-label={`Include the bill from ${bill.payee}`}
                              onChange={(event) =>
                                setPicked((current) => ({
                                  ...current,
                                  [`${batch}:${n}`]: event.target.checked,
                                }))
                              }
                            />
                          </td>
                          {/* While the guide is opening the account, every bill will be in its run, in this order. */}
                          <td className={preview || bill.reference ? "figure" : "muted"}>
                            {preview && address ? invoiceLabel(address, batch, n) : bill.reference || "not in this run"}
                          </td>
                          <td className={styles.payee}>
                            {bill.payee} <span className="muted">{bill.route === "checkout" ? "through Checkout" : "direct"}</span>
                          </td>
                          <td className={styles.due}>
                            {bill.payableIn === 0 ? "at once" : `${bill.payableIn / 60} minutes after approval`}
                          </td>
                          <td className="num">
                            {amount(bill.amount)}
                            {/* Stacked on a narrow screen, a row has no column head over it, so it names the token itself. */}
                            <span className={styles.rowUnit}>
                              {" "}
                              <Token quiet />
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className={styles.panelFoot} hidden={!preview}>
                  <p>
                    <strong>
                      {bills.length} bills, {amount(bills.reduce((sum, bill) => sum + bill.amount, 0n))} <Token quiet />.{" "}
                    </strong>
                    The demo signs them together, with one signature, as soon as the account is funded.
                  </p>
                </div>
                <div className={styles.panelFoot} hidden={preview}>
                  <p>
                    {selected.length > 0 && (
                      <strong>
                        {selected.length} {selected.length === 1 ? "bill" : "bills"}, {amount(total)} <Token quiet />.{" "}
                      </strong>
                    )}
                    {withToken(billsNote)}
                  </p>
                  {spent ? (
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!live || busy !== null}
                      data-busy={["borrow", "move"].some((id) => busy === id || view.outstanding.has(id))}
                      onClick={() => void setUp()}
                    >
                      {funded
                        ? own
                          ? `Move ${money(moving(waiting))} in from your wallet`
                          : "Move it into the account"
                        : `Borrow ${loan} again`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn primary"
                      disabled={selected.length === 0 || total > free || state?.frozen || busy !== null}
                      onClick={() => void sign().catch(() => undefined)}
                    >
                      Sign the run
                    </button>
                  )}
                </div>
                <p className={styles.aside} hidden={preview}>
                  A single payment needs no run: its signature travels to the token with it and is checked in that same transaction, for
                  about 3.9 million gas.{" "}
                  <button
                    type="button"
                    className={styles.inlineAction}
                    disabled={!live || busy !== null || !address || free < 1_000n || state?.frozen}
                    onClick={() =>
                      address &&
                      void act(
                        "pay",
                        () => payNow(wallet, address, deployment.merchant, 1_000n, `PAY-${tag}-${Date.now().toString(36).toUpperCase()}`),
                        {
                          doing: "Paying 0.001 tUSD8 with one signature",
                          done: "Paid 0.001 tUSD8 with one signature, sent straight to the token.",
                        },
                      )
                    }
                  >
                    {busy === "pay" ? "Paying 0.001, waiting for a block" : "Sign and pay 0.001 at once"}
                  </button>
                </p>
              </>
            )}

            {draft && (
              <div className={styles.review}>
                <p className={styles.signed}>
                  <StateGlyph kind="done" />
                  Signed in this browser in {draft.signedInMs < 1 ? "under a millisecond" : `${Math.round(draft.signedInMs)} ms`}:{" "}
                  {integer((draft.signature.length - 2) / 2)} bytes of {ML_DSA_65.name}. Nothing has been sent yet.
                </p>
                <dl className={styles.terms}>
                  <div>
                    <dt>Lines</dt>
                    <dd>
                      {draft.plan.lines.length}, totalling {money(draft.plan.total)} <Token quiet />
                    </dd>
                  </div>
                  <div>
                    <dt>Merkle root of the lines</dt>
                    <dd className="figure">{draft.plan.root}</dd>
                  </div>
                  <div>
                    <dt>No line settles after</dt>
                    <dd>{utc(draft.plan.notAfter)}</dd>
                  </div>
                  <div>
                    <dt>Digest the key signed</dt>
                    <dd className="figure">{draft.digest}</dd>
                  </div>
                  <div>
                    <dt>Signature</dt>
                    <dd className="figure">
                      {draft.signature.slice(0, 42)}…{draft.signature.slice(-24)}
                    </dd>
                  </div>
                </dl>
                <div className={styles.panelFoot}>
                  <p>
                    Aevum will rebuild the root and the total from the lines, then check the signature: about 4 million gas, paid by the
                    relayer.
                  </p>
                  <div className={styles.pairActions}>
                    <button type="button" className="btn" disabled={busy !== null} onClick={() => setDraft(null)}>
                      Discard
                    </button>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!live || busy !== null}
                      data-busy={busy === "approve" || view.outstanding.has("approve")}
                      onClick={() => void submit()}
                    >
                      Submit for the on-chain check
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {runs && runs.length === 0 && ready && (
          <p className={styles.empty}>No run approved yet. Sign the bills above and they will appear here, each line with its own state.</p>
        )}
        {runs && address && runs.length > 0 && (
          <div className={styles.runs} id="runs">
            {runs.map((run) => (
              <RunCard
                key={run.root}
                run={run}
                account={address}
                now={view.now}
                names={names}
                busy={busy}
                outstanding={view.outstanding}
                frozen={state?.frozen === true}
                fresh={present.current !== null && !present.current.has(run.root)}
                onSettle={settle}
                onStop={stop}
              />
            ))}
          </div>
        )}

        {ready && (
          <section className={styles.panel} id="probe" aria-labelledby="probe-title">
            <h2 id="probe-title" className="name heading">
              Try to change a payment
            </h2>
            {onTrial && trialRun ? (
              <>
                <p className={styles.fine} id="probe-target">
                  On trial: <span className="figure">{invoiceOf(onTrial)}</span>, {payeeOf(onTrial, names).name},{" "}
                  <span className="figure">{amount(onTrial.value)}</span> <Token quiet />, approved and payable now. Each test first asks
                  Aevum about this payment exactly as approved, through the same calls that would settle it, then with one thing changed.
                  These are simulations against live state: nothing is sent.
                  {own && " The forgery asks your wallet to sign a transfer of it out of the account, to itself."}
                </p>
                <ul className={styles.probes}>
                  {(["recipient", "amount", "forgery"] as const).map((change) => {
                    const probe = probes[`${onTrial.digest}:${change}`];
                    const running = probe !== undefined && probe.phase !== "done";
                    const forging = change === "forgery" && own;
                    return (
                      <li key={change}>
                        <button
                          type="button"
                          className="btn small"
                          aria-describedby="probe-target"
                          disabled={running}
                          data-busy={running}
                          onClick={() => void tryChange(trialRun, onTrial, change)}
                        >
                          {forging ? "Forge it with your wallet" : CHANGES[change].button}
                        </button>
                        <ProbeAnswer probe={probe} as={forging ? "Signed by your wallet" : CHANGES[change].as} />
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className={styles.fine}>
                {comingDue ? (
                  <>
                    A payment can be tried once it is payable. <span className="figure">{invoiceOf(comingDue)}</span> falls due{" "}
                    {relative(Number(comingDue.validAfter), view.now)}.
                  </>
                ) : latest ? (
                  "Every approved line has settled or been stopped. Approve another run, and this panel lets you try to alter one of its payments."
                ) : (
                  "Approve a run first. Then this panel lets you try to alter one of its payments and see what Aevum answers."
                )}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
