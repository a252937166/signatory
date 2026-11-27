"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Address } from "viem";
import { refText, type RunLineView, type RunView } from "@signatory/core";
import { StateGlyph, type StateKind } from "@/components/atlas/Glyphs";
import { TxLink } from "@/components/atlas/TxLink";
import { Token } from "@/components/platform/Marks";
import { client, deployment } from "@/lib/chain";
import { amount, integer, money, relative, shortAddress, utc, utcShort } from "@/lib/format";
import styles from "./Console.module.css";

/**
 * A line's state as the table says it. "Paid" is said only once tUSD8's own record of the transfer
 * has been found, and "Canceled" only once its record of a cancellation has: either one uses up
 * the authorization, so a used one alone is only "closed" until the record is read.
 */
const STATE: Record<RunLineView["status"], { glyph: StateKind; label: string; title?: string }> = {
  paid: { glyph: "done", label: "Paid" },
  canceled: { glyph: "none", label: "Canceled", title: "The authorization was canceled on tUSD8, so this line can never be paid." },
  closed: {
    glyph: "working",
    label: "Closed",
    title: "tUSD8 will not accept this authorization again. Reading from Aevum whether it was paid or canceled.",
  },
  payable: { glyph: "open", label: "Approved" },
  scheduled: { glyph: "scheduled", label: "Not due yet" },
  stopped: { glyph: "refused", label: "Stopped" },
  expired: { glyph: "none", label: "Expired" },
};

export function payeeOf(line: RunLineView, names: Record<string, string>): { name: string; route: string } {
  const known = names[line.ref.toLowerCase()];
  if (line.pull && line.to.toLowerCase() === deployment.checkout.toLowerCase())
    return { name: known ?? "Order", route: "through Checkout" };
  if (line.to.toLowerCase() === deployment.merchant.toLowerCase()) return { name: known ?? "Demo merchant", route: "direct" };
  return { name: known ?? shortAddress(line.to), route: "direct" };
}

/**
 * A run drawn as a constellation: the approval is the ringed star, each line is a star whose
 * size is its amount and whose ring is its state. This is the console's one borrowing from the
 * atlas; everything around it is an ordinary table.
 */
function Constellation({ run, lit, onLit }: { run: RunView; lit: number | null; onLit: (index: number | null) => void }) {
  const width = 560;
  const height = 132;
  const origin: [number, number] = [38, height / 2];
  const largest = run.lines.reduce((max, line) => (line.value > max ? line.value : max), 1n);
  // The last star keeps its own radius and a stop ring inside the drawing.
  const span = width - 150 - 22;
  const points = run.lines.map((line, n) => {
    const x = 150 + (run.lines.length === 1 ? span / 2 : (span * n) / (run.lines.length - 1));
    // The vertical offset comes from the line's own digest, so a run always draws the same way.
    const lift = (parseInt(line.digest.slice(2, 6), 16) / 0xffff - 0.5) * (height - 64);
    const r = 3.2 + 8.5 * Math.sqrt(Number(line.value) / Number(largest));
    return { line, x, y: height / 2 + lift, r };
  });
  return (
    <svg
      className={styles.constellation}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Run of ${run.lines.length} lines: ${run.lines.filter((l) => l.status === "paid").length} paid.`}
    >
      {points.map(({ line, x, y }, n) => (
        <line
          key={`l${line.index}`}
          x1={origin[0]}
          y1={origin[1]}
          x2={x}
          y2={y}
          data-status={line.status}
          data-lit={lit === line.index}
          style={{ "--n": n } as CSSProperties}
        />
      ))}
      <circle cx={origin[0]} cy={origin[1]} r={7} data-role="approval" />
      <circle cx={origin[0]} cy={origin[1]} r={13} data-role="approval-ring" pathLength={1} />
      {points.map(({ line, x, y, r }, n) => (
        <g
          key={`p${line.index}`}
          data-status={line.status}
          data-lit={lit === line.index}
          style={{ "--n": n } as CSSProperties}
          onPointerEnter={() => onLit(line.index)}
          onPointerLeave={() => onLit(null)}
        >
          {/* The star answers to the pointer over a wider disc than it is drawn at. */}
          <circle cx={x} cy={y} r={Math.max(r + 8, 16)} data-role="reach" />
          <circle cx={x} cy={y} r={r} data-role="body" />
          {line.status === "stopped" && <circle cx={x} cy={y} r={r + 5} data-role="stop" pathLength={1} />}
          <circle cx={x} cy={y} r={r + 4} data-role="lit" />
        </g>
      ))}
    </svg>
  );
}

export function RunCard({
  run,
  account,
  now,
  names,
  busy,
  outstanding,
  frozen,
  fresh,
  onSettle,
  onStop,
}: {
  run: RunView;
  account: Address;
  now: number;
  names: Record<string, string>;
  busy: string | null;
  /** Actions whose transaction is out: their buttons wait for it instead of sending again. */
  outstanding: ReadonlySet<string>;
  /** Approved while this page was open: the run is plotted as it arrives. */
  fresh: boolean;
  /** A frozen account answers no to the token, so nothing can settle until the freeze is lifted. */
  frozen: boolean;
  onSettle: (run: RunView, index: number) => void;
  onStop: (run: RunView, index: number) => void;
}) {
  const [gas, setGas] = useState<bigint | null>(null);
  useEffect(() => {
    if (!run.approvalTx) return;
    let alive = true;
    client
      .getTransactionReceipt({ hash: run.approvalTx })
      .then((receipt) => alive && setGas(receipt.gasUsed))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [run.approvalTx]);

  // The line the pointer is on, as a star or as a row: each lights the other.
  const [lit, setLit] = useState<number | null>(null);
  // Lines whose state has just changed are marked for a moment, so the change is seen where it happened.
  const known = useRef<Map<string, string>>(new Map());
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const states = run.lines.map((line) => `${line.digest}:${line.status}`).join(",");
  useEffect(() => {
    const moved = run.lines.filter((line) => known.current.has(line.digest) && known.current.get(line.digest) !== line.status);
    for (const line of run.lines) known.current.set(line.digest, line.status);
    if (moved.length === 0) return;
    setChanged(new Set(moved.map((line) => line.digest)));
    const timer = window.setTimeout(() => setChanged(new Set()), 1_800);
    return () => window.clearTimeout(timer);
    // `states` stands for the lines: it changes exactly when one of their states does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states]);

  const paid = run.lines.filter((line) => line.status === "paid");
  const paidTotal = paid.reduce((sum, line) => sum + line.value, 0n);
  const canceled = run.lines.filter((line) => line.status === "canceled").length;
  // Lines that could still settle; a freeze only matters to a run that has some.
  const open = !run.stopped && run.lines.some((line) => line.status === "payable" || line.status === "scheduled");
  const title = refText(run.memo) ?? `Run ${run.root.slice(0, 10)}`;

  return (
    <article className={styles.run} aria-label={title} data-fresh={fresh}>
      <header className={styles.runHead}>
        <div>
          <h3 className="name heading">{title}</h3>
          <p className={styles.runMeta}>
            Approved {utc(run.approvedAt)} with one signature
            {run.approvalTx && (
              <>
                , <TxLink hash={run.approvalTx} />
              </>
            )}
            {gas !== null && <>, {integer(gas)} gas</>}. Paid {money(paidTotal)} of {money(run.total)} <Token quiet />, {paid.length} of{" "}
            {run.lines.length} lines{canceled > 0 && <>; {canceled === 1 ? "one was" : `${canceled} were`} canceled on tUSD8</>}.
            {run.stopped && <strong className="signal"> This run was stopped.</strong>}
            {frozen && open && <strong className="signal"> Frozen: nothing settles until the account key lifts the freeze.</strong>}
          </p>
        </div>
        <Constellation run={run} lit={lit} onLit={setLit} />
      </header>
      <div className="scroll-x">
        <table className={`table ${styles.lines}`}>
          <thead>
            <tr>
              <th scope="col">Reference</th>
              <th scope="col">Payee</th>
              <th scope="col">Payable</th>
              <th scope="col" className="num">
                <Token quiet />
              </th>
              <th scope="col">State</th>
              <th scope="col" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {run.lines.map((line) => {
              const payee = payeeOf(line, names);
              const state = STATE[line.status];
              const settleId = `settle:${line.digest}`;
              const stopId = `stop:${line.digest}`;
              const due = Number(line.validAfter);
              const invoice = line.invoice;
              return (
                <tr
                  key={line.digest}
                  data-status={line.status}
                  data-lit={lit === line.index}
                  data-changed={changed.has(line.digest)}
                  onPointerEnter={() => setLit(line.index)}
                  onPointerLeave={() => setLit(null)}
                >
                  <td className="figure">{invoice}</td>
                  <td className={styles.payee}>
                    {payee.name} <span className="muted">{payee.route}</span>
                  </td>
                  <td>
                    {/* A line still waiting counts down, a line that has come due says so, and the rest keep the time they were written for. */}
                    {due === 0 ? (
                      "at once"
                    ) : line.status === "scheduled" ? (
                      relative(due, now)
                    ) : line.status === "payable" ? (
                      <span title={`Payable since ${utc(due)}`}>now</span>
                    ) : (
                      <span title={utc(due)}>{utcShort(due)}</span>
                    )}
                  </td>
                  <td className="num">
                    {amount(line.value)}
                    <span className={styles.rowUnit}>
                      {" "}
                      <Token quiet />
                    </span>
                  </td>
                  <td>
                    <span className={styles.state} data-status={line.status} title={state.title}>
                      <StateGlyph kind={state.glyph} />
                      {state.label}
                    </span>
                  </td>
                  <td className={styles.rowActions}>
                    {line.status === "payable" &&
                      (outstanding.has(settleId) && busy !== settleId ? (
                        <span className={styles.rowPending}>Payment pending</span>
                      ) : (
                        <button
                          type="button"
                          className="btn small primary"
                          aria-label={`Settle invoice ${invoice}`}
                          disabled={busy !== null || frozen}
                          data-busy={busy === settleId}
                          onClick={() => onSettle(run, line.index)}
                        >
                          Settle
                        </button>
                      ))}
                    {(line.status === "payable" || line.status === "scheduled") &&
                      (outstanding.has(stopId) && busy !== stopId ? (
                        <span className={styles.rowPending}>Stop pending</span>
                      ) : (
                        <button
                          type="button"
                          className="btn small danger"
                          aria-label={`Stop invoice ${invoice}`}
                          disabled={busy !== null}
                          data-busy={busy === stopId}
                          onClick={() => onStop(run, line.index)}
                        >
                          Stop
                        </button>
                      ))}
                    {line.use && (
                      <span className={styles.rowLink}>
                        <TxLink
                          hash={line.use.tx}
                          label={line.use.kind === "paid" ? "Receipt" : "Cancellation"}
                          voice="text"
                          name={`${line.use.kind === "paid" ? "Receipt" : "Cancellation"} for invoice ${invoice}`}
                        />
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={styles.runFoot}>
        Payer <span className="figure">{account}</span>. Settling needs no signature: the approval above already covers each line, and
        anyone may submit it.
      </p>
    </article>
  );
}
