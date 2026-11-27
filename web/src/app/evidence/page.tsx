import type { Metadata } from "next";
import { Record } from "@/components/evidence/Record";
import { Header } from "@/components/site/Header";
import styles from "../pages.module.css";

export const metadata: Metadata = {
  title: "The record",
  description:
    "Every transaction of Signatory's recorded payment run and Q-Day drill on Aevum testnet, with the ones that were sent to fail, re-read from the chain by your browser.",
};

export default function EvidencePage() {
  return (
    <div className={`desk ${styles.desk}`}>
      <div className={`plate ${styles.sheet}`}>
        <Header current="evidence" />
        <main id="main" className={styles.document}>
          <nav className={styles.contents} aria-label="On this page">
            <p className="legend quiet">On this page</p>
            <ol>
              <li>
                <a href="#run">The payment run</a>
              </li>
              <li>
                <a href="#drill">The Q-Day drill</a>
              </li>
              <li>
                <a href="#contracts">Contracts</a>
              </li>
              <li>
                <a href="#yourself">Check it yourself</a>
              </li>
              <li>
                <a href="#limits">What it does not show</a>
              </li>
            </ol>
          </nav>
          <div className={styles.column}>
            <Record />
          </div>
        </main>
      </div>
    </div>
  );
}
