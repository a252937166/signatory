import Link from "next/link";
import type { ReactNode } from "react";
import { QDayLogo } from "@/components/platform/Marks";
import { Mark } from "./Mark";
import styles from "./Header.module.css";

const PLATES = [
  { href: "/drill", label: "The drill" },
  { href: "/developers", label: "Developers" },
  { href: "/evidence", label: "The record" },
] as const;

/**
 * The plate's top margin: wordmark, the imprint saying whose network this is built on, the other
 * plates, and at the right the way into the app. A page may put something else in that place: in
 * the app, where the way in has been taken, it is the wallet's.
 */
export function Header({ current, end }: { current?: "drill" | "developers" | "evidence" | "app"; end?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div className={styles.lead}>
        <Link href="/" className={styles.brand} aria-label="Signatory, home">
          <Mark />
          <span className="name">Signatory</span>
        </Link>
        {/* On a phone it moves to the end of the row of plate links, where there is room for it. */}
        <p className={styles.imprint}>
          <span>Built on</span>
          <QDayLogo height={24} />
        </p>
      </div>
      <nav className={styles.nav} aria-label="Plates">
        {PLATES.map((plate) => (
          <Link key={plate.href} href={plate.href} aria-current={plate.href === `/${current}` ? "page" : undefined}>
            {plate.label}
          </Link>
        ))}
      </nav>
      {end ?? (
        <Link href="/app" className="btn small">
          {/* One piece, so the button's own spacing does not come between the words. */}
          <span>
            Try the <span className={styles.long}>guided payment </span>demo
          </span>
        </Link>
      )}
    </header>
  );
}
