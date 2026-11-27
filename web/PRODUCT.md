# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) with server routes for the relayer, in a pnpm workspace beside the Solidity contracts and the shared TypeScript core (`packages/core`). Confirmed by the user on 2026-11-23 when choosing an open, capped live demo; the organizers' starter kit uses the same framework. Hosting target not yet decided.

## Users

- **First: judges of QDay's Aevum Builder Challenge #1** (organizer PQA Labs). Post-quantum literate. They review many entries on a laptop, a few minutes each, then watch a 3 to 5 minute live demo from the top five. Confirmed as the audience the design serves first when the two conflict.
- **Second: a finance operator** at a company that pays suppliers and staff in tUSD8. Their job: approve a payment run once, release or stop individual bills, and answer "who authorized this, and can it be forged".

## Product Purpose

Signatory is a business payment account for tUSD8 on QDay Aevum. Its spending authority is an ML-DSA-65 (FIPS 204) key that is checked on-chain. It exists so that a broken elliptic-curve key cannot move a company's stablecoin balance.

Success in the hackathon: within a minute a judge sees a real on-chain post-quantum check decide whether tUSD8 moves, and can reproduce it without installing anything.

## Positioning

The account signs; tUSD8 moves the money. tUSD8 is Circle FiatToken v2.2, which asks a contract signer for approval through ERC-1271. A Signatory account answers that question under ML-DSA-65, verified on-chain today, without waiting for QDay's Phase 2 precompile.

On 2026-11-23, 10 of 141 public repositories for this challenge mentioned ML-DSA and none verified it on-chain.

## Operating Context

- **A payment run.** Bills with a payee, an amount, a reference and a date. One approval covers the run; each bill settles on its own date; any bill can be stopped before it settles.
- **The organizers' Checkout.** The starter kit's unmodified `Checkout` contract records orders paid from the account.
- **The organizers' SDK.** Keys and evidence-run signatures come from QDay's Go SDK (`qday-pqc-sdk`). The browser derives the same key from the same mnemonic and the two verify each other's signatures.
- **The Q-Day drill.** An ordinary wallet and a Signatory account hold equal balances. A script that holds the wallet's private key empties the wallet. The same attempt against the account reverts on-chain.
- **Aevum testnet only**, with self-funded test tokens.

## Capabilities and Constraints

- One signature can authorize one payment, sent straight to the token, or a run of up to 256 payments that settle separately.
- Payments can be post-dated, expire, and be stopped. A separate ordinary key (the brake) can stop payments and freeze the account and can do nothing else.
- A run can require a second, ordinary key to release each payment.
- One ML-DSA-65 check costs about 3.7M gas on Aevum; settling a payment of an approved run costs about 0.1M to 0.2M.
- The live demo is open to any visitor, with per-visitor limits and a daily relayer budget of 0.15 tQDAY. Confirmed by the user on 2026-11-23.
- Terminology: account, key, brake, payment run, line, reference, settle, stop, freeze, pin.
- Limits of the claim, to be stated wherever the claim is made: only the account's spending authority is post-quantum. The chain's operators and tUSD8's administrators still use ECDSA. The verifier is third-party bytecode (eth-act/ml-dsa-fv) whose formal proof targets a newer EVM. The drill hands the attacker a private key; no quantum computer is involved.

## Brand Commitments

- **Name: Signatory.** Chosen by the user on 2026-11-23, replacing the working title Lattice.
- **Visual brief from the user:** draw inspiration from the winning entries of Monad's Metropolis hackathon; the final look must be high-end and sophisticated.
- **Voice:** precise and plain; states its own limits.

## Evidence on Hand

- Contracts deployed on Aevum testnet (`deployments/aevum.json`), including the ML-DSA-65 verifier at `0x3066c6fff86d50FcEC743A6CD9f363e710919919`.
- A recorded evidence run with every transaction hash, including the transactions that were meant to fail (`evidence/aevum-testnet.json`).
- Foundry tests against the real tUSD8 code on a fork, and the upstream ML-DSA-65 test vectors.
- Measured gas figures from those tests and from mined transactions.
- Absent, and not to be implied: customers, users, audits, a mainnet deployment, endorsements, or any use of a quantum computer.

## Product Principles

1. Prove it on-chain before claiming it.
2. The account signs; it does not spend.
3. Failures go on the record beside successes.
4. The weakest key may only make things safer.
5. Say what is not protected.
