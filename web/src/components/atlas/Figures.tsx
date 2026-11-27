"use client";

import { useState, type CSSProperties } from "react";
import { refText } from "@signatory/core";
import { Token, Usd8Image } from "@/components/platform/Marks";
import { integer } from "@/lib/format";
import { usePlot, useTween } from "@/lib/motion";
import type { EvidenceStep } from "@/lib/record";
import styles from "./Figures.module.css";

/** A custom property for a figure's timing, typed for `style`. */
const timing = (values: Record<string, string | number>) => values as CSSProperties;

/** Seconds between one call and the next when the call path plays. */
const CALL = 0.65;

/**
 * Plate III: how a payment is decided. Four objects and the order in which they speak.
 * The numbering is the call order, which is the thing being explained, so when the plate comes
 * into view the calls are made in that order: a signal travels from the key to the verifier, the
 * verifier is ringed, and the answer is drawn back to the token.
 */
export function CallPath() {
  const { ref, plot, replay } = usePlot<SVGSVGElement>();
  const objects = [
    { x: 80, name: "The key", note: "on the payer’s device", r: 5 },
    // The token is drawn as its own mark, 24 units across, where the others are stars.
    { x: 360, name: "tUSD8", note: "the token, unmodified", r: 12, token: true },
    { x: 640, name: "The account", note: "holds the public key", r: 8 },
    { x: 920, name: "The verifier", note: "FIPS 204, on-chain", r: 11 },
  ];
  const steps = [
    { from: 0, to: 1, label: "1  a payment, signed" },
    { from: 1, to: 2, label: "2  is this authorized?" },
    { from: 2, to: 3, label: "3  key, signature, message" },
  ];
  const line = 112;
  return (
    <div className={styles.path}>
      <ol className={styles.pathList}>
        <li>
          <p>
            <span className="name">The key</span> signs a payment on the payer&rsquo;s device, and anyone sends it to tUSD8.
          </p>
        </li>
        <li>
          <p>
            <span className="name">
              <Token quiet />
            </span>
            , unmodified, asks the account whether this is authorized.
          </p>
        </li>
        <li>
          <p>
            <span className="name">The account</span> hands its public key, the signature and the message to the verifier.
          </p>
        </li>
        <li>
          <p>
            <span className="name">The verifier</span> answers yes. tUSD8 moves the money and burns the nonce.
          </p>
        </li>
      </ol>
      <svg
        ref={ref}
        data-plot={plot}
        className={`${styles.figure} ${styles.pathChart}`}
        viewBox="0 0 1000 268"
        role="img"
        aria-labelledby="callpath-title callpath-desc"
      >
        <title id="callpath-title">How a payment is decided</title>
        <desc id="callpath-desc">
          The key signs a payment and sends it to tUSD8. tUSD8 asks the account whether it is authorized. The account hands the public key,
          the signature and the message to the verifier. The verifier answers yes, the account answers yes, and tUSD8 moves the money.
        </desc>
        {steps.map((step, n) => {
          const a = objects[step.from]!;
          const b = objects[step.to]!;
          return (
            <g key={step.label} className={styles.call} style={timing({ "--at": `${0.15 + n * CALL}s` })}>
              <line className={styles.link} x1={a.x + a.r + 10} y1={line} x2={b.x - b.r - 12} y2={line} />
              <path className={`${styles.arrow} ${styles.late}`} d="M-8 -4 L0 0 L-8 4" transform={`translate(${b.x - b.r - 12} ${line})`} />
              <text className={`${styles.linkLabel} ${styles.late}`} x={(a.x + b.x) / 2} y={line + 26} textAnchor="middle">
                <tspan className={styles.order}>{step.label.slice(0, 1)}</tspan>
                {step.label.slice(1)}
              </text>
            </g>
          );
        })}
        <path
          className={styles.answer}
          pathLength={1}
          d={`M ${objects[3]!.x} ${line + 24} C ${objects[3]!.x} ${line + 120}, ${objects[1]!.x} ${line + 120}, ${objects[1]!.x} ${line + 22}`}
        />
        <path className={`${styles.arrow} ${styles.answered}`} d="M-4 8 L0 0 L4 8" transform={`translate(${objects[1]!.x} ${line + 20})`} />
        <text className={`${styles.linkLabel} ${styles.answered}`} x={640} y={line + 122} textAnchor="middle">
          <tspan className={styles.order}>4</tspan> yes: tUSD8 moves the money and burns the nonce
        </text>
        {objects.map((object) => (
          <g key={object.name}>
            {object.token ? (
              <Usd8Image cx={object.x} cy={line} size={object.r * 2} />
            ) : (
              <circle className={styles.star} cx={object.x} cy={line} r={object.r} />
            )}
            {object.name === "The verifier" && (
              <circle className={`${styles.ring} ${styles.verified}`} cx={object.x} cy={line} r={object.r + 8} pathLength={1} />
            )}
            <text className={styles.objectName} x={object.x} y={38} textAnchor="middle">
              {object.name}
            </text>
            <text className={styles.objectNote} x={object.x} y={58} textAnchor="middle">
              {object.note}
            </text>
          </g>
        ))}
        {/* What is carried from the key to the verifier: it is only drawn while the calls play. */}
        <circle className={styles.carried} cx={objects[0]!.x} cy={line} r={3.6} />
      </svg>
      <button type="button" className={styles.replay} onClick={replay}>
        Play the calls again
      </button>
    </div>
  );
}

const CHECK = 3_907_037; // one bill paid on its own (evidence step 3)
const APPROVE_96 = 4_852_039; // one run of 96 bills approved (drill set-up)
const SETTLE = 198_409; // one bill of that run settled through Checkout

/** Gas drawn as magnitude: the area of a disc is the gas a transaction used. */
function gasRadius(gas: number): number {
  return 8.6 * Math.sqrt(gas / CHECK);
}

type Reading = { side: "each" | "run"; bill: number } | { side: "run"; bill: "approval" } | null;

/**
 * Plate IV: the same 96 bills paid two ways. Every disc is one transaction and its area is the
 * gas it uses, measured on Aevum. Both drawings share one scale, and the approval sits beside the
 * grid, never on it: 96 settlements and one approval are 97 discs.
 *
 * When the plate comes into view the transactions are plotted one after another and the gas they
 * add up to is counted beside them. Pointing at a disc reads it.
 */
export function RunMagnitudes() {
  const { ref, plot } = usePlot<HTMLDivElement>();
  const [reading, setReading] = useState<Reading>(null);
  const columns = 12;
  const cell = 23;
  const grid = Array.from({ length: 96 }, (_, n) => [(n % columns) * cell + cell / 2, Math.floor(n / columns) * cell + cell / 2] as const);
  const gridWidth = columns * cell;
  const height = 8 * cell;
  const width = gridWidth + 40;
  const approval = [gridWidth + 20, height / 2] as const;
  const counting = { duration: 1300, immediate: plot !== "run" };
  const each = useTween(plot === "wait" ? 0 : 96 * CHECK, counting);
  const run = useTween(plot === "wait" ? 0 : APPROVE_96 + 96 * SETTLE, counting);
  const millions = (gas: number) => `${Math.round(gas / 1e6)} million gas`;
  const lit = (side: "each" | "run") => (reading && reading.side === side && reading.bill !== "approval" ? grid[reading.bill] : null);

  return (
    <div ref={ref} data-plot={plot} className={styles.pair} onPointerLeave={() => setReading(null)}>
      <figure>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="96 discs of equal size: 96 payments, each with its own signature check."
        >
          {grid.map(([x, y], n) => (
            <circle
              key={n}
              className={`${styles.star} ${styles.plotted}`}
              style={timing({ "--n": n })}
              cx={x}
              cy={y}
              r={gasRadius(CHECK)}
            />
          ))}
          {lit("each") && <circle className={styles.lit} cx={lit("each")![0]} cy={lit("each")![1]} r={gasRadius(CHECK) + 2.6} />}
          {grid.map(([x, y], n) => (
            <rect
              key={n}
              className={styles.hit}
              x={x - cell / 2}
              y={y - cell / 2}
              width={cell}
              height={cell}
              onPointerEnter={() => setReading({ side: "each", bill: n })}
              onPointerDown={() => setReading({ side: "each", bill: n })}
            />
          ))}
        </svg>
        <figcaption>
          <span className="name">One signature for each bill.</span> 96 transactions, each carrying a check: {millions(each)}.
        </figcaption>
      </figure>
      <figure>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="96 small discs and one large ringed disc beside them: 96 small settlements, and the one approval that carries the signature check."
        >
          <circle className={`${styles.star} ${styles.plotted}`} cx={approval[0]} cy={approval[1]} r={gasRadius(APPROVE_96)} />
          <circle
            className={`${styles.ring} ${styles.drawn}`}
            style={timing({ "--at": "0.2s" })}
            cx={approval[0]}
            cy={approval[1]}
            r={gasRadius(APPROVE_96) + 6}
            pathLength={1}
          />
          {grid.map(([x, y], n) => (
            <circle
              key={n}
              className={`${styles.star} ${styles.plotted}`}
              style={timing({ "--n": n, "--lead": "0.45s" })}
              cx={x}
              cy={y}
              r={gasRadius(SETTLE)}
            />
          ))}
          {lit("run") && <circle className={styles.lit} cx={lit("run")![0]} cy={lit("run")![1]} r={gasRadius(SETTLE) + 4} />}
          {grid.map(([x, y], n) => (
            <rect
              key={n}
              className={styles.hit}
              x={x - cell / 2}
              y={y - cell / 2}
              width={cell}
              height={cell}
              onPointerEnter={() => setReading({ side: "run", bill: n })}
              onPointerDown={() => setReading({ side: "run", bill: n })}
            />
          ))}
          <rect
            className={styles.hit}
            x={gridWidth + 1}
            y={height / 2 - 20}
            width={38}
            height={40}
            onPointerEnter={() => setReading({ side: "run", bill: "approval" })}
            onPointerDown={() => setReading({ side: "run", bill: "approval" })}
          />
        </svg>
        <figcaption>
          <span className="name">One signature for the run.</span> One approval, ringed, then 96 small settlements: {millions(run)}.
        </figcaption>
      </figure>
      <p className={styles.reading} data-on={reading !== null}>
        {reading === null
          ? "Point at a disc, or touch one, to read it."
          : reading.bill === "approval"
            ? `The approval: one signature check for all 96 bills, ${integer(APPROVE_96)} gas.`
            : reading.side === "each"
              ? `Bill ${reading.bill + 1} of 96, paid on its own: ${integer(CHECK)} gas, nearly all of it the signature check.`
              : `Bill ${reading.bill + 1} of 96, settled from the approved run: ${integer(SETTLE)} gas, with no signature check.`}
      </p>
    </div>
  );
}

/**
 * Plate VI: the recorded run as a chart. Each transaction is a point; its height and size are
 * the gas it used, on a logarithmic scale; a red ring marks a transaction that was sent to fail
 * and failed.
 *
 * It is drawn three times and one drawing is shown. A chart scaled down to a phone would carry
 * lettering three pixels high, so each range of screen widths gets a drawing made for it: closer
 * points and smaller discs, the same lettering size. `width` is the wide drawing's own width;
 * pass the width of the column it sits in, so that it too is shown at life size.
 *
 * When it comes into view the transactions are plotted in the order they were sent. Pointing at
 * one reads it out underneath, with a link to its entry in the record.
 */
export function RecordChart({ steps, width = 1000 }: { steps: EvidenceStep[]; width?: number }) {
  const { ref, plot } = usePlot<HTMLDivElement>();
  const [at, setAt] = useState<number | null>(null);
  const mined = steps.filter((step) => step.tx);
  const chosen = at === null ? null : mined[at];
  return (
    <div ref={ref} data-plot={plot} className={styles.record}>
      <RecordPlot steps={mined} size="wide" width={width} at={at} onAt={setAt} />
      <RecordPlot steps={mined} size="medium" width={600} at={at} onAt={setAt} />
      <RecordPlot steps={mined} size="compact" width={360} at={at} onAt={setAt} />
      <p className={styles.reading} data-on={chosen !== null && chosen !== undefined}>
        {chosen && at !== null ? (
          <>
            <span className="figure">{String(at + 1).padStart(2, "0")}</span> {readable(chosen.title)}.{" "}
            {chosen.expected === "reverted" ? <span className="signal">Refused: {readable(chosen.reason ?? "reverted")}.</span> : "Mined."}{" "}
            <span className="figure">{integer(Number(chosen.tx!.gasUsed))} gas</span>.{" "}
            <a href={`/evidence#step-${at + 1}`}>Open it in the record</a>
          </>
        ) : (
          "Point at a transaction, or touch one, to read it."
        )}
      </p>
    </div>
  );
}

function RecordPlot({
  steps: mined,
  size,
  width,
  at,
  onAt,
}: {
  steps: EvidenceStep[];
  size: "wide" | "medium" | "compact";
  width: number;
  at: number | null;
  onAt: (n: number) => void;
}) {
  const compact = size === "compact";
  const wide = size === "wide";
  const height = wide ? 300 : compact ? 330 : 312;
  const left = wide ? 78 : compact ? 46 : 60;
  const right = wide ? 24 : compact ? 14 : 18;
  const top = wide ? 26 : 30;
  const bottom = wide ? 46 : compact ? 52 : 48;
  // Discs and their rings shrink with the spacing, so neighbours never touch.
  const disc = wide ? 8.6 : compact ? 5.6 : 7;
  const halo = wide ? 6 : compact ? 4 : 5;
  const ticks = [30_000, 100_000, 300_000, 1_000_000, 4_000_000];
  const y = (gas: number) => {
    const low = Math.log10(20_000);
    const high = Math.log10(6_000_000);
    return height - bottom - ((Math.log10(gas) - low) / (high - low)) * (height - top - bottom);
  };
  const pitch = (width - left - right) / (mined.length - 1);
  const x = (n: number) => left + pitch * n;
  const id = `record-${size}`;
  return (
    <svg
      className={`${styles.figure} ${styles[size]}`}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-labelledby={`${id}-title ${id}-desc`}
    >
      <title id={`${id}-title`}>The recorded run, transaction by transaction</title>
      <desc id={`${id}-desc`}>
        {mined.length} transactions in order. Three used about four million gas because they contain a signature check. The rest used
        between 25 thousand and 630 thousand. {mined.filter((s) => s.expected === "reverted").length} were sent to fail and failed.
      </desc>
      {ticks.map((tick) => (
        <g key={tick}>
          <line className={styles.grid} x1={left - 8} y1={y(tick)} x2={width - right} y2={y(tick)} />
          <text className={styles.axis} x={left - 14} y={y(tick) + 4} textAnchor="end">
            {tick >= 1e6 ? `${tick / 1e6}M` : `${tick / 1e3}k`}
          </text>
        </g>
      ))}
      <text className={styles.axisTitle} x={left - 14} y={top - 10} textAnchor="end">
        gas
      </text>
      {/* The transaction being read: a hairline through it. */}
      {at !== null && <line className={styles.cursor} x1={x(at)} y1={top - 6} x2={x(at)} y2={height - bottom + 6} />}
      {mined.map((step, n) => {
        const gas = Number(step.tx!.gasUsed);
        const refused = step.expected === "reverted";
        const r = Math.max(2.4, disc * Math.sqrt(gas / CHECK));
        const check = gas > 3_000_000;
        // Plotted in the order they were sent, each ring drawn just after its point.
        const pace = timing({ "--n": n, "--pace": "70ms", "--at": `${n * 0.07 + 0.16}s` });
        return (
          <g key={step.id}>
            <circle className={`${styles.star} ${styles.plotted}`} style={pace} cx={x(n)} cy={y(gas)} r={r} />
            {refused && (
              <circle className={`${styles.refused} ${styles.drawn}`} style={pace} cx={x(n)} cy={y(gas)} r={r + halo} pathLength={1} />
            )}
            {check && (
              <circle className={`${styles.ring} ${styles.drawn}`} style={pace} cx={x(n)} cy={y(gas)} r={r + halo} pathLength={1} />
            )}
            {/* Every transaction is numbered on a wide chart; a narrow one numbers every other, at the same size. */}
            {(!compact || n % 2 === 0 || n === at) && (
              <text className={styles.axis} data-on={n === at} x={x(n)} y={height - bottom + 22} textAnchor="middle">
                {n + 1}
              </text>
            )}
          </g>
        );
      })}
      <text className={styles.axisTitle} x={width - right} y={height - 8} textAnchor="end">
        transaction, in order
      </text>
      {mined.map((step, n) => (
        <rect
          key={step.id}
          className={styles.hit}
          x={x(n) - pitch / 2}
          y={top - 8}
          width={pitch}
          height={height - top - bottom + 34}
          onPointerEnter={() => onAt(n)}
          onPointerDown={() => onAt(n)}
        >
          <title>{`${n + 1}. ${readable(step.title)}`}</title>
        </rect>
      ))}
    </svg>
  );
}

/** Order ids are 32 bytes of text; show them as text. */
function readable(value: string): string {
  return value.replace(/0x[0-9a-fA-F]{64}/g, (hex) => refText(hex as `0x${string}`) ?? `${hex.slice(0, 10)}…`).replace(/'/g, "’");
}
