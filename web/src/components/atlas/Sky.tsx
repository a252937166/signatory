"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cellOf, coordinatesOf, latticeFromSeed, magnitudeOf, nearestPoint, pointAt, pointsWithin, type Lattice } from "@/lib/lattice";
import styles from "./Sky.module.css";

interface SkyProps {
  /** A key hash. Its bytes set the lattice basis, so every key has its own sky. */
  seed: string;
  /** Where the key sits in the box, as fractions of its width and height. */
  anchor: { x: number; y: number };
  /** Pixels between neighbouring points along the first basis vector. */
  spacing?: number;
  /** Lettering shown beside the key. */
  children?: ReactNode;
  className?: string;
}

const RADII = [0.8, 1.3, 2.1, 3.2] as const;
const ALPHAS = [0.5, 0.74, 0.92, 1] as const;
/** Radius of the circle the field drifts along, and the seconds one turn takes. */
const DRIFT_RADIUS = 8;
const DRIFT_PERIOD = 150;
/**
 * How the plate is plotted when it arrives, in seconds: the rules are ruled outward from the key,
 * the points come out behind them (brightest first), then the neatline is lettered.
 */
const RULING = 1.0;
const WAVE = 0.85;
const MAGNITUDE_LAG = 0.09;
const COMING_OUT = 0.45;
const LETTERING_AT = 0.95;
/** Radius of the eyepiece around the pointer, inside which points are drawn larger. */
const LENS = 120;

type Box = readonly [x: number, y: number, width: number, height: number];

const unit = (value: number) => Math.min(1, Math.max(0, value));
/** Fast, then settling: the page's one easing, as a function. */
const settle = (value: number) => 1 - (1 - unit(value)) ** 3;

/** The first and last lines of 8Λ that cross a rectangle, for each of the two coordinates. */
function linesAcross(lattice: Lattice, width: number, height: number) {
  const corners = [
    coordinatesOf(lattice, 0, 0),
    coordinatesOf(lattice, width, 0),
    coordinatesOf(lattice, 0, height),
    coordinatesOf(lattice, width, height),
  ];
  const range = (index: 0 | 1) => {
    const values = corners.map((c) => c[index]);
    return [Math.floor(Math.min(...values) / 8) * 8, Math.ceil(Math.max(...values) / 8) * 8] as const;
  };
  return { i: range(0), j: range(1) };
}

/**
 * The lattice drawn as a sky, on canvas.
 *
 * Points sit exactly on a two-dimensional lattice. Their magnitudes say how many times both
 * coordinates divide by two, and the ruled lines are the lattice's own coordinate lines for 8Λ.
 *
 * The pointer is a measuring instrument. A circle around it grows until it touches a lattice
 * point, which is the nearest one; the reticle travels to that point and its cell (everything
 * nearer to it than to any other point) is outlined; points under the eyepiece are drawn larger.
 * That is the question an ML-DSA key hides, made easy by having only two dimensions.
 *
 * Lettering is given room, as on a printed chart. Elements marked `data-sky-quiet` inside the same
 * positioned parent dim the points around them. Elements marked `data-sky-clear` are left blank,
 * rules and points both, as the key's own label is: `data-sky-clear="row"` blanks the full width
 * of the plate at that height (a margin under the chart), and `"row-narrow"` does so only on a
 * narrow plate, where the legend moves into that margin.
 */
export function Sky({ seed, anchor, spacing = 30, children, className }: SkyProps) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = host.current;
    const cv = canvas.current;
    if (!box || !cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let lattice: Lattice = latticeFromSeed(seed, spacing, [0, 0]);
    let cell: Array<[number, number]> = [];
    let quiet: DOMRect[] = [];
    let clear: Box[] = [];
    let labelSize: readonly [number, number] | null = null;
    // Coordinate labels with a bright point beside them; these are set a little further from the
    // line so the two do not touch. Decided once per layout, on the field at rest, so a label
    // never jumps as the field drifts.
    let crowdedI = new Set<number>();
    let crowdedJ = new Set<number>();
    let ink = {
      star: "#f1eee4",
      rule: "#25365a",
      signal: "#f2573c",
      amber: "#e9a94c",
      faint: "#8b98b2",
      mono: "monospace",
    };
    // The instrument: where the pointer is, where the reticle has got to, and how far the
    // eyepiece has opened (it closes again when the pointer leaves).
    let pointer: { x: number; y: number } | null = null;
    let eyepiece: { x: number; y: number } | null = null;
    let aim: { x: number; y: number } | null = null;
    let open = 0;
    let visible = true;
    let frame = 0;
    const started = performance.now();
    let last = started;

    /** Where the line of constant i leaves through the top edge, and the line of constant j through the right. */
    const exitTop = (l: Lattice, i: number) => {
      const p = pointAt(l, i, 0);
      return p.x + ((10 - p.y) / l.b2[1]) * l.b2[0];
    };
    const exitRight = (l: Lattice, j: number) => {
      const p = pointAt(l, 0, j);
      return p.y + ((width - 10 - p.x) / l.b1[0]) * l.b1[1];
    };

    const measure = () => {
      const rect = box.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(width * ratio);
      cv.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const narrow = width < 720;
      // An element marked `data-sky-key` says where the key sits; otherwise the anchor fractions do.
      const spot = box.parentElement?.querySelector<HTMLElement>("[data-sky-key]")?.getBoundingClientRect();
      const origin: [number, number] = spot
        ? [spot.left - rect.left + spot.width / 2, spot.top - rect.top + spot.height / 2]
        : [width * anchor.x, height * anchor.y];
      lattice = latticeFromSeed(seed, narrow ? spacing * 0.8 : spacing, origin);
      cell = cellOf(lattice);
      const css = getComputedStyle(box);
      const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
      ink = {
        star: read("--star", ink.star),
        rule: read("--rule", ink.rule),
        signal: read("--signal", ink.signal),
        amber: read("--amber", ink.amber),
        faint: read("--text-3", ink.faint),
        mono: css.fontFamily,
      };
      const local = (element: Element) => {
        const r = element.getBoundingClientRect();
        return new DOMRect(r.left - rect.left, r.top - rect.top, r.width, r.height);
      };
      quiet = Array.from(box.parentElement?.querySelectorAll("[data-sky-quiet]") ?? []).map(local);
      clear = Array.from(box.parentElement?.querySelectorAll("[data-sky-clear]") ?? []).flatMap((element): Box[] => {
        const mode = element.getAttribute("data-sky-clear");
        if (mode === "row-narrow" && !narrow) return [];
        const r = local(element);
        return mode ? [[-1, r.top - 5, width + 2, r.height + 10]] : [[r.left - 6, r.top - 5, r.width + 12, r.height + 10]];
      });
      // The key's own lettering clears the points beneath it as well.
      labelSize = label.current && label.current.offsetWidth > 0 ? [label.current.offsetWidth, label.current.offsetHeight] : null;
      if (labelSize) quiet.push(new DOMRect(origin[0] + 26, origin[1] - 20, labelSize[0] + 10, labelSize[1] + 12));

      const bright = pointsWithin(lattice, width, height, 24).filter((p) => magnitudeOf(p.i, p.j) >= 2);
      const reach = DRIFT_RADIUS + 4;
      const beside = (x0: number, y0: number, x1: number, y1: number) =>
        bright.some((p) => p.x > x0 - reach && p.x < x1 + reach && p.y > y0 - reach && p.y < y1 + reach);
      const lines = linesAcross(lattice, width, height);
      crowdedI = new Set();
      crowdedJ = new Set();
      for (let i = lines.i[0] - 8; i <= lines.i[1] + 8; i += 8) {
        const x = exitTop(lattice, i);
        if (beside(x, 9, x + 20, 21)) crowdedI.add(i);
      }
      for (let j = lines.j[0] - 8; j <= lines.j[1] + 8; j += 8) {
        const y = exitRight(lattice, j);
        if (beside(width - 62, y - 12, width - 10, y)) crowdedJ.add(j);
      }
    };

    /** 1 in the open sky, falling towards 0.14 under lettering, with a soft edge. */
    const presence = (x: number, y: number) => {
      let value = 1;
      for (const r of quiet) {
        const dx = Math.max(r.left - x, 0, x - r.right);
        const dy = Math.max(r.top - y, 0, y - r.bottom);
        const distance = Math.hypot(dx, dy);
        const local = distance >= 56 ? 1 : 0.14 + 0.86 * (distance / 56) ** 2;
        if (local < value) value = local;
      }
      return value;
    };

    const draw = (now: number) => {
      // Seconds into the plate's life. With reduced motion the plate is simply there.
      const t = still ? 1e3 : (now - started) / 1000;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      // Sidereal drift. The field moves at constant speed along a small circle, as stars turn about
      // the pole, and never reverses. A straight course would carry the key, which is a lattice
      // point like any other, off the plate.
      const turn = (t / DRIFT_PERIOD) * Math.PI * 2;
      const dx = still ? 0 : DRIFT_RADIUS * (Math.cos(turn) - 1);
      const dy = still ? 0 : DRIFT_RADIUS * Math.sin(turn);
      const moved: Lattice = { ...lattice, origin: [lattice.origin[0] + dx, lattice.origin[1] + dy] };
      const key = pointAt(moved, 0, 0);
      // The furthest corner of the plate from the key: how far the plotting has to travel.
      const reach = Math.hypot(Math.max(key.x, width - key.x), Math.max(key.y, height - key.y)) + 24;

      ctx.clearRect(0, 0, width, height);

      const lines = linesAcross(moved, width, height);
      const [iMin, iMax] = lines.i;
      const [jMin, jMax] = lines.j;
      const holes: Box[] = labelSize ? [...clear, [key.x + 21, key.y - 19, labelSize[0] + 16, labelSize[1] + 10]] : clear;
      const blank = (px: number, py: number) => holes.some(([x, y, w, h]) => px >= x && px <= x + w && py >= y && py <= y + h);

      // The coordinates beside the neatline: i along the top, j down the right-hand side. They are
      // laid out first, because each keeps a small box to itself that no rule and no faint point enters.
      ctx.font = `10.5px ${ink.mono}`;
      const lettering: { text: string; x: number; y: number; right: boolean; box: Box }[] = [];
      for (let i = iMin; i <= iMax; i += 8) {
        const x = exitTop(moved, i);
        if (x > 24 && x < width - 76 && presence(x, 14) > 0.9) {
          const text = `i = ${i}`.replace("-", "−");
          const at = x + (crowdedI.has(i) ? 16 : 7);
          lettering.push({ text, x: at, y: 9, right: false, box: [at - 4, 5, ctx.measureText(text).width + 8, 18] });
        }
      }
      for (let j = jMin; j <= jMax; j += 8) {
        const y = exitRight(moved, j);
        if (y > 40 && y < height - 24 && presence(width - 20, y) > 0.9 && !blank(width - 20, y)) {
          const text = `j = ${j}`.replace("-", "−");
          const base = y - (crowdedJ.has(j) ? 10 : 5);
          const w = ctx.measureText(text).width;
          lettering.push({ text, x: width - 10, y: base, right: true, box: [width - 14 - w, base - 15, w + 8, 18] });
        }
      }
      const underLabel = (px: number, py: number) =>
        lettering.some(({ box: [x, y, w, h] }) => px >= x && px <= x + w && py >= y && py <= y + h);

      // Coordinate lines of 8Λ. They stop short of small lettering, as engraved rules do, and on
      // arrival they are ruled outward from the key.
      ctx.save();
      for (const [x, y, w, h] of [...holes, ...lettering.map((entry) => entry.box)]) {
        ctx.beginPath();
        ctx.rect(0, 0, width, height);
        ctx.rect(x, y, w, h);
        ctx.clip("evenodd");
      }
      if (t < RULING) {
        ctx.beginPath();
        ctx.arc(key.x, key.y, settle(t / RULING) * reach, 0, Math.PI * 2);
        ctx.clip();
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = ink.rule;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      for (let i = iMin; i <= iMax; i += 8) {
        const a = pointAt(moved, i, jMin - 8);
        const b = pointAt(moved, i, jMax + 8);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      for (let j = jMin; j <= jMax; j += 8) {
        const a = pointAt(moved, iMin - 8, j);
        const b = pointAt(moved, iMax + 8, j);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      ctx.restore();

      // Ticks on the neatline, where each line leaves the plate, and the coordinates beside them.
      // The neatline is lettered once the rules have reached it.
      const lettered = settle((t - LETTERING_AT) / 0.4);
      if (lettered > 0) {
        const [b1x, b1y] = moved.b1;
        const [b2x, b2y] = moved.b2;
        const b1 = Math.hypot(b1x, b1y);
        const b2 = Math.hypot(b2x, b2y);
        const tick = 10;
        ctx.strokeStyle = ink.faint;
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = 0.9 * lettered;
        ctx.beginPath();
        for (let i = iMin; i <= iMax; i += 8) {
          const p = pointAt(moved, i, 0);
          for (const edge of [0, height]) {
            const x = p.x + ((edge - p.y) / b2y) * b2x;
            const inward = edge === 0 ? 1 : -1;
            const along = (inward * Math.sign(b2y) * tick) / b2;
            if (x > 6 && x < width - 6 && presence(x, edge + inward * 5) > 0.9 && !blank(x, edge + inward * 5)) {
              ctx.moveTo(x, edge);
              ctx.lineTo(x + along * b2x, edge + along * b2y);
            }
          }
        }
        for (let j = jMin; j <= jMax; j += 8) {
          const p = pointAt(moved, 0, j);
          for (const edge of [0, width]) {
            const y = p.y + ((edge - p.x) / b1x) * b1y;
            const inward = edge === 0 ? 1 : -1;
            const along = (inward * Math.sign(b1x) * tick) / b1;
            if (y > 6 && y < height - 6 && presence(edge + inward * 5, y) > 0.9 && !blank(edge + inward * 5, y)) {
              ctx.moveTo(edge, y);
              ctx.lineTo(edge + along * b1x, y + along * b1y);
            }
          }
        }
        ctx.stroke();

        ctx.globalAlpha = lettered;
        ctx.fillStyle = ink.faint;
        for (const entry of lettering) {
          ctx.textAlign = entry.right ? "right" : "left";
          ctx.textBaseline = entry.right ? "bottom" : "top";
          ctx.fillText(entry.text, entry.x, entry.y);
        }
        ctx.textAlign = "left";
      }

      // The eyepiece opens when the pointer arrives and closes after it leaves.
      if (pointer) eyepiece = pointer;
      open = still ? 0 : open + ((pointer ? 1 : 0) - open) * (1 - Math.exp(-dt * 9));
      if (open < 0.004 && !pointer) eyepiece = null;

      // The points. On arrival they come out behind the ruling, the brightest first. Under the
      // eyepiece they are drawn larger, as a lens resolves a field.
      ctx.fillStyle = ink.star;
      for (const p of pointsWithin(moved, width, height)) {
        const m = magnitudeOf(p.i, p.j);
        const isKey = p.i === 0 && p.j === 0;
        if (blank(p.x, p.y) || (m < 2 && underLabel(p.x, p.y))) continue;
        const arrived = isKey
          ? 1
          : settle((t - (0.1 + WAVE * (Math.hypot(p.x - key.x, p.y - key.y) / reach) + MAGNITUDE_LAG * (3 - m))) / COMING_OUT);
        if (arrived <= 0) continue;
        let radius: number = RADII[m];
        let alpha: number = ALPHAS[m];
        if (eyepiece && open > 0.004) {
          const d = Math.hypot(p.x - eyepiece.x, p.y - eyepiece.y);
          if (d < LENS) {
            const near = (1 - d / LENS) ** 2 * open;
            radius *= 1 + 0.85 * near;
            alpha = Math.min(1, alpha + 0.5 * near);
          }
        }
        const a = (isKey ? 1 : alpha * presence(p.x, p.y)) * arrived;
        if (a < 0.03) continue;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // The key: the lattice's origin, ringed in the annotation ink. The rings are drawn along
      // their stroke, and everything else is plotted from here.
      const from = -Math.PI / 2;
      ctx.strokeStyle = ink.amber;
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.25;
      const inner = settle((t - 0.1) / 0.9);
      if (inner > 0) {
        ctx.beginPath();
        ctx.arc(key.x, key.y, 12, from, from + Math.PI * 2 * inner);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.55;
      const outer = settle((t - 0.35) / 0.9);
      if (outer > 0) {
        ctx.beginPath();
        ctx.arc(key.x, key.y, 18, from, from + Math.PI * 2 * outer);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (label.current) label.current.style.transform = `translate(${key.x + 30}px, ${key.y - 14}px)`;

      // The instrument. The nearest lattice point to the pointer is found by letting a circle
      // grow from the pointer until it touches one; the reticle travels there.
      const target = pointer ? nearestPoint(moved, pointer.x, pointer.y) : { ...key, distance: 0 };
      if (!aim) aim = { x: target.x, y: target.y };
      const follow = still ? 1 : 1 - Math.exp(-dt * 26);
      aim.x += (target.x - aim.x) * follow;
      aim.y += (target.y - aim.y) * follow;

      // Under the eyepiece the lattice's cells are drawn: each point's cell is everything nearer to
      // it than to any other point, so the cell the pointer is in names the nearest point.
      if (eyepiece && open > 0.004) {
        const outline = (cx: number, cy: number) => {
          ctx.beginPath();
          cell.forEach(([x, y], n) => (n === 0 ? ctx.moveTo(cx + x, cy + y) : ctx.lineTo(cx + x, cy + y)));
          ctx.closePath();
        };
        const [u, v] = coordinatesOf(moved, eyepiece.x, eyepiece.y);
        const span = Math.ceil(LENS / Math.min(Math.hypot(moved.b1[0], moved.b1[1]), Math.hypot(moved.b2[0], moved.b2[1]))) + 1;
        // Over lettering the eyepiece all but closes: the chart gives way to what is written on it.
        const yielding = presence(eyepiece.x, eyepiece.y);
        ctx.strokeStyle = ink.faint;
        ctx.lineWidth = 1;
        for (let i = Math.round(u) - span; i <= Math.round(u) + span; i++) {
          for (let j = Math.round(v) - span; j <= Math.round(v) + span; j++) {
            const p = pointAt(moved, i, j);
            const d = Math.hypot(p.x - eyepiece.x, p.y - eyepiece.y);
            if (d >= LENS || blank(p.x, p.y)) continue;
            const strength = (1 - d / LENS) ** 1.5 * open * yielding * presence(p.x, p.y);
            if (strength < 0.02) continue;
            ctx.globalAlpha = 0.42 * strength;
            outline(p.x, p.y);
            ctx.stroke();
          }
        }
        // The eyepiece's rim.
        ctx.globalAlpha = 0.28 * open * yielding;
        ctx.beginPath();
        ctx.arc(eyepiece.x, eyepiece.y, LENS, 0, Math.PI * 2);
        ctx.stroke();

        if (pointer) {
          // The cell the pointer is in, and the circle that has just grown to touch its point.
          ctx.strokeStyle = ink.signal;
          ctx.fillStyle = ink.signal;
          ctx.globalAlpha = 0.09 * open * yielding;
          outline(target.x, target.y);
          ctx.fill();
          ctx.globalAlpha = 0.85 * open * Math.max(yielding, 0.45);
          ctx.stroke();
          ctx.globalAlpha = 0.5;
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, Math.max(target.distance, 0.5), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(pointer.x, pointer.y);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (pointer) {
        // With reduced motion there is no eyepiece: only the step from the pointer to its point.
        ctx.strokeStyle = ink.signal;
        ctx.fillStyle = ink.signal;
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(pointer.x, pointer.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // The reticle.
      ctx.strokeStyle = ink.signal;
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.25;
      const gap = 7;
      const arm = 22;
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, gap, 0, Math.PI * 2);
      for (const [ux, uy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        ctx.moveTo(aim.x + ux * (gap + 3), aim.y + uy * (gap + 3));
        ctx.lineTo(aim.x + ux * arm, aim.y + uy * arm);
      }
      ctx.stroke();

      if (readout.current) {
        const element = readout.current;
        if (pointer) {
          const step = Math.hypot(moved.b1[0], moved.b1[1]);
          element.textContent = `nearest point (${target.i}, ${target.j})  ·  ${(target.distance / step).toFixed(2)} away`.replaceAll(
            "-",
            "−",
          );
          // The reading sits below and to the right of the reticle. Where lettering or the plate's
          // edge is in the way it slides along its line to the nearest free place, and if that
          // line has none it goes above the reticle instead.
          const w = element.offsetWidth || 240;
          const h = element.offsetHeight || 22;
          const want = aim.x + 28;
          const along = (y: number): number | null => {
            if (y < 8 || y + h > height - 8) return null;
            let open: Array<[number, number]> = [[8, width - 8 - w]];
            for (const r of quiet) {
              if (y >= r.bottom + 6 || y + h <= r.top - 6) continue;
              open = open.flatMap(([from, to]): Array<[number, number]> => {
                const kept: Array<[number, number]> = [];
                if (from <= r.left - 6 - w) kept.push([from, Math.min(to, r.left - 6 - w)]);
                if (to >= r.right + 6) kept.push([Math.max(from, r.right + 6), to]);
                return kept;
              });
            }
            let best: number | null = null;
            for (const [from, to] of open) {
              const x = Math.min(Math.max(want, from), to);
              if (best === null || Math.abs(x - want) < Math.abs(best - want)) best = x;
            }
            return best;
          };
          // Directly under or over the reticle the reading stands clear of its arms.
          const clearOf = (x: number) => (x < aim!.x + 26 && x + w > aim!.x - 26 ? 30 : 16);
          const under = along(aim.y + 16);
          const over = along(aim.y - 16 - h);
          const [rx, ry] =
            under !== null ? [under, aim.y + clearOf(under)] : over !== null ? [over, aim.y - clearOf(over) - h] : [want, aim.y + 16];
          element.style.transform = `translate(${rx}px, ${ry}px)`;
          element.dataset.on = "true";
        } else {
          element.dataset.on = "false";
        }
      }
    };

    const loop = (now: number) => {
      draw(now);
      frame = visible && !still ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(loop);
    };

    const onMove = (event: PointerEvent) => {
      const rect = box.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      pointer = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height ? { x, y } : null;
      if (still) draw(performance.now());
      else wake();
    };
    const onLeave = (event: PointerEvent) => {
      // A mouse leaves the plate; a finger only lifts. On touch the reticle stays on the point it
      // found, so there is time to read it.
      if (event.pointerType !== "mouse") return;
      pointer = null;
      if (still) draw(performance.now());
    };

    measure();
    const resize = new ResizeObserver(() => {
      measure();
      draw(performance.now());
    });
    resize.observe(box);
    const sight = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) wake();
    });
    sight.observe(box);
    const scope = box.parentElement ?? box;
    scope.addEventListener("pointermove", onMove);
    scope.addEventListener("pointerdown", onMove);
    scope.addEventListener("pointerleave", onLeave);
    void document.fonts?.ready.then(() => {
      measure();
      draw(performance.now());
    });
    wake();

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      sight.disconnect();
      scope.removeEventListener("pointermove", onMove);
      scope.removeEventListener("pointerdown", onMove);
      scope.removeEventListener("pointerleave", onLeave);
    };
  }, [seed, anchor.x, anchor.y, spacing]);

  return (
    <div ref={host} className={`${styles.sky} ${className ?? ""}`}>
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={label} className={styles.keyLabel}>
        {children}
      </div>
      <div ref={readout} className={styles.readout} aria-hidden="true" data-on="false" />
    </div>
  );
}
