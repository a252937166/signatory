import type { ReactNode } from "react";
import usd8 from "./usd8-icon-128x128.png";
import styles from "./Marks.module.css";

/*
 * The network this account runs on and the money it pays in, shown as QDay publishes them.
 *
 * The logo is the four paths of `qday-logo-h-blue.svg` and `qday-logo-h-white.svg` from
 * portal.qday.info (the Aevum faucet serves the same file), unchanged. Only the fill is set
 * here, to one of those two published colours: white on the field edition, QDay's blue on the
 * desk. The round icon is the same ring on a disc of that blue, in the proportions of the
 * portal's `qday-logo.svg`.
 *
 * tUSD8 has no icon of its own, so it carries the one the portal shows for USD8
 * (`token-icons/usd8-icon-128x128.png`), the file unchanged. See NOTICE.md.
 */
const RING =
  "M88.4285 92.1054C80.4758 99.1931 69.9909 103.5 58.5 103.5C33.6472 103.5 13.5 83.3528 13.5 58.5C13.5 33.6472 33.6472 13.5 58.5 13.5C83.3528 13.5 103.5 33.6472 103.5 58.5C103.5 61.8063 103.143 65.0293 102.467 68.1326L75.2376 68.5096L88.4285 92.1054ZM101.288 98.393C90.6096 109.842 75.3908 117 58.5 117C26.1913 117 0 90.8087 0 58.5C0 26.1913 26.1913 0 58.5 0C90.8087 0 117 26.1913 117 58.5C117 64.71 116.032 70.6941 114.24 76.3096L125.64 97.6096L101.288 98.393Z";
const D =
  "M137.314 97.2109V28.9997H193.359C217.791 28.9997 226.168 40.6674 226.168 63.1053C226.168 85.5432 217.791 97.2109 193.359 97.2109H137.314ZM211.609 63.1053C211.609 50.0415 209.614 42.8614 193.359 42.8614H151.575V83.2496H193.359C209.614 83.2496 211.609 76.1692 211.609 63.1053Z";
const A =
  "M294.294 42.4625L322.316 97.2109H306.959L298.283 80.3576H248.022L239.346 97.2109H224.088L252.011 42.4625C256.299 33.9859 261.485 28.0025 273.152 28.0025C284.82 28.0025 289.906 33.9859 294.294 42.4625ZM291.701 67.6926L280.233 45.3545C278.737 42.4625 276.842 40.6674 273.152 40.6674C269.463 40.6674 267.568 42.4625 266.072 45.3545L254.504 67.6926H291.701Z";
const Y =
  "M303.863 28.9997H324.605L345.547 54.2299C347.641 56.8227 350.334 59.4155 352.328 62.9059C354.323 59.4155 357.015 56.8227 359.209 54.2299L380.151 28.9997H400.894L367.187 65.7979C364.993 68.1913 359.509 73.5763 359.509 77.665V97.2109H345.248V77.665C345.248 73.4766 339.663 68.0915 337.569 65.7979L303.863 28.9997Z";

const QDAY_BLUE = "#0055ff";

/** QDay's logo: the ring and the word. Its height is given; its width follows (401 to 117). */
export function QDayLogo({ height = 20, className }: { height?: number; className?: string }) {
  return (
    <svg
      className={className ? `${styles.logo} ${className}` : styles.logo}
      viewBox="0 0 401 117"
      // Narrowed by a stylesheet, it keeps its height and shows the ring alone.
      preserveAspectRatio="xMinYMid slice"
      width={Math.round(((height * 401) / 117) * 100) / 100}
      height={height}
      role="img"
      aria-label="QDay"
    >
      <path fillRule="evenodd" clipRule="evenodd" d={RING} />
      <path d={Y} />
      <path d={A} />
      <path d={D} />
    </svg>
  );
}

/** QDay's round icon, the way a wallet shows a network. It only ever sits beside the network's name. */
export function QDayDisc({ size = 18 }: { size?: number }) {
  return (
    <svg className={styles.disc} viewBox="-25.1 -25.1 167.2 167.2" width={size} height={size} aria-hidden="true">
      <circle cx="58.5" cy="58.5" r="83.6" fill={QDAY_BLUE} />
      <path fillRule="evenodd" clipRule="evenodd" d={RING} fill="#fff" />
    </svg>
  );
}

/** The token's mark. It only ever sits beside the token's name or an amount of it. */
export function Usd8Mark({ size = 18 }: { size?: number }) {
  // A 26 KB file shown at 14 to 34px: served as it is, with no resizing service behind it.
  return <img className={styles.coin} src={usd8.src} width={size} height={size} alt="" decoding="async" draggable={false} />;
}

/** The token's mark inside a drawing: centred on a point, in the drawing's own units. */
export function Usd8Image({ cx, cy, size }: { cx: number; cy: number; size: number }) {
  return <image href={usd8.src} x={cx - size / 2} y={cy - size / 2} width={size} height={size} aria-hidden="true" />;
}

/**
 * The token named in a sentence, beside a figure or over a column of figures: its mark and its
 * name, kept together. `quiet` leaves the name in the weight and ink of the words around it.
 */
export function Token({ quiet = false }: { quiet?: boolean }) {
  return (
    <span className={styles.named} data-mark="token" data-quiet={quiet || undefined}>
      <Usd8Mark />
      tUSD8
    </span>
  );
}

/** The network named in a sentence or a row: its icon and its name, kept together. */
export function Network({ children = "QDay Aevum", quiet = false }: { children?: ReactNode; quiet?: boolean }) {
  return (
    <span className={styles.named} data-mark="network" data-quiet={quiet || undefined}>
      <QDayDisc />
      {children}
    </span>
  );
}

const NAME = /(tUSD8)/;

/**
 * A sentence built as text, with the token's mark set before each "tUSD8" in it, so that every
 * amount of money on a page carries the same mark. For visible text only, never for a label read
 * by a screen reader.
 */
export function withToken(text: string): ReactNode {
  if (!text.includes("tUSD8")) return text;
  return text.split(NAME).map((part, n) => (part === "tUSD8" ? <Token key={n} quiet /> : part));
}
