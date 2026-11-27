# For judges

Signatory is a tUSD8 business account on QDay Aevum that only an ML-DSA-65 key can spend from. One signature by that key approves a batch of supplier bills; Aevum verifies it on-chain before tUSD8 moves anything, and each bill then settles on that approval through the Checkout from QDay's starter kit, with no further signature.

This page lists what to look at for each of the challenge's seven criteria. Everything it points to is either in this repository or a transaction on Aevum testnet.

## The short path

| Minutes | Do this | You will have seen |
|---|---|---|
| 1 | Open `/drill`, press **Run the drill live** | A stolen ECDSA key drain an ordinary wallet, then fail against the account, in four mined transactions |
| 1 | Open `/app` (**Try the guided payment demo** on the landing page), press **Start the guided demo** (with the demo wallet, or after **Connect wallet**, top right, with your own) | In about a minute, with no further click: a key made in your browser, an account opened and funded, three bills approved on-chain by one post-quantum signature, and the first paid through the starter kit's Checkout. It ends on that bill's receipt, with **View payment receipt on Aevum**, and one sentence saying what Aevum verified |
| 1 | In the same app, the three things the guide lists, in its order: **Try it** (raise the second bill to 100 times its amount), **Pay** the second bill, **Stop** the third | One claim, shown twice through the same Checkout calls: Aevum accepts the second bill as approved and the contract rejects it with only the amount changed, its own reason shown. Then that bill paid with no further signature, with its receipt; then the brake. Every step has a bill to work on |
| 1 | Open `/developers`, press **Sign it and ask Aevum**, then the three buttons under it | The verifier contract on Aevum accept a signature made in your browser, and refuse it once the message, the signature or the key is altered. These are reads: no gas, no key of yours |
| 1 | Open `/evidence` | Nineteen recorded transactions re-read from the chain by your own browser |

If the hosted relayer has used its daily budget, or the server or Aevum's RPC does not answer, the app says which, keeps the key made in your browser, and offers **Retry connection** and **View a recorded run** (the record page, which says it is a recording). The drill page can replay its recorded run, and the evidence page verifies as usual. `make dev` runs the same site locally.

## Innovation and originality (20)

- **The account is a signer, not a spender.** It holds no transfer logic. It answers tUSD8's own ERC-1271 question, "is this signature valid for this payer?", with a lattice signature check, so the unmodified token does the moving. [docs/HOW_IT_WORKS.md §1](docs/HOW_IT_WORKS.md)
- **Post-quantum authorization that is enforced on-chain**, not checked off-chain and trusted. The check is transaction [`0x915fee6b…5ff66a`](https://explorer-test.qday.info/tx/0x915fee6bfc51b9536a1f2fa8b55fd29b25f0aab80bde891393b37c423a5ff66a): 3,309 bytes of ML-DSA-65 in calldata, verified by a contract, then a tUSD8 transfer.
- **Payment runs** make a 3.7M-gas signature check affordable: one signature approves a Merkle root of EIP-3009 authorizations and each line settles later for about a twentieth of the cost. [§4](docs/HOW_IT_WORKS.md)
- **Pinning** lets a contract that only accepts 65-byte signatures, the organizers' own Checkout, be paid by a post-quantum account without changing a byte of it. [§3](docs/HOW_IT_WORKS.md)
- **The brake**: an elliptic-curve key that is safe to keep because the worst a forger can do with it is stop payments. [§5](docs/HOW_IT_WORKS.md)

## UX and presentation (15)

- The whole flow runs in a browser with **no wallet extension and no gas**. A visitor's key is made and kept in their browser; the server only ever receives signatures.
- **Two ways in, and neither needs gas.** A demo wallet made in the browser needs nothing installed. A visitor's own wallet connects from the usual place, the top right of the app: a list shows the wallets found in the browser (anything that announces itself by EIP-6963, or sets `window.ethereum`) and where to get the popular ones, and on a phone it opens the page inside the wallet's app. The wallet funds the account with one typed signature and holds the brake, and the page shows that it still cannot spend from the account. The post-quantum key is never taken from the wallet.
- **Checked against the real MetaMask extension** (13.58, two fresh installs), not only a stand-in: connect, add the network, the funding signature, a stop, a freeze after unlocking, and the forged transfer, which Aevum refuses. That run found that MetaMask approves an account network by network, so the app asks for the network before the account; asked the other way round, MetaMask shows the account and then refuses to sign.
- **One click reaches the whole flow, and the first screen leads with it.** On a 390 by 844 phone the button starts at 514px, directly under a two-sentence introduction (it was at 758px). The guided demo works the page's own controls in order and says what each step is, with a link to each transaction and its gas as a detail. It ends on the paid bill's receipt (invoice, payee, amount, **View payment receipt on Aevum**) and one sentence saying what Aevum verified, then lists three exercises in an order in which each still has a bill to work on. It can be paused and continued, and stepping through by hand is still there.
- The app says what will be signed before it is signed (lines, total, Merkle root, expiry, the digest itself) and what each transaction cost after it is mined.
- Every state a payment can be in is visible and named: not due yet, approved, paid, canceled, stopped, expired. **"Paid" is said only once tUSD8's own record of the transfer is found**, and "Canceled" once its record of a cancellation is: both use up the authorization's nonce, so the nonce alone is never taken as proof of payment. Both states are read back from the chain on every visit.
- Repeated controls say which invoice they act on ("Settle invoice INV-…-102", "Stop invoice INV-…-103", "Receipt for invoice …").
- **A transaction can be followed from the moment it is sent.** As soon as the relayer answers with a hash the app shows it as pending, with a link to the explorer, and keeps the hash through a reload. A pending transaction, a confirmed payment, a mined revert and an RPC that cannot be asked are four different messages; "Check again" only asks Aevum about the same hash.
- **A visitor's own wallet is told what it can fund before anything happens.** The first screen says which bills its balance pays for (a wallet with 0.009 tUSD8 covers only the bill due two minutes later, so the guided demo would have nothing to pay at once) and offers the demo wallet in one click; stepping through by hand stays open.
- **The network and the money carry their own marks.** "Built on" and QDay's logo sit beside the wordmark on every page. QDay's round icon stands before the network's name on each page's first screen, in the app's environment line and in the wallet panel. The USD8 mark stands before tUSD8 on the balance, in the receipt, at the head of each column of amounts and in every sentence that states an amount. Both are QDay's own published files, unchanged; tUSD8 has no icon of its own, so it carries the one QDay's portal shows for USD8. [NOTICE.md](NOTICE.md)
- The site is one visual system, a star atlas of a lattice, in a dark edition for the landing and drill pages and a light one for the app, the developers' guide and the record. It works on a phone, with a keyboard, and with reduced motion. [web/DESIGN.md](web/DESIGN.md)
- Its motion explains rather than decorates. On the landing page the pointer is a measuring instrument: it reveals each lattice point's cell and finds the nearest point, which is the problem the key hides. Figures are drawn in the order they mean, and in the drill the forged request visibly runs to the account and stops.

## Technical quality and platform integration (15)

- **Aevum-specific engineering.** Aevum runs the Shanghai EVM; the build fails if any contract uses a later opcode. Transactions are legacy type, and deployment is deterministic (CREATE2, salt 0), so the addresses follow from the bytecode and the app works out an account's address without asking the chain. Aevum answers `eth_getLogs` for at most 1,000 blocks, so the app finds the transaction that paid or canceled a bill by reading the nonce's state at a few past blocks (the node keeps history) until one log query covers the change: three rounds for a span of a million blocks, then kept in the browser.
- **The deployment can be checked against the source.** The explorer cannot verify contracts at the moment; `make verify` rebuilds them and shows that each address on Aevum is the one this source gives, and that the code at each address equals the build. It only reads.
- **tUSD8 used as designed**: EIP-3009 with both signature encodings, ERC-1271 payers, nonces burned by the token. The fork tests run against the real tUSD8 code. `make test-fork`
- **The organizers' Checkout**, unmodified, is the settlement path for runs.
- **A developer's way in.** `/developers` checks a signature against the verifier contract from the page itself, and `pnpm example:verify` does the same from a terminal with no key and no gas. Four examples in [scripts/src/examples](scripts/src/examples) are the files the page prints, and each has been run against Aevum.
- **QDay's PQC SDK** produced every signature in the recorded evidence. `make compat` shows the SDK, the browser signer and the on-chain verifier agree on keys and signatures.
- **Tests**: 40 contract tests signed with real ML-DSA-65 keys (including the verifier's 57 upstream vectors), 6 fork tests, 22 TypeScript tests; CI runs all of them. `make check`
- **Order IDs that cannot collide.** The starter kit's Checkout records each order ID once, for whoever pays it first. Each bill's ID is a hash of the full account address, the run's number and the line's place; the short reference a person reads ("INV-8DAD-101") is worked out from the same three things. Two accounts that share their first four hex characters were run on a local fork and both settled their first invoice.
- The verifier's origin, hash and proof status are written down rather than assumed. [contracts/verifier/PROVENANCE.md](contracts/verifier/PROVENANCE.md)

## Real-world utility (15)

- The object is one a finance team already knows: **an accounts-payable run**. Approve a batch of supplier bills once; each bill carries its payee, amount, due date and invoice reference; bills can be post-dated and stopped.
- Invoice references are **under the signature**, so whoever submits a run cannot relabel a payment, and reconciliation can trust the on-chain record.
- A run can name a **release key** for a program or an AI agent that may trigger approved payments inside their dates and can do nothing else. [§6](docs/HOW_IT_WORKS.md)
- Settling needs no signature and **anyone may submit it**, including the payee, so a payee is never waiting on the payer's infrastructure.
- **Moving in** is one transfer from the wallet a business already has. From then on that wallet's key is of no use to a thief.

## Safety, trust and controls (15)

- [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) lists sixteen attacks with the test or the mined transaction that demonstrates each outcome, and a table of what each key holder can and cannot do.
- **Five rejections are on-chain**, sent on purpose and mined: a rewritten payee, a replayed payment, a replayed approval, a stopped line, and an ECDSA key trying to spend. [docs/EVIDENCE.md](docs/EVIDENCE.md), steps 5, 10, 11, 13 and 15
- **Controls**: stop a line, stop a run, freeze the account, rotate the key, replace the brake. A freeze signature cannot be replayed, and only the post-quantum key lifts a freeze.
- **The relayer holds no authority.** It is asked to submit what the visitor signed and simulates it first; it cannot alter, redirect or forge anything, and every transaction can be submitted by someone else.
- **The guided tamper test proves one claim.** While the second bill is payable, the app simulates it through Checkout exactly as approved and shows that Aevum accepts it, then changes only the amount and asks again through the same calls. The exercise is complete only when the contract rejects the changed payment; a network failure is said as one, and tests nothing. The panel under the runs tries the other changes (another recipient, a forged elliptic-curve signature), each after the same first question. "Rejected by contract", "Network unavailable" and "Wallet request declined" are different messages.
- **No payment is sent twice.** A retry only reads. An action whose transaction is still out is not offered again, and the relayer answers a repeated identical request with the hash of the transaction it already sent.
- **What is not covered is stated**, on the site and in the threat model: the chain's and the token's own keys are still elliptic-curve, the verifier is borrowed, nothing is audited.

## Demo (10)

- The drill and the app submit **real transactions on Aevum testnet**, each linked to the organizers' explorer as it is mined.
- The demo is open to anyone, with per-visitor limits and a daily gas budget. When the budget is spent, the site says so and offers the recorded run instead.
- The evidence page does not ask to be believed: it fetches all nineteen receipts from Aevum in the visitor's browser and compares outcome and gas with the record.

## Documentation (10)

| | |
|---|---|
| [README.md](README.md) | what it is, addresses, how to run it |
| [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) | the mechanism, the digests, the costs |
| [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) | the claim, the attacks, the limits |
| [docs/EVIDENCE.md](docs/EVIDENCE.md) | every recorded transaction, generated from `evidence/*.json` |
| [contracts/verifier/PROVENANCE.md](contracts/verifier/PROVENANCE.md) | where the verifier bytecode comes from and what its proof covers |
| [NOTICE.md](NOTICE.md) | third-party code and licenses |
| `/developers` on the site | a live signature check, four runnable examples, taking payment in a contract, addresses and gas |

## What this entry does not claim

- That Aevum or tUSD8 are post-quantum. Only this account's spending authority is.
- That a quantum computer was involved. The drill is handed a private key.
- That anything here is audited, or that the test balances are usage or revenue.
