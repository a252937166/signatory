# Signatory

**Approve three supplier bills with one post-quantum signature.** Signatory is a tUSD8 business account on QDay Aevum whose spending key is ML-DSA-65 (FIPS 204). Nothing leaves the account unless that key approved it, and the approval is verified on-chain, by a contract on Aevum, before tUSD8 moves anything. One signature can approve a whole batch of bills; each bill then settles on that approval alone, through the Checkout from QDay's starter kit, with no further signature. An elliptic-curve key cannot spend from the account, however that key was obtained.

Built for the [Aevum Builder Challenge #1](https://dorahacks.io/hackathon/qday/detail). Testnet only, unaudited: [what it does not cover](docs/THREAT_MODEL.md#what-the-claim-does-not-cover) is part of the submission.

> **Live demo:** https://signatory.axiqo.xyz, on Aevum testnet. Its footer links the exact commit it was built from. `make dev` runs the same site locally.

![The landing page: a lattice drawn as a star chart, with the account's key ringed](docs/img/landing.png)

## If you have three minutes

1. **Run the Q-Day drill** (`/drill`). Two treasuries hold the same balance: an ordinary wallet and a Signatory account. An attacker is handed the wallet's private key, which stands in for what a quantum computer would compute from its public key. Four transactions are mined on Aevum while you watch: the two balances are made equal, the wallet is drained, the same forged transfer against the account reverts inside tUSD8, and the account then pays a bill it had approved.
2. **Try the guided payment demo** (`/app`) and press **Start the guided demo**. In about a minute it makes a key in your browser, opens an account, borrows 0.03 test tUSD8, has Aevum verify one signature that approves three supplier bills, and pays the first through the starter kit's Checkout. It ends on that bill's receipt (invoice, payee, amount, **View payment receipt on Aevum**) and a sentence saying what Aevum verified, then lists three things to do in order: try to raise the second bill to 100 times its amount (Aevum is asked about it through the same Checkout calls, first as approved, which it accepts, then raised, which the contract rejects), pay it as approved, and stop the third. Every transaction shows as pending, with its hash, from the moment it is sent, and keeps that hash through a reload. It runs with a demo wallet made in your browser, so there is no wallet extension, no sign-up and no gas: a relayer submits what you sign and cannot change it. Or press **Connect wallet** at the top right, where apps keep it, and pick yours from the list: MetaMask, OKX Wallet, Rabby, Coinbase Wallet, Trust Wallet, TokenPocket, or any other wallet your browser has. It is asked for Aevum testnet and for its address, then funds the account with one signature and holds its brake; it cannot spend from the account. Before anything is opened or signed, the page says which bills its balance pays for, and offers the demo wallet in one click when it cannot pay for all three.
3. **Read the record** (`/evidence`, or [docs/EVIDENCE.md](docs/EVIDENCE.md)). Nineteen recorded transactions, each linked to the organizers' explorer. The page re-reads every receipt from Aevum in your browser and tells you whether it still matches.

| The drill | The app |
|---|---|
| ![The drill: the wallet is emptied, the forged transfer against the account is refused](docs/img/drill.png) | ![The app after its guided demo: the paid bill's receipt, what Aevum verified, and the next things to try, one already refused by the contract](docs/img/app.png) |
| **The record** | **For developers** |
| ![The record: every recorded transaction, re-read from Aevum in the browser](docs/img/evidence.png) | ![The developers page: a signature checked on Aevum from the browser, then refused once it is altered](docs/img/developers.png) |

## If you write code

The site's `/developers` page checks an ML-DSA-65 signature on Aevum from your browser: it makes a key, signs your message, asks the verifier contract, and then lets you alter the message, the signature or the key and ask again. The same thing from a terminal, in a clone of this repository, needs Node 22 and pnpm, and no key or gas:

```sh
pnpm install
pnpm example:verify      # prints "the signed message: true", then "another message: false"
```

Four examples sit in [scripts/src/examples](scripts/src/examples), each one short file that has been run against Aevum:

| Example | What it does | Sends |
|---|---|---|
| `pnpm example:verify` | makes a key, signs, and asks the verifier contract | nothing |
| `pnpm example:account` | finds a key's account and reads its balance and runs | nothing |
| `pnpm example:pay` | one payment whose signature is checked in the same transaction | 1 transaction |
| `pnpm example:run` | approves two bills with one signature, then settles the first | 2 transactions |

A contract that takes tUSD8 through EIP-3009 can already be paid by a Signatory account: tUSD8 asks the payer contract whether the signature is good, so neither the token nor the receiving contract changes. The developers page shows both cases, a function that forwards `bytes` and one that only takes `(v, r, s)` like the organizers' Checkout.

[JUDGING.md](JUDGING.md) maps the challenge's seven criteria to the places in this repository that answer them.

## What is on Aevum testnet (chain 44005)

| Contract | Address |
|---|---|
| ML-DSA-65 verifier ([eth-act/ml-dsa-fv](https://github.com/eth-act/ml-dsa-fv) v3, unmodified) | [`0x3066c6fff86d50FcEC743A6CD9f363e710919919`](https://explorer-test.qday.info/address/0x3066c6fff86d50FcEC743A6CD9f363e710919919) |
| SignatoryFactory | [`0x4210100f72628a3b0499c13dd6Ba7f0DeED54eD5`](https://explorer-test.qday.info/address/0x4210100f72628a3b0499c13dd6Ba7f0DeED54eD5) |
| SignatoryAccount implementation | [`0xfeddb5aF80f450C1C896bB4Afbee52a3de8284C3`](https://explorer-test.qday.info/address/0xfeddb5aF80f450C1C896bB4Afbee52a3de8284C3) |
| Checkout (the organizers' starter kit, unmodified) | [`0x0433E5A3043DD88892daA697712A5Dc8ef3bd9a8`](https://explorer-test.qday.info/address/0x0433E5A3043DD88892daA697712A5Dc8ef3bd9a8) |
| tUSD8 (the organizers' token) | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |

Three transactions worth opening:

- [`0x915fee6b…5ff66a`](https://explorer-test.qday.info/tx/0x915fee6bfc51b9536a1f2fa8b55fd29b25f0aab80bde891393b37c423a5ff66a): one tUSD8 payment authorized by an ML-DSA-65 signature, checked in the same transaction (3,870,986 gas).
- [`0x8ca4a1a7…d70146`](https://explorer-test.qday.info/tx/0x8ca4a1a79c4e404d65f19b95e8d6e43e5b5554792c316844ef48cb7f21d70146): one signature approving a run of three bills (3,970,627 gas); each bill then settles through the organizers' Checkout for 156,232.
- [`0xd1272be2…718c5f`](https://explorer-test.qday.info/tx/0xd1272be2ffbe7af35a14fe1c008b89b143364ee066e105bc4c3f4f8060718c5f): an ECDSA key tries to spend from the account and tUSD8 reverts with `invalid signature`.

All 19 recorded transactions, with gas and outcomes, are in [docs/EVIDENCE.md](docs/EVIDENCE.md). Every ML-DSA-65 signature in that record was produced by QDay's own Go SDK.

The explorer cannot verify contract source at the moment, so `make verify` does it by hand: it rebuilds the contracts and checks that each address on Aevum is the one its creation code gives (they were all deployed through the standard CREATE2 deployer with salt 0) and that the code at each address equals the build. The verifier is compared byte for byte with the upstream artifact.

## How it works

tUSD8 is Circle's FiatToken v2.2. Its signed-transfer functions (EIP-3009, EIP-2612) accept a contract as the payer and ask that contract, through ERC-1271, whether the signature is good. A Signatory account answers by checking a lattice signature. So the account never "sends" money: tUSD8 moves it, unmodified, once the account says yes.

```mermaid
sequenceDiagram
    participant K as Payer's key (ML-DSA-65)
    participant T as tUSD8 (unmodified)
    participant A as Signatory account
    participant V as ML-DSA-65 verifier
    K->>T: transferWithAuthorization(from = account, signature)
    T->>A: isValidSignature(digest, signature)?
    A->>V: public key, signature, message
    V-->>A: valid
    A-->>T: yes
    T->>T: move tUSD8, burn the nonce
```

The account says yes in three ways:

| | The signature carries | Signature check |
|---|---|---|
| **One payment** | an ML-DSA-65 signature: 3,309 bytes where an ECDSA one would be 65 | in the same transaction, about 3.7M gas |
| **A line of an approved run** | a Merkle proof that the line belongs to the run | none: it was paid for once, at approval |
| **A pinned line** | any 65 bytes, for apps that accept nothing longer | none: the line was shown to belong to the run beforehand |

**Payment runs** are what make this usable. One signature approves the Merkle root of a list of EIP-3009 authorizations (payee, amount, dates, invoice reference). Each line then settles on its own, on its own date, with no further signature, and anyone may submit it. A line can be post-dated; tUSD8 itself refuses to pay it early.

**Pinning** is how the organizers' unmodified `Checkout` is paid. Checkout only takes a 65-byte `(v, r, s)` signature, too small for a Merkle proof, so `pin` records beforehand that a line belongs to an approved run and the account then recognizes it.

**The brake** is an ordinary ECDSA key that can stop a line, stop a run or freeze the account, and can do nothing else. Stopping costs about 56,000 gas. Forging the brake gains an attacker only the power to stop payments; the ML-DSA-65 key replaces it.

The full description, including what each digest binds and how keys are derived, is in [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md). The attacks considered, with the test or transaction that demonstrates each outcome, are in [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## What it uses from the organizers

- **tUSD8** as the only asset: EIP-3009 transfers with ERC-1271 contract signers, on the token as deployed.
- **The starter kit's `Checkout`**, byte for byte, as the order record that the runs settle through.
- **QDay's PQC SDK** ([qday-io/qday-pqc-sdk](https://github.com/qday-io/qday-pqc-sdk)) for keys and signatures. `signer/` is a small command-line signer built on it, and `make compat` shows that the SDK and the browser signer derive the same key from the same mnemonic, verify each other's signatures, and both verify on-chain.
- **Aevum testnet** for every contract and every settlement, and the organizers' explorer for every link.

Aevum runs the Shanghai EVM, so the build checks that no compiled contract uses a later opcode (`tools/check-shanghai.mjs`, from the starter kit).

## Measured on Aevum

| Action | Gas |
|---|---|
| One ML-DSA-65 signature check | about 3.71M |
| One payment, signature checked in the same transaction | 3,870,986 |
| Approve a run of 3 lines / of 96 lines | 3,970,627 / 4,852,039 |
| Settle one line through Checkout (pin and pay in one transaction) | 198,409 |
| Stop a line | 56,469 |
| Open an account (stores the 1,952-byte public key) | 625,593 |

Paying 96 bills one signature at a time would cost about 375M gas; as one run it costs about 24M.

## Run it yourself

Needs Node 22, pnpm 12 and [Foundry](https://getfoundry.sh). Go 1.21+ and CMake are only needed for the command-line signer.

```sh
git clone --recurse-submodules https://github.com/a252937166/signatory.git && cd signatory
make install      # Solidity libraries and JavaScript packages
make build        # compile, then check for opcodes Aevum lacks
make test         # 40 contract tests, signed with real ML-DSA-65 keys
make test-fork    # 6 tests against the real tUSD8 code on a fork of Aevum
make test-core    # 22 TypeScript tests: Merkle tree, digests, addresses, invoice IDs, finding a payment
make verify       # rebuild, then show the contracts on Aevum were created from this source
make dev          # the web app on http://localhost:3000, reading Aevum testnet
```

Without any keys the site is read-only: it shows live chain data, replays the recorded drill and re-verifies the evidence. To let it submit transactions, give the server the test keys listed in [.env.example](.env.example) (a relayer with a little tQDAY, a merchant with a little tUSD8, the drill's two wallets), exported in the environment. On macOS, `make KEYS=scripts/with-keys.sh dev` reads them from the keychain so they never sit in a file.

To rehearse against a private copy of Aevum instead:

```sh
make fork                      # anvil fork of Aevum testnet, chain 440050, in one terminal
make deploy-fork && make dev-fork
```

Other targets (`make signer`, `make compat`, `make evidence`, `make drill`, `make check`) are listed by `make help`.

### Hosting

The web app is a standard Next.js server (`pnpm build`, then `pnpm --filter web start`). The relayer's rate limits and daily budget live in the server's memory, so run it as one long-lived process rather than on serverless functions. Set `NEXT_PUBLIC_SITE_URL` to the public address, and `TRUSTED_IP_HEADER` to the header your proxy sets with the visitor's address.

For a small host, `NEXT_OUTPUT=standalone pnpm build` also writes `web/.next/standalone`, the server with only the files it needs: copy `web/.next/static` to `web/.next/standalone/web/.next/static`, ship the `standalone` folder, and start it with `node web/server.js`. Setting `NEXT_PUBLIC_REPO_URL` and `NEXT_PUBLIC_COMMIT_SHA` at build time makes the site link its own source at that commit. The hosted demo runs this way behind Nginx, with the four test keys in an environment file only the service can read.

## Repository

```
contracts/     SignatoryAccount, SignatoryFactory, KeyStore and their tests;
               the verifier bytecode and the starter kit's Checkout, both unmodified
packages/core/ digests, Merkle tree, key derivation, chain reads and transaction builders,
               shared by the web app and the scripts
signer/        command-line signer on QDay's PQC SDK (Go)
scripts/       deployment, the recorded evidence run, the drill, the compatibility check,
               and four runnable examples
web/           the site: landing, drill, app, developers' guide, record; relayer and faucet routes
deployments/   addresses on Aevum testnet
evidence/      the recorded transactions, as JSON; docs/EVIDENCE.md is generated from them
docs/          how it works, threat model, evidence
```

## Limits

- **Only the account's spending authority is post-quantum.** Aevum's operators and tUSD8's administrators still sign with elliptic curves.
- **The verifier is third-party bytecode, used unmodified.** Its formal proof targets a newer EVM than Aevum runs; [PROVENANCE.md](contracts/verifier/PROVENANCE.md) says exactly what that means here.
- **The drill hands over a private key. It does not break one,** and nothing here says when a quantum computer will be able to.
- **This is test money on a testnet,** moved between wallets this project controls. Nothing here has been audited.
- **Connecting your own wallet was run end to end with one real wallet,** the MetaMask extension (13.58). Other browser wallets are reached through the same two standards (EIP-1193, EIP-6963) and were exercised with a scripted stand-in only. A phone wallet is used from inside its own browser; there is no WalletConnect pairing.

## License and credits

MIT, see [LICENSE](LICENSE). Everything here was written during the challenge window except the third-party code and dependencies credited in [NOTICE.md](NOTICE.md): the ML-DSA-65 verifier from eth-act/ml-dsa-fv (Apache-2.0), the starter kit's `Checkout` and opcode check (MIT, PQA Labs), OpenZeppelin Contracts, six wallet marks from web3icons (MIT), and the libraries listed there. QDay's logo and the USD8 token icon, which the site shows to name the network and its test token, belong to their owners and are not under this license; NOTICE.md says where each came from.
