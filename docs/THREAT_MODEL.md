# Threat model and limits

Signatory makes one claim: **the right to spend a Signatory account's tUSD8 cannot be obtained by breaking an elliptic-curve key.** This document says what that claim rests on, what each key can do, which attacks were tried, and what the claim does not cover.

It is a hackathon prototype on a testnet. It has not been audited.

## What the claim rests on

1. **ML-DSA-65 is unforgeable**, including against quantum computers. It is NIST's FIPS 204 at security category 3, built on the module-LWE and module-SIS lattice problems.
2. **The verifier contract accepts exactly the signatures FIPS 204 accepts.** It is third-party bytecode from eth-act/ml-dsa-fv, used unmodified. Its provenance, its formal proof and that proof's limits are in [contracts/verifier/PROVENANCE.md](../contracts/verifier/PROVENANCE.md).
3. **tUSD8 behaves as FiatToken v2.2**: it asks a contract signer through ERC-1271 and burns each authorization nonce once. The fork tests exercise the real token code.
4. **The account contract is correct.** 40 contract tests and 6 fork tests cover it; nobody independent has reviewed it.
5. **The key stays with its holder.** How a key is stored is outside the contracts. The demo keeps a mnemonic in the browser's local storage, which is acceptable only for test money.

## Who can do what

| Holder of | Can | Cannot |
|---|---|---|
| The ML-DSA-65 key | approve payments and runs, stop, freeze and unfreeze, replace the brake, rotate the key, make arbitrary calls | nothing is out of its reach: it is the account's root authority |
| The brake (an ordinary ECDSA key) | stop a line, stop a run, freeze the account | pay, approve, unfreeze, change any key |
| A run's releaser (an ordinary ECDSA key) | let lines of that one run settle, inside their dates | change a payee or amount, release lines of other runs, approve anything |
| The relayer | submit transactions and pay their gas | alter, forge or redirect anything; it holds no authority at all |
| Anyone | submit a signed approval, settle an approved line, pin a line, create an account | spend |

A relayer can refuse to submit. That delays a payment and nothing more: every transaction here can be submitted by anyone with gas, including the payee.

## Attacks considered

Each row names where the outcome is demonstrated. "Evidence" numbers refer to the steps in [EVIDENCE.md](EVIDENCE.md), which are mined transactions; test names are in `contracts/test/`.

| Attack | Outcome | Demonstrated by |
|---|---|---|
| An attacker holds an ECDSA key (any key, including the wallet a business used before) and signs a transfer out of the account | tUSD8 asks the account; the account has no use for an ECDSA signature; the transfer reverts | Evidence 15; the drill's forged transfer; `test_AnEcdsaKeyCannotSpend`; `test_Fork_RealTokenRejectsAnEcdsaKeyForTheAccount` |
| Change the payee or amount of an approved line and present the genuine proof | the digest changes, so the proof no longer matches; reverts | Evidence 5; `test_ChangingThePayeeOfAnApprovedBillIsRejected` |
| Submit a settled payment again | Checkout refuses the order and tUSD8 has burned the nonce | Evidence 10; `test_AnApprovedBillCannotBePaidTwice` |
| Take another account's Checkout order ID, so that its bill cannot be paid | the starter kit's Checkout records an order ID once; the app derives each ID from the full account address, the run's number and the line, so two accounts cannot produce the same one | `invoiceId` tests in `packages/core/test`; two accounts sharing their first four hex characters both settled their first invoice on a local fork |
| Submit the signed approval again | the account has seen the root | Evidence 11 |
| Relabel a line (same payment, different invoice reference) | the references are under the signature; approval fails | `test_ReferencesAreCoveredByTheSignature` |
| Reuse a signature on another account controlled by the same key, or on another chain | every digest is bound to chain id and account address | `test_InlineSignatureDoesNotCarryToAnotherAccountOfTheSameKey` |
| Settle a stopped line, or any line of a stopped run | refused | Evidence 12 and 13; `test_BrakeStopsOneLineAndNothingElse`; `test_StopRunStopsEveryUnsettledLine` |
| Collect a post-dated line early, or any line after its run expired | tUSD8 enforces the line's dates; the account enforces the run's expiry | `test_PostDatedLineWaitsForItsDate`; `test_RunExpires` |
| The brake key is stolen or forged | the attacker can stop and freeze; cannot pay. The owner replaces the brake, even while frozen | `test_BrakeCannotMoveMoney`; `test_TheKeyCanReplaceACompromisedBrake` |
| A replayed brake signature freezes the account again after it was unfrozen | freeze signatures carry an epoch that advances on unfreeze | `test_AnOldFreezeSignatureCannotRefreeze` |
| The releaser (for example an AI agent) is compromised or manipulated | it can release approved lines to their approved payees inside their dates; it cannot redirect or add payments | `test_RunWithReleaserNeedsAReleaseForEachLine` |
| A run approved before a key rotation is used afterwards | rotation voids earlier runs, pinned lines included | `test_KeyRotationVoidsOldRunsAndOldKey` |
| Someone creates the account first with a different brake | the brake is part of the address: they create a different account | `test_AddressDependsOnlyOnKeyBrakeAndSalt` |
| Rotate to a key nobody holds, locking the account | the new key must sign the rotation | `test_KeyRotationVoidsOldRunsAndOldKey` |
| A malicious relayer submits a signed run the owner changed their mind about | the brake can stop a root before it is submitted; it can then never be approved | `test_ARootStoppedBeforeApprovalCanNeverBeApproved` |
| Garbage passed as a signature | rejected without effect | `test_IsValidSignatureRejectsGarbage` |

## What the claim does not cover

**Everything around the account is still elliptic-curve.** Aevum's sequencer and operators, its bridge, and tUSD8's own administrators (owner, pauser, blacklister, minters) authenticate with ECDSA. Someone who forged tUSD8's owner key could replace the token's logic, and no account design on top of the token can stop that. QDay's roadmap moves the chain itself to hybrid and then post-quantum signing in later phases. Until then, Signatory protects one thing: who may authorize spending from this account.

**Payees.** Money paid to an ordinary wallet is protected by that wallet's key from then on.

**The verifier is borrowed, and its proof targets a newer EVM.** See PROVENANCE.md. A flaw there would affect every account. One path in it, reachable with probability around 10⁻³⁶ per key according to upstream, uses an opcode Aevum lacks; on that path a valid signature would be refused, never a bad one accepted.

**Signing happens in ordinary software.** The browser signer is a JavaScript implementation of ML-DSA-65 and the command-line signer uses liboqs. Neither has been reviewed here for side channels, and neither is a hardware-backed key store.

**Approving a digest you cannot read.** The inline path lets the key approve any digest another contract presents. A wallet that asked the user to sign such a digest blindly would be as phishable as any other. The app builds every digest itself from the payment the user sees.

**Cost.** One check is about 3.7M gas. That is fine on Aevum testnet and is the reason for payment runs; it would be expensive on a chain with costly gas until a precompile replaces the contract.

**Privacy.** None. Payees, amounts, dates and references of every approved line are public events.

**The stop is not a recall.** A stop prevents a payment that has not settled. A payment that settled is final.

## About the demo

- The Q-Day drill gives the attacker's script the wallet's private key. That represents the result of running Shor's algorithm on the wallet's public key, which is visible on-chain once the wallet has signed anything. No quantum computer is used, and no claim is made about when one will exist.
- All balances are test tokens from the QDay faucet, moved between wallets this project controls. The demo's bills pay the project's own test merchant so the same funds can be lent to the next visitor. None of it is revenue, volume or usage.
- A visitor to the app may use a demo wallet made in their browser, or connect their own wallet. A connected wallet becomes today's wallet and the account's brake: it signs the transfer that funds the account, it can stop a line or freeze, and it cannot spend from the account. To connect, it is asked to be on Aevum testnet (adding the network if it is new to the wallet) and for its address; a visitor can end that from the app, which also asks the wallet to forget the page. After that it is asked only for typed-data signatures it can display in full, never for a transaction, and never for more than the demo's bills come to (0.03 tUSD8) at a time. The list of wallets shows a wallet's own announced picture only when it is an inline image, so choosing a wallet makes no request to anyone. The account's ML-DSA-65 key is still made in the browser and is not derived from the wallet: a key derived from an elliptic-curve signature would fall with that curve.
- The app never sends one action twice. It keeps a transaction's hash from the moment the relayer answers, through reloads, and only asks Aevum about it again; an action whose transaction is still out is not offered. The relayer answers an identical request with the hash of the transaction it already sent. Before the guided demo opens an account with a visitor's own wallet, the page says which bills that wallet's balance pays for and offers the demo wallet when it cannot pay for all three.
- The app does not overstate what it saw. A bill is shown as paid only once tUSD8's `AuthorizationUsed` event for its nonce is found, and as canceled only once `AuthorizationCanceled` is, since either one uses up the nonce. Its tamper test first simulates the approved payment through the calls that settle it and shows that Aevum accepts it; a changed payment then counts as refused only when a contract reverted, and a network failure or a declined wallet request is reported as testing nothing.
- The hosted relayer, the demo merchant and the drill's two ECDSA wallets are test keys on a server. None of them can move a visitor's account. The drill account's ML-DSA-65 key is not on the server: the bills it pays were approved once, offline, with QDay's SDK.
