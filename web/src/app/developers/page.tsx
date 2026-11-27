import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { explorer, ML_DSA_65, TUSD8_DOMAIN } from "@signatory/core";
import { Onward, StateGlyph } from "@/components/atlas/Glyphs";
import { AddressLink, TxLink } from "@/components/atlas/TxLink";
import { Code } from "@/components/developers/Code";
import { Copy } from "@/components/atlas/Copy";
import styles from "@/components/developers/Developers.module.css";
import { Playground } from "@/components/developers/Playground";
import { Network, Token } from "@/components/platform/Marks";
import { Header } from "@/components/site/Header";
import { chain, deployment } from "@/lib/chain";
import { integer } from "@/lib/format";
import { exampleSource } from "@/lib/examples";
import { evidence } from "@/lib/record";
import shell from "../pages.module.css";

export const metadata: Metadata = {
  title: "Developers",
  description:
    "Check an ML-DSA-65 signature on Aevum testnet from your browser, run four short examples, and take tUSD8 from a Signatory account in a contract you do not have to change.",
};

const REPO = process.env.NEXT_PUBLIC_REPO_URL;
const RPC = chain.rpcUrls.default.http[0] ?? "";
const FAUCET = "https://faucet.qday.info/en";

// The clone line is only printed once the repository has a public address to clone from.
const QUICKSTART = `${REPO ? `git clone ${REPO} signatory && cd signatory\n` : ""}pnpm install
pnpm example:verify`;

const PRINTS = `the signed message: true
another message:    false`;

/** What the two examples that send transactions did when they were last run against Aevum. */
const RAN = {
  pay: { hash: "0x65d25a6078b82d814a65975a465b7b73a03df8327da1bff3b2b0dd6cbdeb6e56", gas: 3_889_765 },
  approve: { hash: "0xa4281abb731d56384ab5b098ae03b018b351a4675dc87044af078b4005f8ef9b", gas: 3_956_635 },
  settle: { hash: "0x9e09d00b3fcc3cadfd2808521529dd3f51a70785d05422fbc62278ca9e1d63c4", gas: 103_050 },
} as const;

const PASS_THROUGH = `// Your contract. Nothing in it knows about ML-DSA, or about Signatory.
function pay(
    address from, uint256 value, uint256 validAfter, uint256 validBefore,
    bytes32 nonce, bytes calldata signature
) external {
    // tUSD8 sees that \`from\` is a contract and asks it: isValidSignature(digest, signature)?
    tUSD8.receiveWithAuthorization(
        from, address(this), value, validAfter, validBefore, nonce, signature
    );
}`;

const PINNED = `import { deployment, merkleProof, settleCheckoutTx } from "@signatory/core";

// \`run\` is the approved run and \`index\` the bill's place in it.
const line = run.lines[index];
const proof = merkleProof(run.digests, index);

// Pin the line, then let Checkout pull the payment: two calls anyone may make, sent as one.
const tx = settleCheckoutTx(deployment.checkout, account, line, run.digests[index], run.root, proof);`;

const MAKE = `make install      # Solidity libraries and JavaScript packages
make test         # 40 contract tests, signed with real ML-DSA-65 keys
make test-fork    # 6 tests against the real tUSD8 code on a fork of Aevum
make compat       # QDay's Go SDK and the browser signer: same key, same signatures
make verify       # rebuild, then show the contracts on Aevum came from this source
make dev          # this site on http://localhost:3000`;

const recorded = (id: string) => evidence.steps.find((step) => step.id === id)?.tx;

/** A value with its copy button, and a line saying what it is: the rows of network facts. */
function Fact({ name, note, value, what, href }: { name: string; note?: ReactNode; value: string; what: string; href?: string | null }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        {href ? (
          <a href={href} target="_blank" rel="noreferrer">
            <span className="figure">{value}</span>
          </a>
        ) : (
          <span className="figure">{value}</span>
        )}
        <Copy text={value} what={what} />
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}

function Contract({ name, shown, note, address }: { name: string; shown?: ReactNode; note: string; address: string }) {
  return (
    <div>
      <dt>{shown ?? name}</dt>
      <dd>
        <AddressLink address={address} form="full" />
        <Copy text={address} what={`the address of ${name}`} />
        <small>{note}</small>
      </dd>
    </div>
  );
}

export default function DevelopersPage() {
  const pin = recorded("pin-1002");
  const pull = recorded("inv-1002");
  return (
    <div className={`desk ${shell.desk}`}>
      <div className={`plate ${shell.sheet}`}>
        <Header current="developers" />
        <main id="main" className={shell.document}>
          <nav className={shell.contents} aria-label="On this page">
            <p className="legend quiet">On this page</p>
            <ol>
              <li>
                <a href="#try">Try it here</a>
              </li>
              <li>
                <a href="#quickstart">Quickstart</a>
              </li>
              <li>
                <a href="#accept">Take payments</a>
              </li>
              <li>
                <a href="#forms">What an account accepts</a>
              </li>
              <li>
                <a href="#network">Network and addresses</a>
              </li>
              <li>
                <a href="#costs">What it costs</a>
              </li>
              <li>
                <a href="#repository">The repository</a>
              </li>
            </ol>
          </nav>

          <div className={shell.column}>
            <article className={styles.article}>
              <header>
                <h1 className="name title">
                  Check a <span className={styles.together}>post-quantum</span> signature on Aevum in one call.
                </h1>
                <p className="lede">
                  An {ML_DSA_65.name} verifier is live on <Network /> testnet. Signatory accounts use it to guard <Token />, and your
                  contracts and scripts can call it the same way. <strong>Try it here: no install, no wallet, no gas.</strong>
                </p>
              </header>

              <section id="try" className={styles.first} aria-label="Try it here">
                <Playground />
                <p className={styles.fine}>
                  Your browser makes the key and signs; the contract on Aevum answers. The key lives in this page&rsquo;s memory and is gone
                  when you leave. The same three steps as code are the first example below.
                </p>
              </section>

              <section id="quickstart" aria-labelledby="quickstart-title">
                <h2 id="quickstart-title" className="name heading">
                  Quickstart
                </h2>
                <p className="prose">
                  Node 22 and pnpm{REPO ? "" : ", from the repository\u2019s root"}. The first example only reads from Aevum, so it needs no
                  key and no gas.
                </p>
                <Code code={QUICKSTART} language="sh" />
                <Code code={PRINTS} language="text" />
                <p className="prose">
                  That is all of <code>scripts/src/examples/verify.ts</code>: a key, a signature, one call.
                </p>
                <Code code={exampleSource("verify")} language="ts" name="verify.ts" />

                <p className="prose">Three more sit in the same folder. Each is one file, and each has been run against Aevum.</p>
                <ol className={styles.examples}>
                  <li>
                    <h3 className="name">Find a key&rsquo;s account</h3>
                    <p className="prose">
                      It only reads. An account&rsquo;s address follows from its key, so it is known before the account exists; this prints
                      its balance and every run it has approved, from the chain alone.
                    </p>
                    <p className={styles.command}>
                      <code>pnpm example:account</code>
                      <Copy text="pnpm example:account" what="the command" />
                    </p>
                    <details className={styles.source}>
                      <summary>Read account.ts</summary>
                      <Code code={exampleSource("account")} language="ts" name="account.ts" />
                    </details>
                  </li>
                  <li>
                    <h3 className="name">Pay once</h3>
                    <p className="prose">
                      It sends one transaction, to the token itself. The signature travels with the payment, and tUSD8 has it checked before
                      it moves anything.
                    </p>
                    <p className={styles.command}>
                      <code>MNEMONIC=&quot;…&quot; GAS_KEY=0x… pnpm example:pay</code>
                      <Copy text={'MNEMONIC="..." GAS_KEY=0x... pnpm example:pay'} what="the command" />
                    </p>
                    <p className={styles.ran}>
                      <StateGlyph kind="done" />
                      <span>Mined when we ran it</span>
                      <span className="figure">{integer(RAN.pay.gas)} gas</span>
                      <TxLink hash={RAN.pay.hash} />
                    </p>
                    <details className={styles.source}>
                      <summary>Read pay.ts</summary>
                      <Code code={exampleSource("pay")} language="ts" name="pay.ts" />
                    </details>
                  </li>
                  <li>
                    <h3 className="name">Approve a run, settle a line</h3>
                    <p className="prose">
                      It sends two transactions. One signature approves a list of bills, and the 3.7 million gas of checking it is paid
                      once. Each bill then settles on its own, with a Merkle proof and no key at all.
                    </p>
                    <p className={styles.command}>
                      <code>MNEMONIC=&quot;…&quot; GAS_KEY=0x… pnpm example:run</code>
                      <Copy text={'MNEMONIC="..." GAS_KEY=0x... pnpm example:run'} what="the command" />
                    </p>
                    <p className={styles.ran}>
                      <StateGlyph kind="done" />
                      <span>Approved</span>
                      <span className="figure">{integer(RAN.approve.gas)} gas</span>
                      <TxLink hash={RAN.approve.hash} />
                    </p>
                    <p className={styles.ran}>
                      <StateGlyph kind="done" />
                      <span>Settled</span>
                      <span className="figure">{integer(RAN.settle.gas)} gas</span>
                      <TxLink hash={RAN.settle.hash} />
                    </p>
                    <details className={styles.source}>
                      <summary>Read run.ts</summary>
                      <Code code={exampleSource("run")} language="ts" name="run.ts" />
                    </details>
                  </li>
                </ol>
                <p className={styles.fine}>
                  <code>MNEMONIC</code> is an account&rsquo;s key: <Link href="/app">the app</Link> shows a demo account&rsquo;s under
                  &ldquo;Show the mnemonic&rdquo;. <code>GAS_KEY</code> is any Aevum testnet key holding a little tQDAY, which{" "}
                  <a href={FAUCET} target="_blank" rel="noreferrer">
                    QDay&rsquo;s faucet
                  </a>{" "}
                  gives out. Whoever submits a payment pays its gas, and that need not be the payer.
                </p>
              </section>

              <section id="accept" aria-labelledby="accept-title">
                <h2 id="accept-title" className="name heading">
                  Take payments from an account
                </h2>
                <p className="prose">
                  tUSD8 is Circle&rsquo;s FiatToken v2.2. When the payer is a contract, its EIP-3009 functions ask that contract whether the
                  signature is good, and a Signatory account answers by checking {ML_DSA_65.name}.{" "}
                  <strong>A contract that takes tUSD8 through EIP-3009 can already be paid by one.</strong> The token is not modified, and
                  neither is yours.
                </p>

                <h3 className="name">Your function passes the signature on as bytes</h3>
                <p className="prose">
                  Nothing to change. The bytes are longer than an elliptic-curve signature: {integer(ML_DSA_65.signatureBytes + 1)} for a
                  single payment, a few hundred for a line of an approved run.
                </p>
                <Code code={PASS_THROUGH} language="solidity" />

                <h3 className="name">Your function takes v, r and s</h3>
                <p className="prose">
                  So does <code>Checkout</code> from the organizers&rsquo; starter kit, and it is paid here as it is. The payer approves the
                  bill as a line of a run. Anyone may then call <code>pin</code> on the account, which records that this exact payment
                  belongs to the run. From then on the account says yes to any 65 bytes for that payment and for no other, so Checkout is
                  called with v, r and s all zero.
                </p>
                <Code code={PINNED} language="ts" />
                {pin && pull && (
                  <p className={styles.fine}>
                    In the recorded run: pinned in <TxLink hash={pin.hash} /> for {integer(BigInt(pin.gasUsed))} gas, then pulled by
                    Checkout in <TxLink hash={pull.hash} /> for {integer(BigInt(pull.gasUsed))}.
                  </p>
                )}
              </section>

              <section id="forms" aria-labelledby="forms-title">
                <h2 id="forms-title" className="name heading">
                  What an account accepts
                </h2>
                <p className="prose">
                  tUSD8 hands the account its own digest for the payment and the signature bytes it was given. The account reads them as one
                  of three things.
                </p>
                <div className="scroll-x">
                  <table className={`table ${styles.forms}`}>
                    <thead>
                      <tr>
                        <th scope="col">The bytes</th>
                        <th scope="col">Stand for</th>
                        <th scope="col">The account checks</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row">0x01 ‖ signature</th>
                        <td data-label="Stand for">
                          one payment, signed by the account key over <code>Authorize(digest)</code>
                        </td>
                        <td data-label="The account checks">the {ML_DSA_65.name} signature, in that transaction: about 3.7M gas</td>
                      </tr>
                      <tr>
                        <th scope="row">0x02 ‖ abi.encode(root, proof, release)</th>
                        <td data-label="Stand for">a line of a run the key approved earlier</td>
                        <td data-label="The account checks">a Merkle proof against the stored root; no signature is checked again</td>
                      </tr>
                      <tr>
                        <th scope="row">any 65 bytes</th>
                        <td data-label="Stand for">a line that was pinned beforehand</td>
                        <td data-label="The account checks">that the digest is pinned to a run that is still live</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="prose">
                  Every digest the key signs is EIP-712, bound to the chain and to the account: domain <code>Signatory Account</code>,
                  version <code>1</code>. <code>Authorize</code> wraps the token&rsquo;s digest for one payment. <code>PaymentRun</code>{" "}
                  commits to the token, the Merkle root of the lines, the hash of their invoice references, their total and count, an
                  expiry, and an optional key that must release each line. The functions that build them are in <code>packages/core</code>.
                </p>
                <p className="prose">
                  <strong>Keys come from QDay&rsquo;s PQC SDK.</strong> A key is derived from a BIP-39 mnemonic exactly as the SDK derives
                  it, so the Go SDK, the command-line signer in <code>signer/</code> and this site&rsquo;s browser signer make the same key
                  from the same words, and each accepts the others&rsquo; signatures. <code>make compat</code> checks that, on-chain
                  included.
                </p>
              </section>

              <section id="network" aria-labelledby="network-title">
                <h2 id="network-title" className="name heading">
                  Network and addresses
                </h2>
                <dl className={styles.facts}>
                  <Fact
                    name="Chain ID"
                    note={
                      <>
                        <Network quiet /> testnet
                      </>
                    }
                    value={String(chain.id)}
                    what="the chain ID"
                  />
                  <Fact name="RPC" note="HTTPS only, legacy transactions, 1 gwei" value={RPC} what="the RPC address" />
                  <Fact name="Explorer" value={explorer.base} what="the explorer address" href={explorer.base} />
                  <Contract
                    name={`${ML_DSA_65.name} verifier`}
                    note="eth-act/ml-dsa-fv v3, unmodified. Call it with public key ‖ signature ‖ message."
                    address={deployment.verifier}
                  />
                  <Contract
                    name="SignatoryFactory"
                    note="createAccount(publicKey, brake, salt) and predict(keyHash, brake, salt)"
                    address={deployment.factory}
                  />
                  <Contract name="Account implementation" note="every account is a small proxy to it" address={deployment.implementation} />
                  <Contract
                    name="tUSD8"
                    shown={<Token quiet />}
                    note={`the organizers’ token: 6 decimals, EIP-712 domain ${TUSD8_DOMAIN.name} / ${TUSD8_DOMAIN.version}`}
                    address={deployment.token}
                  />
                  <Contract name="Checkout" note="from the organizers’ starter kit, unmodified" address={deployment.checkout} />
                </dl>
                <p className={styles.fine}>
                  Ours were deployed through the standard CREATE2 deployer with salt 0, so each address follows from its bytecode.{" "}
                  <Link href="/evidence#contracts">The record</Link> links the deployments, and <code>make verify</code> rebuilds them from
                  source.
                </p>
              </section>

              <section id="costs" aria-labelledby="costs-title">
                <h2 id="costs-title" className="name heading">
                  What it costs
                </h2>
                <p className="prose">
                  Gas used by mined transactions on Aevum testnet, where gas is 1 gwei of test tQDAY. A lattice signature is expensive to
                  check, which is why a run checks one for many bills.
                </p>
                <div className="scroll-x">
                  <table className={`table ${styles.costs}`}>
                    <thead>
                      <tr>
                        <th scope="col">Action</th>
                        <th scope="col" className="num">
                          Gas
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row">One {ML_DSA_65.name} signature check</th>
                        <td className="num">about 3,710,000</td>
                      </tr>
                      <tr>
                        <th scope="row">One payment, its signature checked in the same transaction</th>
                        <td className="num">3,870,986</td>
                      </tr>
                      <tr>
                        <th scope="row">Approve a run of 3 lines</th>
                        <td className="num">3,970,627</td>
                      </tr>
                      <tr>
                        <th scope="row">Approve a run of 96 lines</th>
                        <td className="num">4,852,039</td>
                      </tr>
                      <tr>
                        <th scope="row">Settle a line directly, with its Merkle proof</th>
                        <td className="num">{integer(RAN.settle.gas)}</td>
                      </tr>
                      <tr>
                        <th scope="row">Settle a line through Checkout, pinned and pulled in one transaction</th>
                        <td className="num">198,409</td>
                      </tr>
                      <tr>
                        <th scope="row">Stop a line with the brake</th>
                        <td className="num">56,469</td>
                      </tr>
                      <tr>
                        <th scope="row">Open an account, storing its {integer(ML_DSA_65.publicKeyBytes)}-byte public key</th>
                        <td className="num">625,593</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className={styles.fine}>
                  Paying 96 bills one signature at a time would cost about 375 million gas. As one run it costs about 24 million.
                </p>
              </section>

              <section id="repository" aria-labelledby="repository-title">
                <h2 id="repository-title" className="name heading">
                  The repository
                </h2>
                <p className="prose">
                  The contracts are built with Foundry, the command-line signer is Go on QDay&rsquo;s SDK, and everything else is
                  TypeScript. MIT licensed.
                </p>
                <Code code={MAKE} language="sh" />
                <dl className={styles.facts}>
                  <div>
                    <dt>
                      <code>contracts/</code>
                    </dt>
                    <dd>
                      <span>SignatoryAccount, SignatoryFactory and their tests; the verifier and Checkout, both unmodified</span>
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <code>packages/core/</code>
                    </dt>
                    <dd>
                      <span>digests, Merkle tree, key derivation, chain reads and transaction builders, used by every example here</span>
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <code>signer/</code>
                    </dt>
                    <dd>
                      <span>new-mnemonic, public-key, sign and verify on the command line, on QDay&rsquo;s PQC SDK</span>
                    </dd>
                  </div>
                  <div>
                    <dt>
                      <code>docs/</code>
                    </dt>
                    <dd>
                      <span>how it works, the threat model, and the record of every transaction</span>
                    </dd>
                  </div>
                </dl>
                <div className={styles.onward}>
                  <Link href="/app" className="btn primary">
                    Open the app <Onward />
                  </Link>
                  <Link href="/evidence" className="btn">
                    Read the record
                  </Link>
                  {REPO && (
                    <a href={REPO} className="btn" target="_blank" rel="noreferrer">
                      Source
                    </a>
                  )}
                </div>
              </section>
            </article>
          </div>
        </main>
      </div>
    </div>
  );
}
