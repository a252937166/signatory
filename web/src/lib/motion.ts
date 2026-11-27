"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

const asksForStillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True when the visitor has asked for less motion. False on the server and until the browser has been asked. */
export function useStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setStill(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return still;
}

/**
 * Where a figure is in being drawn: at `rest` it is complete, as the server sent it; while it
 * `wait`s it is undrawn; on `run` it draws itself. Styles key off `data-plot`.
 */
export type Plot = "rest" | "wait" | "run";

/**
 * Lets a figure be drawn when it is first seen.
 *
 * A figure stays at rest unless it was below the fold when the page arrived: only then does it
 * wait, undrawn, and run once as it comes into view. Nothing already on screen is hidden in order
 * to animate it, and with reduced motion nothing waits at all. `replay` draws it again.
 */
export function usePlot<T extends Element>(): { ref: RefObject<T | null>; plot: Plot; replay: () => void } {
  const ref = useRef<T>(null);
  const [plot, setPlot] = useState<Plot>("rest");

  useEffect(() => {
    const element = ref.current;
    if (!element || asksForStillness()) return;
    const box = element.getBoundingClientRect();
    // Hidden (no box) or already on screen: leave it as it is.
    if ((box.width === 0 && box.height === 0) || box.top < window.innerHeight * 0.92) return;
    setPlot("wait");
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setPlot("run");
        seen.disconnect();
      },
      { rootMargin: "0px 0px -16% 0px", threshold: 0.2 },
    );
    seen.observe(element);
    return () => seen.disconnect();
  }, []);

  const replay = useCallback(() => {
    if (asksForStillness()) return;
    setPlot("wait");
    // Two frames, so the undrawn state is painted before the drawing starts again.
    requestAnimationFrame(() => requestAnimationFrame(() => setPlot("run")));
  }, []);

  return { ref, plot, replay };
}

/**
 * A figure that moves to its new value instead of jumping, so that a change can be seen
 * happening. With `immediate` (or reduced motion) it jumps.
 */
export function useTween(target: number, { duration = 600, immediate = false }: { duration?: number; immediate?: boolean } = {}): number {
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    if (immediate || asksForStillness() || current.current === target) {
      current.current = target;
      setShown(target);
      return;
    }
    const from = current.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      const value = from + (target - from) * (1 - (1 - progress) ** 3);
      current.current = value;
      setShown(value);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, duration, immediate]);

  return shown;
}
