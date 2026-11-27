import type { SVGProps } from "react";

/**
 * The atlas's small marks, drawn at one weight. States are carried by a point's ring, the way a
 * chart marks variable and double stars: a filled disc has happened, an open ring is waiting, a
 * dotted ring is not due yet, a red ring was refused.
 */
export type StateKind = "done" | "open" | "scheduled" | "refused" | "working" | "none";

export function StateGlyph({ kind, size = 16 }: { kind: StateKind; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 16 16", "aria-hidden": true } as const;
  switch (kind) {
    case "done":
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="4.4" fill="currentColor" />
        </svg>
      );
    case "open":
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
    case "scheduled":
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeDasharray="1.6 2.2" />
        </svg>
      );
    case "refused":
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5.4" fill="none" stroke="var(--signal)" strokeWidth="1.3" />
          <circle cx="8" cy="8" r="1.7" fill="var(--signal)" />
        </svg>
      );
    case "working":
      return (
        <svg {...common}>
          <circle
            className="ring-draw"
            cx="8"
            cy="8"
            r="5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            pathLength={1}
            transform="rotate(-90 8 8)"
          />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="1.4" fill="currentColor" opacity="0.5" />
        </svg>
      );
  }
}

/**
 * An arrow leaving the page, for links to the explorer. It keeps its full width when a table
 * measures its cell: an image that may shrink to its container counts for nothing there, and the
 * column would come out too narrow for the link.
 */
export function Outward({ style, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      className="outward"
      width="11"
      height="11"
      viewBox="0 0 11 11"
      aria-hidden="true"
      style={{ maxWidth: "none", ...style }}
      {...props}
    >
      <path d="M3 1.5h6.5V8M9.2 1.8 1.5 9.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function Onward(props: SVGProps<SVGSVGElement>) {
  return (
    <svg className="onward" width="14" height="10" viewBox="0 0 14 10" aria-hidden="true" {...props}>
      <path d="M0 5h12.5M8.6 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}
