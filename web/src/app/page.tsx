import Link from "next/link";
import { fingerprint } from "@signatory/core";
import { CallPath, RecordChart, RunMagnitudes } from "@/components/atlas/Figures";
import { Onward } from "@/components/atlas/Glyphs";
import { LiveBlock } from "@/components/atlas/LiveBlock";
import { Sky } from "@/components/atlas/Sky";
import { Drill } from "@/components/drill/Drill";
import { Network, Token } from "@/components/platform/Marks";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { deployment, links } from "@/lib/chain";
import { integer, shortAddress } from "@/lib/format";
import { evidence } from "@/lib/record";
import styles from "./page.module.css";

const VERIFY_GAS = 3_707_858;

export default function Landing() {
  const { account, totals } = evidence;
  const steps = evidence.steps.filter((step) => step.tx);
  return (
    <main id="main" className={styles.field}>
      <section className={`plate ${styles.hero}`} aria-labelledby="claim">
        <Header />
        <div className={styles.chart}>
          <Sky seed={account.keyHash} anchor={{ x: 0.7, y: 0.45 }}>
            <p className={`name ${styles.keyName}`}>Account key</p>
            <p className={`figure ${styles.keyHash}`}>{fingerprint(account.keyHash)}</p>
            <p className={styles.keyNote}>ML-DSA-65, 1,952 bytes on-chain</p>
          </Sky>

          <div className={styles.claim} data-sky-quiet>
            <h1 id="claim" className="name display">
              Approve three supplier bills with one <span className={styles.together}>post-quantum</span> signature.
            </h1>
            <p className="lede">
              A <Token /> payment account on <Network />. Aevum verifies one ML-DSA-65 signature for the whole batch, then each bill settles
              through QDay&rsquo;s <span className={styles.together}>starter-kit</span> Checkout with no new signature.{" "}
              <strong>Forge an elliptic-curve key and nothing moves.</strong>
            </p>
            <div className={styles.actions}>
              <Link href="/app" className="btn primary">
                Try the guided payment demo
              </Link>
              <Link href="/drill" className="btn">
                Run the Q-Day drill
              </Link>
            </div>
            <p className={styles.doors}>
              About a minute: no wallet needed, no sign-up, no gas.{" "}
              <span className={styles.together}>
                Building on it?{" "}
                <Link href="/developers">
                  Read the developer guide <Onward />
                </Link>
              </span>
            </p>
          </div>

          <div className={styles.keySpot} data-sky-key aria-hidden="true" />

          <aside className={styles.legend} data-sky-quiet data-sky-clear="row-narrow" aria-label="Chart legend">
            <p className="legend">Magnitude</p>
            <ul>
              <li>
                <i style={{ ["--d" as string]: "6.4px" }} /> both coordinates divide by 8
              </li>
              <li>
                <i style={{ ["--d" as string]: "4.2px" }} /> by 4
              </li>
              <li>
                <i style={{ ["--d" as string]: "2.6px" }} /> by 2
              </li>
              <li>
                <i style={{ ["--d" as string]: "1.6px" }} /> every lattice point
              </li>
            </ul>
            <ul className={styles.symbols}>
              <li>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <circle cx="9" cy="9" r="6.5" fill="none" stroke="var(--amber)" strokeWidth="1.2" />
                  <circle cx="9" cy="9" r="2" fill="var(--star)" />
                </svg>
                this account&rsquo;s key
              </li>
              <li>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <circle cx="9" cy="9" r="3.4" fill="none" stroke="var(--signal)" strokeWidth="1.2" />
                  <path d="M9 0v4M9 14v4M0 9h4M14 9h4" stroke="var(--signal)" strokeWidth="1.2" />
                </svg>
                nearest point to your pointer
              </li>
              <li>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M9 2.2 14.9 5.6v6.8L9 15.8 3.1 12.4V5.6Z" fill="none" stroke="var(--signal)" strokeWidth="1.1" />
                </svg>
                its cell: all that lies nearest to it
              </li>
            </ul>
          </aside>

          <dl className={styles.index} data-sky-quiet data-sky-clear="row">
            <div className="entry">
              <dt className="name">Verifier</dt>
              <span className="leader" />
              <dd className="figure">
                <a href={links.address(deployment.verifier) ?? undefined}>{shortAddress(deployment.verifier)}</a>
              </dd>
            </div>
            <div className="entry">
              <dt className="name">One check</dt>
              <span className="leader" />
              <dd className="figure">{integer(VERIFY_GAS)} gas</dd>
            </div>
            <div className="entry">
              <dt className="name">Recorded run</dt>
              <span className="leader" />
              <dd className="figure">
                <Link href="/evidence">
                  {totals.paymentsSettled} paid, {totals.rejectedOnChain} refused
                </Link>
              </dd>
            </div>
            <div className="entry">
              <dt className="name">
                <Network quiet>Aevum block</Network>
              </dt>
              <span className="leader" />
              <dd className="figure">
                <LiveBlock fallback={deployment.fromBlock} />
              </dd>
            </div>
          </dl>

          <p className={styles.caption} data-sky-quiet data-sky-clear="row">
            <span className="name">Plate I.</span> The account&rsquo;s key is one point in this sky: a lattice in two dimensions, drawn from
            the key&rsquo;s hash. Here the nearest point is easy to find; the key asks the same in thousands of dimensions.
          </p>
        </div>
      </section>

      <section className={`plate ${styles.plate}`} id="drill" aria-labelledby="drill-title">
        <div className={styles.head}>
          <h2 id="drill-title" className="name title">
            Q-Day, rehearsed.
          </h2>
          <p className="lede">
            Two treasuries hold the same balance. The attacker is handed the wallet&rsquo;s private key, which is what a quantum computer
            would compute from the wallet&rsquo;s public key. Every step after that is a transaction on Aevum.
          </p>
        </div>
        <Drill preview />
        <p className={styles.caption}>
          <span className="name">Plate II.</span> A star&rsquo;s area is a balance. No quantum computer is involved, and nothing here says
          when one will exist.
        </p>
      </section>

      <section className={`plate ${styles.plate}`} id="mechanism" aria-labelledby="mechanism-title">
        <div className={styles.head}>
          <h2 id="mechanism-title" className="name title">
            tUSD8 already asks contracts for their signature.
          </h2>
          <p className="lede">
            tUSD8 is Circle&rsquo;s FiatToken v2.2. When the payer is a contract, its signed-transfer functions ask that contract whether
            the signature is good. A Signatory account answers by checking a lattice signature, so the token moves the money itself and
            nothing about it is modified.
          </p>
        </div>
        <CallPath />
        <div className={`scroll-x ${styles.ways}`}>
          <table className={`table ${styles.stack}`}>
            <caption className="sr-only">Three ways the account says yes</caption>
            <thead>
              <tr>
                <th scope="col">The account says yes to</th>
                <th scope="col">The signature carries</th>
                <th scope="col">Signature check</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className="name">
                  One payment
                </th>
                <td data-label="The signature carries">one ML-DSA-65 signature, 3,309 bytes where an ECDSA one would be 65</td>
                <td data-label="Signature check">in the same transaction, about 3.7M gas</td>
              </tr>
              <tr>
                <th scope="row" className="name">
                  A line of an approved run
                </th>
                <td data-label="The signature carries">a Merkle proof that the line belongs to the run</td>
                <td data-label="Signature check">none: it was paid for once, at approval</td>
              </tr>
              <tr>
                <th scope="row" className="name">
                  A pinned line
                </th>
                <td data-label="The signature carries">any 65 bytes, for apps that accept nothing longer</td>
                <td data-label="Signature check">none: the line was shown to belong to the run beforehand</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className={styles.caption}>
          <span className="name">Plate III.</span> The call order of one payment. The organizers&rsquo; starter-kit Checkout takes only
          65-byte signatures; pinning is how it is paid here, unmodified.
        </p>
      </section>

      <section className={`plate ${styles.plate}`} id="runs" aria-labelledby="runs-title">
        <div className={styles.head}>
          <h2 id="runs-title" className="name title">
            Sign once. Pay every line beneath it.
          </h2>
          <p className="lede">
            Checking a lattice signature on-chain costs about 3.7 million gas. A payment run pays that once. One signature approves a list
            of bills, and each bill then settles on its own, on its own date, for about a twentieth of the cost.
          </p>
        </div>
        <RunMagnitudes />
        <dl className={styles.notes}>
          <div>
            <dt className="name">Post-dated</dt>
            <dd>A line can carry a date. tUSD8 itself refuses to pay it any earlier.</dd>
          </div>
          <div>
            <dt className="name">Stoppable</dt>
            <dd>Until a line settles it can be stopped, by a key that can do nothing else. A stop costs about 56,000 gas.</dd>
          </div>
          <div>
            <dt className="name">Labelled</dt>
            <dd>Each line&rsquo;s invoice reference is under the signature. Whoever submits the run cannot relabel it.</dd>
          </div>
        </dl>
        <p className={styles.caption}>
          <span className="name">Plate IV.</span> Every disc is one transaction and its area is the gas it used, measured on Aevum testnet.
        </p>
      </section>

      <section className={`plate ${styles.plate}`} id="keys" aria-labelledby="keys-title">
        <div className={styles.head}>
          <h2 id="keys-title" className="name title">
            The weakest key can only make it safer.
          </h2>
          <p className="lede">
            An account answers to one lattice key. It can also name ordinary keys for narrow jobs. None of them can pay, so forging one
            gains an attacker nothing but the power to stop payments.
          </p>
        </div>
        <div className="scroll-x">
          <table className={`table ${styles.keys} ${styles.stack}`}>
            <caption className="sr-only">Who can do what with an account</caption>
            <thead>
              <tr>
                <th scope="col">Holder of</th>
                <th scope="col">Can</th>
                <th scope="col">Cannot</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className="name">
                  The ML-DSA-65 key
                </th>
                <td data-label="Can">approve payments and runs, stop, freeze and unfreeze, replace the brake, rotate itself</td>
                <td data-label="Cannot" className="muted">
                  nothing is out of its reach
                </td>
              </tr>
              <tr>
                <th scope="row" className="name">
                  The brake
                </th>
                <td data-label="Can">stop a line, stop a run, freeze the account</td>
                <td data-label="Cannot">pay, approve, unfreeze, change a key</td>
              </tr>
              <tr>
                <th scope="row" className="name">
                  A run&rsquo;s release key
                </th>
                <td data-label="Can">let lines of that one run settle, inside their dates; meant for a program or an AI agent</td>
                <td data-label="Cannot">change a payee or an amount, add a payment</td>
              </tr>
              <tr>
                <th scope="row" className="name">
                  The relayer
                </th>
                <td data-label="Can">submit transactions and pay their gas</td>
                <td data-label="Cannot">anything else: it holds no authority</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className={styles.caption}>
          <span className="name">Plate V.</span> The brake and the release key are ordinary elliptic-curve keys, on purpose.
        </p>
      </section>

      <section className={`plate ${styles.plate}`} id="record" aria-labelledby="record-title">
        <div className={styles.head}>
          <h2 id="record-title" className="name title">
            {steps.length} transactions, {totals.rejectedOnChain} of them refused.
          </h2>
          <p className="lede">
            The recorded run pays four supplier bills from one account and sends five transactions that must fail. Every signature in it was
            made with QDay&rsquo;s Go SDK, and every row links to the organizers&rsquo; explorer.
          </p>
        </div>
        <RecordChart steps={steps} />
        <div className={styles.provided}>
          <dl>
            <div className="entry">
              <dt className="name">Keys and signatures</dt>
              <span className="leader" />
              <dd>qday-pqc-sdk, ML-DSA-65 through liboqs</dd>
            </div>
            <div className="entry">
              <dt className="name">Order records</dt>
              <span className="leader" />
              <dd>the starter kit&rsquo;s Checkout, unmodified</dd>
            </div>
            <div className="entry">
              <dt className="name">Settlement</dt>
              <span className="leader" />
              <dd>
                <Token quiet /> on <Network quiet>Aevum testnet</Network>
              </dd>
            </div>
          </dl>
          <Link href="/evidence" className="btn">
            Read the record <Onward />
          </Link>
        </div>
        <p className={styles.caption}>
          <span className="name">Plate VI.</span> Height and size are gas, on a logarithmic scale. Amber rings contain a signature check;
          red rings were sent to fail and failed.
        </p>
      </section>

      <section className={`plate ${styles.plate} ${styles.limits}`} id="limits" aria-labelledby="limits-title">
        <h2 id="limits-title" className="name title">
          What this atlas does not chart.
        </h2>
        <ul className="prose">
          <li>
            <strong>Only the account&rsquo;s spending authority is post-quantum.</strong> Aevum&rsquo;s operators and tUSD8&rsquo;s
            administrators still sign with elliptic curves.
          </li>
          <li>
            <strong>The verifier is third-party bytecode, used unmodified.</strong> Its formal proof targets a newer EVM than the one Aevum
            runs; our own evidence is its test vectors and the transactions above.
          </li>
          <li>
            <strong>The drill hands over a private key.</strong> It does not break one.
          </li>
          <li>
            <strong>This is test money on a testnet,</strong> moved between wallets this project controls. Nothing here has been audited.
          </li>
        </ul>
      </section>

      <Footer />
    </main>
  );
}
