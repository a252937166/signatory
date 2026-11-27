import { KNOWN_WALLETS } from "@/lib/wallets";
import styles from "./Wallet.module.css";

/**
 * A wallet's mark in a small ruled tile, so that marks of every colour and shape sit alike. A
 * mark this page drew fills its tile; one a wallet announced for itself is set inside it; a
 * wallet with no mark gets a plain ringed point.
 */
export function WalletMark({ icon, size = 20 }: { icon?: string; size?: number }) {
  const drawnHere = icon !== undefined && KNOWN_WALLETS.some((wallet) => wallet.icon === icon);
  return (
    <span className={styles.mark} style={{ width: size, height: size }} data-fit={drawnHere ? "fill" : "inside"} aria-hidden="true">
      {icon ? (
        // A data: image the size of the tile: nothing for an image optimiser to do.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icon} alt="" width={size} height={size} decoding="async" />
      ) : (
        <svg width={size} height={size} viewBox="0 0 20 20">
          <circle cx="10" cy="10" r="5.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="10" cy="10" r="1.8" fill="currentColor" />
        </svg>
      )}
    </span>
  );
}

/**
 * No wallet yet: an open ring, which is what waiting looks like on these charts. The ring can be
 * drawn along its stroke, so the control that carries it can answer the pointer.
 */
export function OpenMark({ size = 20 }: { size?: number }) {
  return (
    <span className={styles.mark} style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 20 20">
        <circle
          className={styles.ring}
          cx="10"
          cy="10"
          r="5.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          pathLength={1}
          transform="rotate(-90 10 10)"
        />
      </svg>
    </span>
  );
}

/** The demo wallet's mark: a point inside a dotted ring, a key made for this visit and not meant to last. */
export function DemoMark({ size = 20 }: { size?: number }) {
  return (
    <span className={styles.mark} style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="1.7 2.2" />
        <circle cx="10" cy="10" r="1.9" fill="currentColor" />
      </svg>
    </span>
  );
}
