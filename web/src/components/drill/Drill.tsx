"use client";

import { useEffect, useRef, useState } from "react";
import type { DrillStepId } from "@signatory/core";
import { refText } from "@signatory/core";
import { StateGlyph, type StateKind } from "@/components/atlas/Glyphs";
import { TxLink } from "@/components/atlas/TxLink";
import { integer, money, utcDay } from "@/lib/format";
import { useNarrow, useStatus } from "@/lib/hooks";
import { drillSetupRecord, recordedDrill } from "@/lib/record";
import { DrillChart } from "./DrillChart";
import { DRILL_STEPS, useDrill, type StepView } from "./useDrill";
import styles from "./Drill.module.css";

const STEP_NAMES: Record<DrillStepId, string> = {
  reset: "Both treasuries start equal",
  drain: "The wallet’s key signs away its balance",
  forge: "The same key signs the same transfer for the account",
  pay: "The account settles a bill it had approved",
};

function outcome(step: DrillStepId, view: StepView): { glyph: StateKind; text: string } {
  switch (view.state) {
    case "waiting":
      return { glyph: "none", text: "not yet" };
    case "sending":
      return { glyph: "working", text: "waiting for a block" };
    case "skipped":
      return { glyph: "none", text: step === "reset" ? "already equal" : `skipped: ${view.note ?? "nothing to do"}` };
    case "reverted":
      return { glyph: "refused", text: `refused: ${view.note ?? "reverted"}` };
    case "success":
      if (step === "reset") return { glyph: "done", text: `${money(view.amount ?? 0n)} returned to the wallet` };
      if (step === "drain") return { glyph: "done", text: `${money(view.amount ?? 0n)} taken` };
      if (step === "pay") return { glyph: "done", text: `${(view.reference && refText(view.reference)) ?? "bill"} paid` };
      return { glyph: "done", text: "accepted" };
  }
}

const recordedOn = utcDay(Date.parse(recordedDrill.recordedAt) / 1000);

/**
 * The Q-Day drill: the chart, the controls and the log of transactions.
 * Runs live through this site's relayer, or replays the recorded run when that is not available.
 *
 * With `preview`, the recorded run is replayed once by itself the first time the chart comes into
 * view, and says that it is the recording. That is for the landing page, where the drill is one
 * plate among several; on its own page nothing starts until it is asked to.
 */
export function Drill({ preview = false }: { preview?: boolean }) {
  const status = useStatus();
  // Below this the wide chart would be drawn under four-fifths of life size, so the narrow one takes over.
  const narrow = useNarrow(960);
  const drill = useDrill(drillSetupRecord);
  const live = status?.drill.enabled === true;
  const busyElsewhere = status?.drill.busy === true && drill.phase !== "running";
  const running = drill.phase === "running";
  // The step the pointer is on, in the chart or in the log: each lights the other.
  const [focus, setFocus] = useState<DrillStepId | null>(null);
  const position = DRILL_STEPS.findIndex((step) => drill.steps[step].state === "sending");

  const stage = useRef<HTMLDivElement>(null);
  const previewed = useRef(false);
  const { phase, run } = drill;
  useEffect(() => {
    const element = stage.current;
    if (!preview || previewed.current || !element || phase !== "idle") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || previewed.current) return;
        previewed.current = true;
        seen.disconnect();
        run("recorded");
      },
      { threshold: 0.6 },
    );
    seen.observe(element);
    return () => seen.disconnect();
  }, [preview, phase, run]);

  let line: string;
  if (running)
    line =
      drill.source === "live"
        ? `Step ${Math.max(position, 0) + 1} of 4, mined on Aevum as you watch.`
        : `Replaying the run recorded on ${recordedOn}.`;
  else if (drill.phase === "error") line = drill.error ?? "The drill stopped.";
  else if (drill.phase === "done")
    line =
      drill.source === "live"
        ? "Done. Four transactions, each linked below."
        : `That was the run recorded on ${recordedOn}. Each transaction is linked below.`;
  else if (status === undefined) line = "Checking whether the live relayer is available.";
  else if (live && busyElsewhere) line = "Another visitor is running the drill right now. It takes about fifteen seconds.";
  else if (live && drill.balances && drill.balances.wallet === 0n && drill.balances.attacker > 0n)
    line =
      "As the last run left them: the wallet is empty and the attacker holds its money. A new run first hands it back, then plays out live on Aevum.";
  else if (live) line = "Live on Aevum testnet: four transactions, about fifteen seconds, gas paid by this site.";
  else line = `The live relayer is not available here, so the run recorded on ${recordedOn} is shown.`;

  return (
    <div className={styles.drill}>
      {/* The chart is what is watched for the preview: the whole drill is taller than a phone's screen. */}
      <div ref={stage}>
        <DrillChart balances={drill.balances} stake={drill.stake} steps={drill.steps} narrow={narrow} focus={focus} onFocus={setFocus} />
      </div>

      <div className={styles.controls}>
        <button
          type="button"
          className="btn primary"
          disabled={!live || busyElsewhere || running}
          data-busy={running && drill.source === "live"}
          onClick={() => drill.run("live")}
        >
          {drill.phase === "done" && drill.source === "live" ? "Run it again" : "Run the drill live"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={running}
          data-busy={running && drill.source === "recorded"}
          onClick={() => drill.run("recorded")}
        >
          Replay the recorded run
        </button>
        <p className={styles.status} role="status" data-tone={drill.phase === "error" ? "error" : undefined}>
          {line}
        </p>
      </div>

      <div className="scroll-x">
        <table className={`table ${styles.log}`}>
          <caption className="sr-only">The drill, step by step</caption>
          <thead>
            <tr>
              <th scope="col">Step</th>
              <th scope="col">Result</th>
              <th scope="col" className="num">
                Gas
              </th>
              <th scope="col">Transaction</th>
            </tr>
          </thead>
          <tbody>
            {DRILL_STEPS.map((step) => {
              const view = drill.steps[step];
              const result = outcome(step, view);
              return (
                <tr
                  key={step}
                  data-state={view.state}
                  data-lit={focus === step}
                  onPointerEnter={() => setFocus(step)}
                  onPointerLeave={() => setFocus(null)}
                >
                  <th scope="row">{STEP_NAMES[step]}</th>
                  <td>
                    <span className={styles.result}>
                      <StateGlyph kind={result.glyph} />
                      {result.text}
                    </span>
                  </td>
                  <td className="num figure">{view.receipt ? integer(view.receipt.gasUsed) : ""}</td>
                  <td>{view.receipt ? <TxLink hash={view.receipt.hash} /> : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
