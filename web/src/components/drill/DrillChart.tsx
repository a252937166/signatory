import type { CSSProperties } from "react";
import type { DrillBalances, DrillStepId } from "@signatory/core";
import { Usd8Image } from "@/components/platform/Marks";
import { money } from "@/lib/format";
import type { StepView } from "./useDrill";
import styles from "./Drill.module.css";

type Place = { at: [number, number]; anchor: "start" | "middle" | "end" };

interface Layout {
  width: number;
  height: number;
  wallet: [number, number];
  account: [number, number];
  attacker: [number, number];
  checkout: [number, number];
  /** Largest radius a treasury is drawn at. */
  reach: number;
  /**
   * Fixed places for the flows' labels. The narrow chart stacks the four objects in two columns,
   * so its flows run straight down and across the middle; each label gets a place clear of them.
   */
  labels?: { taken: Place; refused: Place; paid: Place };
}

const WIDE: Layout = {
  width: 1000,
  height: 500,
  wallet: [205, 172],
  account: [690, 172],
  attacker: [448, 348],
  checkout: [884, 338],
  reach: 44,
};
const NARROW: Layout = {
  width: 400,
  height: 646,
  wallet: [104, 178],
  account: [296, 178],
  attacker: [104, 456],
  checkout: [296, 456],
  reach: 34,
  labels: {
    taken: { at: [118, 264], anchor: "start" },
    refused: { at: [226, 360], anchor: "start" },
    paid: { at: [306, 318], anchor: "start" },
  },
};

/** Radius for a balance: area in proportion to money, as magnitudes are drawn on a chart. */
function radius(balance: bigint, stake: bigint, reach: number): number {
  if (balance <= 0n || stake <= 0n) return 0;
  const share = Math.min(1.25, Number(balance) / Number(stake));
  return Math.max(4, reach * Math.sqrt(share));
}

/** The point on the circle around `to` that a line from `from` meets first. */
function edge(from: [number, number], to: [number, number], gap: number): [number, number] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy) || 1;
  return [to[0] - (dx / length) * gap, to[1] - (dy / length) * gap];
}

/*
 * A balance is lettered as its figure, the token's mark and the token's name, centred together.
 * A drawing cannot ask how wide its own lettering came out before it is drawn, so the widths are
 * the ones the faces set: lining figures in the serif at 27 units are 15.09 wide each and the
 * point 6.74, and "tUSD8" in the unit's small sans is 39.
 */
const COIN = 18;
const UNIT = 39;
const figureWidth = (figure: string) =>
  figure === "…" ? 20 : [...figure].reduce((width, character) => width + (/\d/.test(character) ? 15.09 : 6.74), 0);

function Treasury({
  at,
  r,
  name,
  note,
  amount,
  below,
  stacked,
  refused,
}: {
  at: [number, number];
  r: number;
  name: string;
  note: string;
  amount: bigint | null;
  /** All lettering under the star. */
  below?: boolean;
  /** All lettering above the star, balance included, when a flow leaves from underneath. */
  stacked?: boolean;
  refused?: boolean;
}) {
  const [x, y] = at;
  const empty = r === 0;
  const clear = Math.max(r, 12) + 16;
  const labelY = below ? y + clear + 22 : stacked ? y - clear - 62 : y - clear - 30;
  const amountY = below ? labelY + 50 : stacked ? y - clear - 12 : y + clear + 28;
  const figure = amount === null ? "…" : money(amount);
  const figureEnd = x - (figureWidth(figure) + 8 + COIN + 5 + UNIT) / 2 + figureWidth(figure);
  return (
    <g>
      {/* The empty ring lies under the disc, so a treasury that is filling covers it as it grows. */}
      <circle className={styles.hollow} cx={x} cy={y} r={11} data-on={empty} />
      <circle className={styles.body} cx={x} cy={y} r={empty ? 0 : r} />
      <circle className={styles.refusal} cx={x} cy={y} r={Math.max(r, 12) + 9} data-on={Boolean(refused)} pathLength={1} />
      <text className={styles.objectName} x={x} y={labelY} textAnchor="middle">
        {name}
      </text>
      <text className={styles.objectNote} x={x} y={labelY + 19} textAnchor="middle">
        {note}
      </text>
      <text className={styles.objectAmount} x={figureEnd} y={amountY} textAnchor="end">
        {figure}
      </text>
      {/* The mark stands on the figure's baseline, between the figure and the token's name. */}
      <Usd8Image cx={figureEnd + 8 + COIN / 2} cy={amountY - COIN / 2 + 1} size={COIN} />
      <text className={styles.unit} x={figureEnd + 8 + COIN + 5} y={amountY}>
        tUSD8
      </text>
    </g>
  );
}

function Flow({
  from,
  to,
  state,
  kind,
  step,
  focus,
  onFocus,
  label,
  labelOffset = [0, -10],
  place,
}: {
  from: [number, number];
  to: [number, number];
  state: StepView["state"];
  kind: "taken" | "refused" | "paid" | "returned";
  /** The step of the drill this line belongs to, and the step the pointer is on, here or in the log. */
  step: DrillStepId;
  focus: DrillStepId | null;
  onFocus: (step: DrillStepId | null) => void;
  label?: string;
  /** Where the label sits relative to the middle of the line, unless `place` fixes it. */
  labelOffset?: [number, number];
  place?: Place;
}) {
  if (state === "waiting" || state === "skipped") return null;
  const mid: [number, number] = place?.at ?? [(from[0] + to[0]) / 2 + labelOffset[0], (from[1] + to[1]) / 2 + labelOffset[1]];
  const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
  // What moves along the line once its transaction is mined: money, or a request that is refused.
  const journey = { "--dx": `${to[0] - from[0]}px`, "--dy": `${to[1] - from[1]}px` } as CSSProperties;
  return (
    <g
      className={styles.flow}
      data-kind={kind}
      data-state={state}
      data-lit={focus === step}
      data-dim={focus !== null && focus !== step}
      onPointerEnter={() => onFocus(step)}
      onPointerLeave={() => onFocus(null)}
    >
      <line className={styles.reach} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
      <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} pathLength={1} />
      {state !== "sending" && <circle className={styles.token} cx={from[0]} cy={from[1]} r={4.6} style={journey} />}
      {state !== "sending" && kind !== "refused" && (
        <path d="M-9 -4.5 L0 0 L-9 4.5" transform={`translate(${to[0]} ${to[1]}) rotate(${angle})`} />
      )}
      {label && state !== "sending" && (
        <text x={mid[0]} y={mid[1]} textAnchor={place?.anchor ?? "middle"}>
          {label}
        </text>
      )}
    </g>
  );
}

/**
 * The drill as a chart. Each treasury is a star whose area is its balance; each step is a line
 * drawn once its transaction is mined. A refused transfer stops at a ring around its target.
 */
export function DrillChart({
  balances,
  stake,
  steps,
  narrow,
  focus,
  onFocus,
}: {
  balances: DrillBalances | null;
  stake: bigint | null;
  steps: Record<DrillStepId, StepView>;
  narrow: boolean;
  /** The step the pointer is on, in the chart or in the log beside it; both light it. */
  focus: DrillStepId | null;
  onFocus: (step: DrillStepId | null) => void;
}) {
  const layout = narrow ? NARROW : WIDE;
  const scale = stake ?? (balances ? [balances.wallet, balances.account, balances.attacker].reduce((a, b) => (a > b ? a : b), 1n) : 1n);
  const rWallet = balances ? radius(balances.wallet, scale, layout.reach) : 0;
  const rAccount = balances ? radius(balances.account, scale, layout.reach) : 0;
  const rAttacker = balances ? radius(balances.attacker, scale, layout.reach) : 0;
  const reach = (r: number) => Math.max(r, 12) + 8;
  const refused = steps.forge.state === "reverted";

  return (
    <svg className={styles.chart} viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label={describe(balances, steps)}>
      <clipPath id="drill-frame">
        <rect x="0" y="0" width={layout.width} height={layout.height} />
      </clipPath>
      <g className={styles.graticule} aria-hidden="true" clipPath="url(#drill-frame)">
        {Array.from({ length: Math.ceil(layout.width / 125) + 4 }, (_, n) => (
          <line key={`a${n}`} x1={n * 125 - 180} y1={0} x2={n * 125 - 180 + layout.height * 0.36} y2={layout.height} />
        ))}
        {Array.from({ length: Math.ceil(layout.height / 94) + 1 }, (_, n) => (
          <line key={`b${n}`} x1={0} y1={n * 94 + 30} x2={layout.width} y2={n * 94 + 30 - layout.width * 0.035} />
        ))}
      </g>

      <Flow
        from={edge(layout.wallet, layout.attacker, reach(rAttacker))}
        to={edge(layout.attacker, layout.wallet, reach(rWallet))}
        state={steps.drain.state === "waiting" ? steps.reset.state : "waiting"}
        kind="returned"
        step="reset"
        focus={focus}
        onFocus={onFocus}
        label={steps.reset.amount ? `returns ${money(steps.reset.amount)}` : undefined}
        labelOffset={[84, 4]}
        place={layout.labels?.taken}
      />
      <Flow
        from={edge(layout.attacker, layout.wallet, reach(rWallet))}
        to={edge(layout.wallet, layout.attacker, reach(rAttacker))}
        state={steps.drain.state}
        kind="taken"
        step="drain"
        focus={focus}
        onFocus={onFocus}
        label={steps.drain.amount ? `takes ${money(steps.drain.amount)}` : undefined}
        labelOffset={[84, 4]}
        place={layout.labels?.taken}
      />
      <Flow
        from={edge(layout.account, layout.attacker, reach(rAttacker))}
        to={edge(layout.attacker, layout.account, Math.max(rAccount, 12) + 9)}
        state={steps.forge.state}
        kind="refused"
        step="forge"
        focus={focus}
        onFocus={onFocus}
        label={refused ? "refused" : undefined}
        labelOffset={[-52, -6]}
        place={layout.labels?.refused}
      />
      <Flow
        from={edge(layout.checkout, layout.account, reach(rAccount))}
        to={edge(layout.account, layout.checkout, 20)}
        state={steps.pay.state}
        kind="paid"
        step="pay"
        focus={focus}
        onFocus={onFocus}
        label={steps.pay.amount ? `pays ${money(steps.pay.amount)}` : undefined}
        labelOffset={[52, -8]}
        place={layout.labels?.paid}
      />

      <Treasury at={layout.wallet} r={rWallet} name="The wallet" note="one ECDSA key" amount={balances?.wallet ?? null} stacked={narrow} />
      <Treasury
        at={layout.account}
        r={rAccount}
        name="The account"
        note="one ML-DSA-65 key"
        amount={balances?.account ?? null}
        stacked={narrow}
        refused={refused}
      />
      <Treasury
        at={layout.attacker}
        r={rAttacker}
        name="The attacker"
        note={narrow ? "holds its key" : "holds the wallet’s key"}
        amount={balances?.attacker ?? null}
        below
      />
      <g>
        <circle className={styles.minor} cx={layout.checkout[0]} cy={layout.checkout[1]} r={5} />
        <text className={styles.objectName} x={layout.checkout[0]} y={layout.checkout[1] + 40} textAnchor="middle">
          Checkout
        </text>
        <text className={styles.objectNote} x={layout.checkout[0]} y={layout.checkout[1] + 59} textAnchor="middle">
          {narrow ? "organizers’ contract" : "the organizers’ contract"}
        </text>
      </g>
    </svg>
  );
}

function describe(balances: DrillBalances | null, steps: Record<DrillStepId, StepView>): string {
  if (!balances) return "Chart of the Q-Day drill: an ordinary wallet, a Signatory account, an attacker and the Checkout contract.";
  const parts = [
    `The wallet holds ${money(balances.wallet)} tUSD8, the account ${money(balances.account)}, the attacker ${money(balances.attacker)}.`,
  ];
  if (steps.drain.state === "success") parts.push("The attacker emptied the wallet.");
  if (steps.forge.state === "reverted") parts.push("The same transfer against the account was refused.");
  if (steps.pay.state === "success") parts.push("The account paid a bill through Checkout.");
  return parts.join(" ");
}
