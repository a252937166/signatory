# How Signatory works

A Signatory account holds tUSD8 and has no ECDSA owner. Its only authority is an ML-DSA-65 key (FIPS 204), and every use of that key is checked by a contract on Aevum. The account never moves tokens itself: tUSD8 moves them, after asking the account whether the payment is authorized.

## 1. tUSD8 already asks contracts for their signature

tUSD8 on Aevum is Circle's FiatToken v2.2. Its signed-transfer functions (EIP-3009) and `permit` (EIP-2612) check a signature like this:

- if `from` is an ordinary address, recover an ECDSA signer and compare;
- if `from` is a contract, call `from.isValidSignature(digest, signature)` (ERC-1271) and accept whatever the contract accepts.

Both forms of each function behave this way: the one that takes `bytes signature` and the older one that takes `(v, r, s)`. So a contract that holds tUSD8 decides for itself what a valid signature is. Signatory's answer is "an ML-DSA-65 signature by the key stored in this account".

```
payer's device                Aevum
──────────────                ─────────────────────────────────────────────────────────────
ML-DSA-65 key  ── signs ──▶   tUSD8.transferWithAuthorization(from = account, …, signature)
                                 │  is this authorized?
                                 ▼
                              account.isValidSignature(digest, signature)
                                 │  publicKey ‖ signature ‖ message
                                 ▼
                              ML-DSA-65 verifier  ──▶  1
                                 │
                              tUSD8 moves the money and burns the nonce
```

No wrapper contract touches the funds, and nothing about tUSD8 is modified. Any app that already takes tUSD8 authorizations can be paid from a Signatory account.

## 2. The account

`contracts/src/SignatoryAccount.sol`, created by `SignatoryFactory.sol`.

- **The key is on-chain.** The 1,952-byte public key is stored as the code of a small data contract, which is cheap to read. `publicKey()` returns it.
- **The address comes from the key.** `factory.predict(keyHash, brake, salt)` gives the address before the account exists, so it can receive tUSD8 first. Creation needs no signature: every parameter is part of the address, so whoever submits it cannot change what is created.
- **Nobody owns it.** There is no owner, no admin and no upgrade path. Accounts are minimal clones of one implementation whose verifier address is fixed.

## 3. Three ways the account says yes

`isValidSignature(digest, signature)` accepts three kinds of `signature`.

| Kind | `signature` | What it authorizes | ML-DSA-65 check |
|---|---|---|---|
| Inline | `0x01 ‖ ML-DSA-65 signature` over `Authorize(digest)` | exactly this digest | in this call, about 3.7M gas |
| Run line | `0x02 ‖ abi.encode(root, proof, releaserSignature)` | a line of a run the key approved earlier | none here |
| Pinned | any 65 bytes | a digest previously shown to be a line of an approved run | none here |

**Inline** is one signature for one payment. The transaction goes to the token; the signature is 3,309 bytes where an ECDSA signature would be 65.

**Run lines** are how one signature pays many bills (section 4).

**Pinned** exists for apps that only accept a 65-byte `(v, r, s)`, which cannot carry a Merkle proof. The organizers' starter-kit `Checkout.payWithAuthorization` is one. `pin(root, digest, proof, releaserSignature)` records on-chain that `digest` is a line of the approved run `root`; from then on tUSD8's `(v, r, s)` path gets a yes for that digest, whatever the 65 bytes are. Pinning needs no signature and grants nothing the approval did not: the digest already commits to the payee, amount, dates and nonce, and tUSD8 burns the nonce when the payment settles.

## 4. Payment runs: sign once, pay many

A run is a list of lines. Each line is an ordinary EIP-3009 authorization drawn on the account:

```solidity
struct Line {
    address to;          // payee, or a contract that pulls the money (Checkout)
    uint256 value;
    uint64  validAfter;  // tUSD8 refuses the payment before this time
    uint64  validBefore; // and from this time on
    bytes32 nonce;       // tUSD8 allows each nonce once
    bool    pull;        // false: TransferWithAuthorization, true: ReceiveWithAuthorization
    bytes32 ref;         // reference for the books: an invoice number, or the Checkout order id
}
```

`approveRun(token, lines, notAfter, releaser, memo, signature)` does the following, in this order:

1. computes, for every line, the digest tUSD8 will later present for it;
2. builds the Merkle root of those digests, the total of the amounts and the hash of the references;
3. checks one ML-DSA-65 signature over `PaymentRun(token, root, refs, total, lines, notAfter, releaser, memo)`;
4. stores the run and emits one `LineAuthorized` event per line.

Nothing moves at approval. Afterwards each line settles on its own:

- a direct line: anyone calls `tUSD8.transferWithAuthorization(…, 0x02 ‖ proof)`;
- a Checkout line: anyone calls `pin` and then `Checkout.payWithAuthorization(orderId, account, amount, …, 0, 0, 0)`.

Because the contract rebuilds everything from the lines, the total in the event is computed, not declared, and a relayer cannot relabel a line: the references are covered by the signature. Because the events carry every field needed to settle, a payee can collect their own payment, and a second device holding the same key sees the same state, without any server.

Dates are enforced by tUSD8 itself. A line with `validAfter` in the future is a post-dated payment: it is approved today and cannot be collected until its date.

### Invoice numbers and order IDs

A Checkout line's `ref` is the order ID the starter kit's Checkout records the payment under, and Checkout records an order ID once, for whoever pays it first. The app derives each line's ID from the full account address, the run's number and the line's place in it (`invoiceId` in `packages/core/src/payments.ts`), so no two accounts can produce the same one. The short reference a person reads, such as `INV-8DAD-102`, is worked out from the same three things (`invoiceLabel`); it repeats between accounts that share four hex characters, but the ID never does. References written as text before this, and the scripts' own, still read as their text.

### Reading what became of a line

tUSD8 marks a nonce as used when it pays the authorization, and also when the authorizer cancels it (`cancelAuthorization`, which a Signatory account can sign with its key). `authorizationState(account, nonce)` therefore says only that a line can no longer be paid, not that it was. The token's events tell the two apart: `AuthorizationUsed` for a transfer, `AuthorizationCanceled` for a cancellation.

Aevum answers `eth_getLogs` for at most 1,000 blocks, and a line may settle days after its approval. `findNonceUse` in `packages/core/src/reads.ts` first reads `authorizationState` at 15 blocks spread across the span since approval (the node answers for past blocks, in one batch), keeps the stretch where the nonce changed, and repeats until one log query covers it: three rounds for a span of a million blocks, then two log queries. A line is "paid" only when the `AuthorizationUsed` event is found, "canceled" only when `AuthorizationCanceled` is, and "closed" while neither has been read yet. What is found never changes, so the app keeps it in the browser; without it, the same answer is read from the chain again.

### What it costs

Measured on Aevum testnet; transaction hashes are in [EVIDENCE.md](EVIDENCE.md).

| Operation | Gas |
|---|---|
| One ML-DSA-65 verification, 32-byte message (contract test) | 3,707,858 |
| Inline payment on the token | 3,870,986 |
| Approve a run of 3 lines | 3,970,627 |
| Approve a run of 96 lines | 4,852,039 |
| Settle a direct line with a proof (fork test, real tUSD8) | 133,494 |
| Pin a line | 61,295 |
| `Checkout.payWithAuthorization` for a pinned line | 156,232 |
| Pin and Checkout payment in one transaction (Multicall3) | 198,409 |
| Stop a line with the brake's signature | 56,469 |
| Create an account (new key / key already stored) | 625,593 / 184,697 |
| Deploy the verifier, once per chain | 5,085,568 |

Each further line adds about 9,500 gas to an approval. Paying 96 Checkout bills one signature at a time would take about 96 × 3.9M = 375M gas. As one run it took 4.85M to approve and takes 0.2M per bill to settle: 24M in total, about 15 times less, and no single transaction is large. On Aevum's prover, `zkevm_estimateCounters` put one verification at about 3.4% of the per-batch step limit.

## 5. Stopping is cheaper than paying

An account may have a **brake**: an ordinary address fixed at creation. The brake, or the ML-DSA-65 key, can:

- `stopLine(digest)`: stop-payment on one authorization, whether a run line or an inline payment not yet collected;
- `stopRun(root)`: stop every unsettled line of a run, including a run that has been signed but not yet submitted;
- `freeze()`: make the account refuse everything.

The brake can do nothing else. It cannot pay, approve, unfreeze or change keys. Only the ML-DSA-65 key can `unfreeze()` or replace the brake with `setBrake()`.

This is the rule the design follows throughout: a weaker key may only make the account safer. If the brake's ECDSA key is ever forged, the attacker can stop payments, which is a nuisance the owner ends by replacing the brake. They cannot take a cent.

## 6. A release key, for agents

A run can name a `releaser`. Each of its lines then also needs that key's ordinary ECDSA signature over `Release(digest)` before it settles.

This splits authority the way a careful finance team does. The ML-DSA-65 key approves the envelope once: which payees, how much, between which dates. A program or an AI agent holding the release key decides when each bill is actually let go, for example after matching a delivery note. If the agent is compromised or talked into something, the worst it can do is release a payment that was already approved, to the payee it was approved for, inside its date window. It cannot pay anyone else or any other amount.

## 7. Rotation and other calls

- `rotateKey(newKey, oldSignature, newSignature)` replaces the key. The new key must sign too, so the account cannot be handed to a key nobody can sign with. Rotation voids every run approved under the old key.
- `execute(calls, deadline, signature)` makes arbitrary calls from the account under one ML-DSA-65 signature and a nonce, for everything signed transfers do not cover: other tokens, allowances, recovery. The evidence run uses it once to approve and call the starter kit's `Checkout.pay` in a single transaction.

## 8. What the key signs

Every digest is EIP-712 typed data in the account's own domain (`Signatory Account`, version `1`, chain id, account address), so a signature is bound to one chain and one account.

| Type | Signed by | Purpose |
|---|---|---|
| `Authorize(bytes32 digest)` | ML-DSA-65 key | approve one digest inline; `digest` is tUSD8's own digest for the payment |
| `PaymentRun(address token, bytes32 root, bytes32 refs, uint256 total, uint256 lines, uint64 notAfter, address releaser, bytes32 memo)` | ML-DSA-65 key | approve a run |
| `Release(bytes32 digest)` | releaser (ECDSA) | let one approved line settle |
| `StopLine(bytes32 digest)`, `StopRun(bytes32 root)`, `Freeze(uint256 epoch)` | brake (ECDSA) or ML-DSA-65 key | stop things |
| `Unfreeze(uint256 epoch)`, `SetBrake(address brake, uint256 nonce)`, `RotateKey(bytes32 newKeyHash, uint256 epoch)`, `Execute(Call[] calls, uint256 nonce, uint256 deadline)` | ML-DSA-65 key | administer the account |

The message handed to ML-DSA-65 is the 32-byte digest, signed with an empty context string, which is what `pqc.Signer.Sign` in QDay's SDK does.

## 9. Keys come from QDay's SDK

`signer/` is a small command-line tool on `qday-pqc-sdk`. It derives the ML-DSA-65 key from a BIP-39 mnemonic with the SDK's `GenerateFromMnemonic` and signs with `Sign`. Every signature in the recorded evidence run was made this way.

The browser cannot link liboqs, so the web app derives the same key in JavaScript: the first 32 bytes of `SHAKE256("qday-pqc-sdk/v1/" ‖ "ML-DSA-65" ‖ 0x00 ‖ BIP-39 seed)` are the FIPS 204 key-generation seed. `make compat` checks, for fresh mnemonics, that both derive the same public key, that each verifies the other's signatures, and that the verifier on Aevum accepts both.

The same mnemonic also gives the ordinary wallet a company has today (BIP-44, `m/44'/60'/0'/0/0`). That is the migration path: one set of words, the wallet you have and the account that outlives its curve. In the web app a visitor can instead connect the browser wallet they already use as that ordinary wallet; the ML-DSA-65 key is then still generated on its own, never derived from the wallet.

## 10. From a contract to the precompile

The verifier is called with `publicKey ‖ signature ‖ message` and answers with the word 1, the calling convention proposed for an ML-DSA precompile in EIP-8355. QDay's roadmap puts ML-DSA precompiles in Phase 2. When one exists on Aevum, a new account implementation that points at it is the only change; the 3.7M gas of today's verification becomes whatever the precompile charges, and nothing else in this design moves.

Where the verifier comes from, and what we did and did not check about it, is in [contracts/verifier/PROVENANCE.md](../contracts/verifier/PROVENANCE.md). What this design does not protect is in [THREAT_MODEL.md](THREAT_MODEL.md).
