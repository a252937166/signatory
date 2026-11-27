"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { StateGlyph } from "@/components/atlas/Glyphs";
import { TxLink } from "@/components/atlas/TxLink";
import { integer } from "@/lib/format";
import { useNow } from "@/lib/hooks";
import type { Done } from "./useAccount";
import styles from "./Console.module.css";

/**
 * The guided demo: the app works its own controls, in order, and says what each step is.
 *
 * Which step comes next is always read from the chain, never from a counter, so the guide can be
 * stopped, continued or reloaded at any point and it never repeats what is already done.
 */
export const GUIDE_STEPS = ["key", "open", "borrow", "move", "approve", "settle"] as const;
export type GuideStep = (typeof GUIDE_STEPS)[number];
/** `auto` is running, `stopped` is waiting for the visitor, `done` has finished, `off` is not shown. */
export type GuideMode = "off" | "auto" | "stopped" | "done";

interface Stored {
  key: Hex;
  mode: GuideMode;
  startedAt: number;
  finishedAt?: number;
  log: Partial<Record<GuideStep, { hash: Hex; gasUsed: string }>>;
  /**
   * What the visitor has tried since that leaves nothing on the chain to read back: an alteration
   * is a simulation, so the invoice it was tried on and the contract's answer are kept here.
   */
  notes?: { altered?: { invoice: string; reason: string; change: "amount" } };
}

const SLOT = "signatory.guide.v1";
// The key a guide was begun for in this page load. A guide found in storage for any other key was
// interrupted by a reload, and waits for the visitor instead of carrying on by itself.
let begun: Hex | null = null;

function write(next: Stored | null) {
  try {
    if (next) window.sessionStorage.setItem(SLOT, JSON.stringify(next));
    else window.sessionStorage.removeItem(SLOT);
  } catch {
    // Without storage the guide lasts as long as the page does.
  }
}

/** Starts a guide for a key. Call it with the key's hash as the key is made. */
export function beginGuide(key: Hex) {
  begun = key;
  write({ key, mode: "auto", startedAt: Date.now(), log: {} });
}

export interface GuideState {
  mode: GuideMode;
  /** Whole seconds since the guide began, stopped at its end. */
  startedAt: number | null;
  finishedAt: number | null;
  log: Stored["log"];
  start: () => void;
  stop: () => void;
  finish: () => void;
  hide: () => void;
  record: (step: GuideStep, done: Done) => void;
  notes: NonNullable<Stored["notes"]>;
  /** Keeps a refused alteration: the invoice it was tried on and what the contract answered. */
  noteAltered: (invoice: string, reason: string) => void;
}

/** The guide kept for a key, if there is one. A guide that a reload interrupted comes back stopped. */
function read(key: Hex | undefined): Stored | null {
  if (!key) return null;
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(SLOT) ?? "null") as Stored | null;
    if (parsed?.key !== key) return null;
    return parsed.mode === "auto" && begun !== key ? { ...parsed, mode: "stopped" } : parsed;
  } catch {
    return null;
  }
}

/**
 * The guide for one key, kept for the browser session. It is read as the component mounts, which
 * only ever happens in the browser, so a guide begun a moment ago is on screen from the first frame.
 */
export function useGuide(key: Hex | undefined): GuideState {
  const [stored, setStored] = useState<Stored | null>(() => read(key));
  const current = useRef<Stored | null>(stored);
  const shown = useRef(key);

  useEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    current.current = read(key);
    setStored(current.current);
  }, [key]);

  const change = useCallback((next: Stored | null) => {
    current.current = next;
    write(next);
    setStored(next);
  }, []);

  const start = useCallback(() => {
    if (!key) return;
    begun = key;
    const was = current.current;
    change({ key, mode: "auto", startedAt: was?.startedAt ?? Date.now(), log: was?.log ?? {} });
  }, [key, change]);
  const stop = useCallback(() => current.current && change({ ...current.current, mode: "stopped" }), [change]);
  const finish = useCallback(
    () => current.current && change({ ...current.current, mode: "done", finishedAt: current.current.finishedAt ?? Date.now() }),
    [change],
  );
  const hide = useCallback(() => current.current && change({ ...current.current, mode: "off" }), [change]);
  const record = useCallback(
    (step: GuideStep, done: Done) =>
      current.current &&
      change({ ...current.current, log: { ...current.current.log, [step]: { hash: done.hash, gasUsed: done.gasUsed.toString() } } }),
    [change],
  );
  const noteAltered = useCallback(
    (invoice: string, reason: string) =>
      current.current &&
      change({ ...current.current, notes: { ...current.current.notes, altered: { invoice, reason, change: "amount" } } }),
    [change],
  );

  return {
    mode: stored?.mode ?? "off",
    startedAt: stored?.startedAt ?? null,
    finishedAt: stored?.finishedAt ?? null,
    log: stored?.log ?? {},
    start,
    stop,
    finish,
    hide,
    record,
    // Only a refused change of amount completes the exercise; a note of any other kind is no note.
    notes: stored?.notes?.altered?.change === "amount" ? stored.notes : {},
    noteAltered,
  };
}

export interface GuideStepView {
  id: GuideStep;
  label: string;
  /** What the step is about, shown until it has a transaction to show. */
  note: ReactNode;
  state: "done" | "working" | "waiting";
  /** Its transaction, from the moment the relayer answers with the hash until it is mined. */
  pending?: Hex;
}

/**
 * One thing left for the visitor to do once the guide has run, worked from the guide itself. They
 * come in the order in which each still has a bill to work on.
 */
export interface Exercise {
  id: string;
  /** What to try, naming the invoice it is tried on. */
  text: ReactNode;
  done: boolean;
  /** The control that does it, while there is something to do. `name` says which invoice it acts on. */
  action?: { label: string; name: string; run: () => void; busy?: boolean; disabled?: boolean; danger?: boolean };
  /** What came of it, or why it cannot be done just now. */
  result?: ReactNode;
}

function Clock({ from, to }: { from: number; to: number | null }) {
  const now = useNow();
  const seconds = Math.max(0, Math.round(((to ?? now * 1000) - from) / 1000));
  // A guide picked up again much later has no meaningful running time.
  if (seconds > 900) return null;
  return (
    <span className={styles.clock}>
      {to !== null ? "Finished in" : "Running for"} <span className="figure">{seconds} s</span>
    </span>
  );
}

/**
 * The guide's strip: the route as six points on one rule, the sentence for the step in hand, and
 * afterwards the receipt for the bill it paid and what is left for the visitor to do, in order.
 */
export function Guide({
  guide,
  steps,
  now,
  receipt,
  exercises,
  blocked,
  away,
}: {
  guide: GuideState;
  steps: GuideStepView[];
  /** The sentence for the step in hand, or for where the guide stands. */
  now: ReactNode;
  /** The bill the guide paid, once it is paid. */
  receipt: ReactNode;
  exercises: Exercise[];
  /** The server cannot submit anything, so the guide cannot move. */
  blocked: boolean;
  /** Ways forward when the live demo cannot run. */
  away?: ReactNode;
}) {
  const { mode, log } = guide;
  // The first exercise not yet done is the one to do next; it alone carries the principal action.
  const next = exercises.findIndex((exercise) => !exercise.done);
  return (
    <section className={styles.guide} aria-labelledby="guide-title" data-mode={mode}>
      <div className={styles.guideHead}>
        <h2 id="guide-title" className="name heading">
          {mode === "done" ? "The demo has run. Now it is yours." : "Guided demo"}
        </h2>
        {guide.startedAt !== null && mode !== "stopped" && <Clock from={guide.startedAt} to={mode === "done" ? guide.finishedAt : null} />}
        {mode === "auto" && (
          <button type="button" className="btn small" onClick={guide.stop}>
            Pause
          </button>
        )}
        {mode === "stopped" && (
          <button type="button" className="btn small primary" disabled={blocked} onClick={guide.start}>
            Continue the demo
          </button>
        )}
        {mode !== "auto" && (
          <button type="button" className="btn small" onClick={guide.hide}>
            Hide
          </button>
        )}
      </div>

      <ol className={styles.course}>
        {steps.map((step) => {
          const done = log[step.id];
          return (
            <li key={step.id} data-state={step.state}>
              <StateGlyph kind={step.state === "done" ? "done" : step.state === "working" ? "working" : "open"} />
              <strong>
                {step.label}
                <span className="sr-only">{step.state === "done" ? ", done" : step.state === "working" ? ", in hand" : ", to come"}</span>
              </strong>
              <span>
                {step.state === "done" && done ? (
                  <>
                    <TxLink hash={done.hash} label={step.id === "settle" ? "receipt" : "transaction"} voice="text" />
                    <small className={styles.gas}>{integer(BigInt(done.gasUsed))} gas</small>
                  </>
                ) : step.pending ? (
                  <>
                    <TxLink hash={step.pending} label="pending" voice="text" />
                    <small className={styles.gas}>sent, waiting for a block</small>
                  </>
                ) : (
                  step.note
                )}
              </span>
            </li>
          );
        })}
      </ol>

      {mode === "done" && receipt}

      <p className={styles.guideNow} role="status">
        {now}
      </p>
      {away && <div className={styles.guideAway}>{away}</div>}

      {mode === "done" && exercises.length > 0 && (
        <ol className={styles.exercises}>
          {exercises.map((exercise, n) => {
            const { action } = exercise;
            return (
              <li key={exercise.id} data-done={exercise.done} data-next={n === next}>
                <StateGlyph kind={exercise.done ? "done" : action?.busy ? "working" : "open"} />
                <div>
                  <p className={styles.exerciseText}>
                    {exercise.text}
                    {exercise.done && <span className="sr-only"> Done.</span>}
                  </p>
                  {exercise.result && <p className={styles.exerciseResult}>{exercise.result}</p>}
                </div>
                {action && !exercise.done && (
                  <button
                    type="button"
                    className={`btn small${action.danger ? " danger" : n === next ? " primary" : ""}`}
                    aria-label={action.name}
                    disabled={action.disabled || action.busy}
                    data-busy={action.busy}
                    onClick={action.run}
                  >
                    {action.label}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
