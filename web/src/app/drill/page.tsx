import type { Metadata } from "next";
import { AddressLink, TxLink } from "@/components/atlas/TxLink";
import { Drill } from "@/components/drill/Drill";
import { Network, Token } from "@/components/platform/Marks";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { deployment } from "@/lib/chain";
import { integer } from "@/lib/format";
import { drillSetupRecord } from "@/lib/record";
import styles from "../pages.module.css";

export const metadata: Metadata = {
  title: "The Q-Day drill",
  description:
    "An ordinary wallet and a Signatory account hold the same balance. The attacker gets the wallet's private key. Every step is a transaction on Aevum.",
};

export default function DrillPage() {
  const approval = drillSetupRecord.approvals.at(-1);
  return (
    <main id="main" className={styles.field}>
      <section className={`plate ${styles.sheet}`} aria-labelledby="drill-title">
        <Header current="drill" />
        <div className={styles.body}>
          <div className={styles.head}>
            <h1 id="drill-title" className="name display">
              Q-Day, rehearsed.
            </h1>
            <p className="lede">
              Two treasuries hold the same balance of <Token />. The attacker is handed the wallet&rsquo;s private key, which is what a
              quantum computer would compute from the wallet&rsquo;s public key. Every step after that is a transaction on <Network />.
            </p>
          </div>
          <Drill />
        </div>
      </section>

      <section className={`plate ${styles.sheet} ${styles.reading}`} aria-labelledby="reading-title">
        <h2 id="reading-title" className="name title">
          What you are looking at.
        </h2>
        <dl className={styles.answers}>
          <div>
            <dt className="name">Why the wallet falls</dt>
            <dd>
              An ordinary wallet&rsquo;s public key is on-chain as soon as the wallet has signed anything. Shor&rsquo;s algorithm turns such
              a public key into its private key. The drill skips that computation and hands the key over, so the attacker signs a transfer
              of the whole balance and tUSD8 accepts it.
            </dd>
          </div>
          <div>
            <dt className="name">Why the account holds</dt>
            <dd>
              The account has no elliptic-curve key at all. When the attacker signs the same transfer for it, tUSD8 asks the account, and
              the account accepts only an ML-DSA-65 signature by the key it stores. The transaction is mined, reverts, and stays on the
              explorer as a refusal.
            </dd>
          </div>
          <div>
            <dt className="name">Why the account can still pay</dt>
            <dd>
              The bill it settles belongs to a run of {approval?.bills ?? 96} small bills that one ML-DSA-65 signature from QDay&rsquo;s SDK
              approved beforehand
              {approval && (
                <>
                  {" "}
                  (<TxLink hash={approval.tx} />, {integer(BigInt(approval.gasUsed))} gas for all of them)
                </>
              )}
              . Settling a line needs no signature, so the server behind this page does not hold the account&rsquo;s key.
            </dd>
          </div>
        </dl>
        <dl className={styles.parties}>
          {(
            [
              ["The wallet", drillSetupRecord.wallet],
              ["The account", drillSetupRecord.account],
              ["The attacker", drillSetupRecord.attacker],
              ["Checkout", deployment.checkout],
            ] as const
          ).map(([name, address]) => (
            <div className="entry" key={name}>
              <dt className="name">{name}</dt>
              <span className="leader" />
              <dd>
                <AddressLink address={address} form="full" />
              </dd>
            </div>
          ))}
        </dl>
        <p className={styles.caption}>
          No quantum computer is involved, and nothing here says when one will exist. The balances are test tUSD8 from the QDay faucet,
          moved between wallets this project controls.
        </p>
      </section>

      <Footer current="drill" />
    </main>
  );
}
