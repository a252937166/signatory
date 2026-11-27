"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Address, Hex } from "viem";
import type { DrillBalances, DrillEvent, DrillReceipt, DrillStepId } from "@signatory/core";
import { streamDrill, type DrillStreamEvent } from "@/lib/api";
import { balanceOf } from "@/lib/operations";
import { recordedDrill } from "@/lib/record";

export const DRILL_STEPS: DrillStepId[] = ["reset", "drain", "forge", "pay"];

export interface StepView {
  state: "waiting" | "sending" | "success" | "reverted" | "skipped";
  receipt?: DrillReceipt;
  note?: string;
  amount?: bigint;
  reference?: Hex;
}

export interface DrillParties {
  wallet: Address;
  account: Address;
  attacker: Address;
}

export interface DrillView {
  phase: "idle" | "running" | "done" | "error";
  /** Whether the steps on screen are being mined now or replayed from the recording. */
  source: "live" | "recorded" | null;
  balances: DrillBalances | null;
  /** Balances when the current run began, so the chart can show what was at stake. */
  stake: bigint | null;
  steps: Record<DrillStepId, StepView>;
  error: string | null;
  run: (source: "live" | "recorded") => void;
}

const blank = (): Record<DrillStepId, StepView> => ({
  reset: { state: "waiting" },
  drain: { state: "waiting" },
  forge: { state: "waiting" },
  pay: { state: "waiting" },
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The recording, paced so that each step can be read as it lands. */
async function* replay(): AsyncGenerator<DrillEvent> {
  for (const event of recordedDrill.events) {
    await pause(event.type === "sending" ? 500 : event.type === "step" ? 1100 : 300);
    yield event;
  }
}

/** Runs the Q-Day drill, live through the server or from the recording, and tracks what the chart shows. */
export function useDrill(parties: DrillParties): DrillView {
  const [phase, setPhase] = useState<DrillView["phase"]>("idle");
  const [source, setSource] = useState<DrillView["source"]>(null);
  const [balances, setBalances] = useState<DrillBalances | null>(null);
  const [stake, setStake] = useState<bigint | null>(null);
  const [steps, setSteps] = useState(blank);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const readChain = useCallback(async () => {
    try {
      const [wallet, account, attacker] = await Promise.all([
        balanceOf(parties.wallet),
        balanceOf(parties.account),
        balanceOf(parties.attacker),
      ]);
      if (!running.current) setBalances({ wallet, account, attacker });
    } catch {
      // The chart keeps what it has; the record below does not depend on this read.
    }
  }, [parties.wallet, parties.account, parties.attacker]);

  useEffect(() => {
    void readChain();
  }, [readChain]);

  const apply = useCallback((event: DrillStreamEvent) => {
    if (event.type === "error") throw new Error(event.message);
    if (event.type === "start") {
      setBalances(event.balances);
      setStake(event.balances.account);
    } else if (event.type === "sending") {
      setSteps((current) => ({ ...current, [event.step]: { state: "sending" } }));
    } else if (event.type === "step") {
      setBalances(event.balances);
      setSteps((current) => ({
        ...current,
        [event.step]: { state: event.outcome, receipt: event.receipt, note: event.note, amount: event.amount, reference: event.reference },
      }));
    } else if (event.type === "done") {
      setBalances(event.balances);
    }
  }, []);

  const run = useCallback(
    (from: "live" | "recorded") => {
      if (running.current) return;
      running.current = true;
      setPhase("running");
      setSource(from);
      setError(null);
      setSteps(blank());
      void (async () => {
        try {
          for await (const event of from === "live" ? streamDrill() : replay()) apply(event);
          setPhase("done");
        } catch (problem) {
          setError(problem instanceof Error ? problem.message : "The drill stopped.");
          setPhase("error");
        } finally {
          running.current = false;
          if (from === "live") void readChain();
        }
      })();
    },
    [apply, readChain],
  );

  return { phase, source, balances, stake, steps, error, run };
}
