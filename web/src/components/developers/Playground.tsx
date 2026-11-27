"use client";

import { useRef, useState } from "react";
import { BaseError, bytesToHex, concat, createPublicClient, hexToBytes, http, keccak256, toHex, type Hex } from "viem";
import { fingerprint, keyHashOf, ML_DSA_65, newMnemonic, pqKeyFromMnemonic, pqSign, type PqKeyPair } from "@signatory/core";
import { StateGlyph } from "@/components/atlas/Glyphs";
import { AddressLink } from "@/components/atlas/TxLink";
import { chain, deployment } from "@/lib/chain";
import { integer } from "@/lib/format";
import styles from "./Developers.module.css";

/**
 * The same client the first example makes: one plain request per question, straight from this
 * browser to the public RPC.
 */
const aevum = createPublicClient({ chain, transport: http(undefined, { retryCount: 1, timeout: 20_000 }) });

const MESSAGE_BYTES = 32;
const CALL_BYTES = ML_DSA_65.publicKeyBytes + ML_DSA_65.signatureBytes + MESSAGE_BYTES;

type Verdict = "valid" | "refused" | "unreachable";
type Part = "message" | "signature" | "key";

interface Reading {
  text: string;
  key: string;
  digest: Hex;
  signature: Hex;
  signedInMs: number;
  verdict: Verdict | "asking";
  block: bigint | null;
  answeredInMs: number;
  gas: bigint | null;
}

/** What the contract answered to an altered call, with the same evidence as the first answer. */
interface Answer {
  verdict: Verdict | "asking";
  block: bigint | null;
  answeredInMs: number;
}

/** The verifier's answer to one call: 1 is yes, anything else is no. */
async function ask(publicKey: Hex, signature: Hex, message: Hex): Promise<Verdict> {
  try {
    const { data } = await aevum.call({ to: deployment.verifier, data: concat([publicKey, signature, message]) });
    return data !== undefined && BigInt(data) === 1n ? "valid" : "refused";
  } catch (problem) {
    // A revert is still the contract saying no. Anything else means it was never asked.
    const reverted = problem instanceof BaseError && problem.walk((cause) => (cause as Error).name === "ExecutionRevertedError") !== null;
    return reverted ? "refused" : "unreachable";
  }
}

/** Two frames, so a busy state is on screen before key generation takes the thread. */
const painted = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

const CHEATS: Array<[Part, string, string]> = [
  ["message", "Change the message", "one more character in the text"],
  ["signature", "Flip one bit of the signature", "one bit of its 26,472"],
  ["key", "Swap in another key", "a second key, made just now"],
];

/**
 * Check a signature on Aevum, from this page.
 *
 * The browser makes an ML-DSA-65 key, signs the visitor's message and asks the verifier contract
 * with a read-only call. Then the visitor may alter the message, the signature or the key and ask
 * again. Nothing is sent as a transaction, and the key never leaves the page.
 */
export function Playground() {
  const [text, setText] = useState("hello, Aevum");
  const [phase, setPhase] = useState<"idle" | "signing" | "asking">("idle");
  const [reading, setReading] = useState<Reading | null>(null);
  const [answers, setAnswers] = useState<Partial<Record<Part, Answer>>>({});
  const [altered, setAltered] = useState<Part | null>(null);
  const key = useRef<PqKeyPair | null>(null);
  const other = useRef<PqKeyPair | null>(null);
  // Each signing starts a new round; an answer that arrives for an earlier round is dropped.
  const round = useRef(0);

  const sign = async (fresh = false) => {
    const mine = ++round.current;
    setPhase("signing");
    setAnswers({});
    setAltered(null);
    await painted();
    if (fresh) key.current = other.current = null;
    key.current ??= pqKeyFromMnemonic(newMnemonic());
    const digest = keccak256(toHex(text));
    const started = performance.now();
    const signature = pqSign(digest, key.current.secretKey);
    const signedInMs = performance.now() - started;
    const publicKey = bytesToHex(key.current.publicKey);
    const partial: Reading = {
      text,
      key: fingerprint(keyHashOf(key.current.publicKey)),
      digest,
      signature,
      signedInMs,
      verdict: "asking",
      block: null,
      answeredInMs: 0,
      gas: null,
    };
    setReading(partial);
    setPhase("asking");

    const asked = performance.now();
    let answeredInMs = 0;
    const [verdict, block, gas] = await Promise.all([
      ask(publicKey, signature, digest).then((answer) => {
        answeredInMs = performance.now() - asked;
        return answer;
      }),
      aevum.getBlockNumber({ cacheTime: 0 }).catch(() => null),
      aevum.estimateGas({ to: deployment.verifier, data: concat([publicKey, signature, digest]) }).catch(() => null),
    ]);
    if (mine !== round.current) return;
    setReading({ ...partial, verdict, block, answeredInMs, gas });
    setPhase("idle");
  };

  const cheat = async (part: Part) => {
    if (!reading || !key.current) return;
    const mine = round.current;
    setAltered(part);
    setAnswers((current) => ({ ...current, [part]: { verdict: "asking", block: null, answeredInMs: 0 } }));
    let publicKey = bytesToHex(key.current.publicKey);
    let signature = reading.signature;
    let message = reading.digest;
    if (part === "message") message = keccak256(toHex(`${reading.text}!`));
    if (part === "signature") {
      const bytes = hexToBytes(signature);
      bytes[bytes.length >> 1]! ^= 1;
      signature = bytesToHex(bytes);
    }
    if (part === "key") {
      await painted();
      other.current ??= pqKeyFromMnemonic(newMnemonic());
      publicKey = bytesToHex(other.current.publicKey);
    }
    const asked = performance.now();
    let answeredInMs = 0;
    const [verdict, block] = await Promise.all([
      ask(publicKey, signature, message).then((answer) => {
        answeredInMs = performance.now() - asked;
        return answer;
      }),
      aevum.getBlockNumber({ cacheTime: 0 }).catch(() => null),
    ]);
    if (mine !== round.current) return;
    setAnswers((current) => ({ ...current, [part]: { verdict, block, answeredInMs } }));
  };

  const busy = phase !== "idle";
  const answered = reading !== null && reading.verdict !== "asking";

  return (
    <div className={styles.bench}>
      <form
        className={styles.ask}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void sign();
        }}
      >
        <div className={styles.field}>
          <label htmlFor="bench-message">A message to sign</label>
          <input
            id="bench-message"
            type="text"
            value={text}
            maxLength={120}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <button type="submit" className="btn primary" disabled={busy} data-busy={busy}>
          {phase === "signing"
            ? "Signing"
            : phase === "asking"
              ? "Asking Aevum"
              : reading
                ? "Sign it and ask again"
                : "Sign it and ask Aevum"}
        </button>
      </form>

      <figure className={styles.call} data-filled={reading !== null}>
        <figcaption>
          <span className="legend quiet">The call</span>
          <span>
            {integer(CALL_BYTES)} bytes, read-only, to the verifier at <AddressLink address={deployment.verifier} />
          </span>
        </figcaption>
        {/* Keyed by the round, so the parts are laid down again for each signing. */}
        <div className={styles.parts} key={reading ? reading.signature.slice(0, 18) : "empty"} aria-hidden="true">
          <i data-altered={altered === "key"} />
          <i data-altered={altered === "signature"} />
          <i data-altered={altered === "message"} />
        </div>
        {/* The part that was tampered with says so under the bar, in the refusal ink. */}
        <ol className={styles.partNames}>
          <li data-altered={altered === "key"}>
            <b>public key{altered === "key" && ", swapped"}</b>
            <span className="figure">{integer(ML_DSA_65.publicKeyBytes)} bytes</span>
          </li>
          <li data-altered={altered === "signature"}>
            <b>signature{altered === "signature" && ", altered"}</b>
            <span className="figure">{integer(ML_DSA_65.signatureBytes)} bytes</span>
          </li>
          <li data-altered={altered === "message"}>
            <b>message{altered === "message" && ", altered"}</b>
            <span className="figure">{MESSAGE_BYTES} bytes</span>
          </li>
        </ol>
      </figure>

      {!reading && (
        <p className={styles.fine}>
          Drawn to scale: the signature is about 51 times the size of an elliptic-curve one. Nothing is asked until you press the button.
        </p>
      )}

      {reading && (
        <dl className={styles.readout} key={reading.signature.slice(0, 18)}>
          <div>
            <dt>Key</dt>
            <dd>
              <span className="figure">{reading.key}</span> {ML_DSA_65.name}, made in this browser.{" "}
              <button type="button" className={styles.inline} disabled={busy} onClick={() => void sign(true)}>
                Make another
              </button>
            </dd>
          </div>
          <div>
            <dt>Signature</dt>
            <dd>
              <span className="figure">
                {reading.signature.slice(0, 18)}…{reading.signature.slice(-8)}
              </span>{" "}
              over the hash of &ldquo;{reading.text}&rdquo;, signed in{" "}
              {reading.signedInMs < 1 ? "under a millisecond" : `${Math.round(reading.signedInMs)} ms`}.
            </dd>
          </div>
          <div>
            <dt>As signed</dt>
            <dd role="status">
              {reading.verdict === "asking" ? (
                <span className={styles.verdict}>
                  <StateGlyph kind="working" /> Asking the contract
                </span>
              ) : reading.verdict === "valid" ? (
                <>
                  <span className={styles.verdict}>
                    <StateGlyph kind="done" /> Valid
                  </span>{" "}
                  {reading.block !== null && <>At block {integer(reading.block)}, </>}
                  {reading.block !== null ? "in" : "In"} {(reading.answeredInMs / 1000).toFixed(1)} s.
                  {reading.gas !== null && (
                    <> Sent as a transaction it would use about {(Number(reading.gas) / 1e6).toFixed(2)} million gas.</>
                  )}
                </>
              ) : reading.verdict === "refused" ? (
                <span className={styles.verdict} data-verdict="refused">
                  <StateGlyph kind="refused" /> Refused
                </span>
              ) : (
                <span className={styles.verdict} data-verdict="unreachable">
                  <StateGlyph kind="refused" /> Aevum did not answer. Press the button to ask again.
                </span>
              )}
            </dd>
          </div>
        </dl>
      )}

      {answered && reading.verdict === "valid" && (
        <div className={styles.cheat}>
          <p>Now alter one part of the call and ask again. The answer above stays what it was: it is for the call as signed.</p>
          <ul className={styles.cheats}>
            {CHEATS.map(([part, label, note]) => {
              const answer = answers[part];
              const asking = answer?.verdict === "asking";
              return (
                <li key={part}>
                  <button type="button" className="btn small" disabled={asking} onClick={() => void cheat(part)}>
                    {label}
                  </button>
                  <span className={styles.answer} data-verdict={answer?.verdict} role="status">
                    {answer === undefined ? (
                      note
                    ) : asking ? (
                      <>
                        <StateGlyph kind="working" /> Asking the contract
                      </>
                    ) : answer.verdict === "unreachable" ? (
                      "Aevum did not answer"
                    ) : (
                      <>
                        <StateGlyph kind={answer.verdict === "refused" ? "refused" : "done"} />
                        <span>
                          <strong>{answer.verdict === "refused" ? "Refused" : "Valid"}</strong>
                          {answer.block !== null && <> at block {integer(answer.block)}</>}, in {(answer.answeredInMs / 1000).toFixed(1)} s
                        </span>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
