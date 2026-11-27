import Link from "next/link";
import type { ReactNode } from "react";
import { Outward } from "@/components/atlas/Glyphs";
import { AddressLink } from "@/components/atlas/TxLink";
import { QDayLogo, Token } from "@/components/platform/Marks";
import { deployment } from "@/lib/chain";
import { drillSetupRecord, evidence } from "@/lib/record";
import styles from "./Footer.module.css";

const REPO = process.env.NEXT_PUBLIC_REPO_URL;
/** The commit this build was made from, when the host's build names it: the footer then links that exact revision. */
const COMMIT = process.env.NEXT_PUBLIC_COMMIT_SHA;
/** QDay's own site, where the network, its faucet and the challenge are introduced. */
const QDAY = "https://qday.io";

const DOORS = [
  { href: "/app", label: "Try the guided payment demo" },
  { href: "/drill", label: "Run the Q-Day drill" },
  { href: "/developers", label: "Developer guide" },
] as const;

/**
 * The last plate: the atlas's index of objects, every contract and account the pages refer to, the
 * network it is all built on, and the ways in. A page does not offer a door to itself.
 */
export function Footer({ current }: { current?: "drill" }) {
  const objects: Array<[string, string, ReactNode?]> = [
    ["ML-DSA-65 verifier", deployment.verifier],
    ["Account factory", deployment.factory],
    ["Account implementation", deployment.implementation],
    ["Checkout, from QDay’s starter kit", deployment.checkout],
    ["tUSD8", deployment.token, <Token key="token" quiet />],
    ["Recorded run’s account", evidence.account.address],
    ["Drill’s account", drillSetupRecord.account],
    ["Drill’s wallet", drillSetupRecord.wallet],
  ];
  return (
    <footer className={`plate ${styles.footer}`}>
      <div>
        <h2 className="legend">Index of objects, Aevum testnet</h2>
        <dl className={styles.objects}>
          {objects.map(([name, address, shown]) => (
            <div className="entry" key={name}>
              <dt>{shown ?? name}</dt>
              <span className="leader" />
              <dd>
                <AddressLink address={address} form="full" />
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.colophon}>
        <p className="name">Signatory</p>
        <p>The tUSD8 account whose key survives Q-Day. Built for QDay&rsquo;s Aevum Builder Challenge, November 2026. MIT licensed.</p>
        <a className={styles.imprint} href={QDAY} target="_blank" rel="noreferrer">
          <span>Built on</span>
          <QDayLogo height={30} />
          <span className="sr-only">: qday.io, in a new tab</span>
          <Outward />
        </a>
        <div className={styles.doors}>
          {DOORS.filter((door) => door.href !== `/${current}`).map((door, n) => (
            <Link key={door.href} href={door.href} className={`btn small${n === 0 ? " primary" : ""}`}>
              {door.label}
            </Link>
          ))}
        </div>
        <nav aria-label="More">
          <Link href="/evidence">The record</Link>
          {REPO && (
            <a href={COMMIT ? `${REPO}/tree/${COMMIT}` : REPO} target="_blank" rel="noreferrer">
              Source
              {COMMIT && (
                <>
                  {" "}
                  at <span className="figure">{COMMIT.slice(0, 7)}</span>
                </>
              )}
            </a>
          )}
        </nav>
        <p className={styles.marks}>
          QDay&rsquo;s logo and the USD8 mark belong to their owners. They are shown to name the network and its test token; this is an
          entry in QDay&rsquo;s challenge, not a QDay product.
        </p>
      </div>
    </footer>
  );
}
