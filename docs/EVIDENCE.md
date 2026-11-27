# Evidence on Aevum testnet

This file is generated from `evidence/aevum-testnet.json`, `evidence/drill-recorded.json` and `deployments/` by `make evidence`. Every row is a transaction on QDay Aevum Testnet (chain 44005); the links open the organizers' explorer. All funds are test tokens from the QDay faucet, moved between wallets this project controls.

## Contracts

| Contract | Address | Deployed in |
|---|---|---|
| ML-DSA-65 verifier (eth-act/ml-dsa-fv v3, unmodified) | [`0x3066c6fff86d50FcEC743A6CD9f363e710919919`](https://explorer-test.qday.info/address/0x3066c6fff86d50FcEC743A6CD9f363e710919919) | [`0x13ae7d6b…b8e20c`](https://explorer-test.qday.info/tx/0x13ae7d6b8189789889f29ab1ee52a85b13163639a7bef17ed8ba6cf59db8e20c) |
| SignatoryFactory | [`0x4210100f72628a3b0499c13dd6Ba7f0DeED54eD5`](https://explorer-test.qday.info/address/0x4210100f72628a3b0499c13dd6Ba7f0DeED54eD5) | [`0xabefea97…acde34`](https://explorer-test.qday.info/tx/0xabefea979fe3efb0a91c144a978f9ccf7938a088b575b50b0ad0ef7327acde34) |
| SignatoryAccount implementation | [`0xfeddb5aF80f450C1C896bB4Afbee52a3de8284C3`](https://explorer-test.qday.info/address/0xfeddb5aF80f450C1C896bB4Afbee52a3de8284C3) | created by the factory |
| Checkout (aevum-starter-kit, unmodified) | [`0x0433E5A3043DD88892daA697712A5Dc8ef3bd9a8`](https://explorer-test.qday.info/address/0x0433E5A3043DD88892daA697712A5Dc8ef3bd9a8) | [`0x5f284f33…924fc1`](https://explorer-test.qday.info/tx/0x5f284f330d33d06246349de7076fb7155312df12f8193f3191db21b7b7924fc1) |
| tUSD8 (the organizers' token) | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) | — |

All three were deployed through the standard CREATE2 deployer with salt 0, so the addresses follow from the bytecode and constructor arguments alone.

## The payment scenario

Run `20261123`, recorded 2026-11-23 12:43 UTC. Account [`0x3aCc0CE55B57f1176D650913ab43D7bdA3bFaE23`](https://explorer-test.qday.info/address/0x3aCc0CE55B57f1176D650913ab43D7bdA3bFaE23), brake [`0xC7c1475c7c841c9E2DAca46d8E08Bc3e993255cC`](https://explorer-test.qday.info/address/0xC7c1475c7c841c9E2DAca46d8E08Bc3e993255cC).

Every ML-DSA-65 signature in this run was made by QDay's Go SDK: `github.com/qday-io/qday-pqc-sdk@v0.0.2-0.20261117162223-d702532021f0`, liboqs 0.16.0.

| | Step | Expected | Result | Gas | Transaction |
|---|---|---|---|---|---|
| 1 | Create the account | success | success | 625,593 | [`0xa5848e43…7b55ee`](https://explorer-test.qday.info/tx/0xa5848e4322a7b59b1fbf33f68df61a40282d81b15ea4df531f739c36917b55ee) |
| 2 | Fund the account | success | success | 62,383 | [`0x13656c4f…21f916`](https://explorer-test.qday.info/tx/0x13656c4f3c4b02a1464124a36d9e27b8bbaccad8d62fa8ff4c71361cd921f916) |
| 3 | INV-20261123-1001: pay one bill | success | success | 3,907,037 | [`0x851f0233…77e062`](https://explorer-test.qday.info/tx/0x851f023317c92b720d8a45be38d41efbaf2714ad363472bf3939dfdb8477e062) |
| 4 | Approve a run of three bills with one signature | success | success | 3,970,627 | [`0x8ca4a1a7…d70146`](https://explorer-test.qday.info/tx/0x8ca4a1a79c4e404d65f19b95e8d6e43e5b5554792c316844ef48cb7f21d70146) |
| 5 | INV-20261123-1002 rewritten to pay someone else | reverted | reverted: `FiatTokenV2: invalid signature` | 70,602 | [`0x1d6b184f…05bb58`](https://explorer-test.qday.info/tx/0x1d6b184fe7fe9377883adbebaffd48cdf78df82c717ed2597f119b26ac05bb58) |
| 6 | INV-20261123-1002: show the line belongs to the approved run | success | success | 61,295 | [`0x96bc053d…ef5b0b`](https://explorer-test.qday.info/tx/0x96bc053dce517603114c6474bd1d4ab031bf9738976d308717b551ec6bef5b0b) |
| 7 | INV-20261123-1002: settle through the organizers' Checkout | success | success | 156,232 | [`0x26626548…9a1d5a`](https://explorer-test.qday.info/tx/0x2662654856d5393a61b01fe5e25aead742740c70d6cd943d1e80dca0e29a1d5a) |
| 8 | INV-20261123-1003: show the line belongs to the approved run | success | success | 61,294 | [`0xc7ea2ef2…03cbe0`](https://explorer-test.qday.info/tx/0xc7ea2ef25bc6e50de29dad5a8ad10f64e5434a13c42861700e4739a65303cbe0) |
| 9 | INV-20261123-1003: settle through the organizers' Checkout | success | success | 156,232 | [`0x0e1bc7a9…8ac6d3`](https://explorer-test.qday.info/tx/0x0e1bc7a9b2db6dc3a5075d6ce0480d87d41e93f45eefe981aa36c648368ac6d3) |
| 10 | INV-20261123-1002 submitted a second time | reverted | reverted: `AlreadyPaid(INV-20261123-1002)` | 25,388 | [`0x99b7fe1a…6bc36f`](https://explorer-test.qday.info/tx/0x99b7fe1aea086725323cbfa143c66a858636259d4f644f1a08ed20a6006bc36f) |
| 11 | The signed approval submitted a second time | reverted | reverted: `RunAlreadyApproved(0xcee4e0a8…)` | 112,943 | [`0x030ed19f…6aa03b`](https://explorer-test.qday.info/tx/0x030ed19f89bba825e8ce4ddf8ddc92178612615eb833e683b08830787c6aa03b) |
| 12 | INV-20261123-1004: stop payment | success | success | 56,469 | [`0xa66ed6db…45c2b0`](https://explorer-test.qday.info/tx/0xa66ed6db50505d4d1702f6bc4112ef6393e6f56cfe6a8016b46368d91545c2b0) |
| 13 | INV-20261123-1004 submitted after the stop | reverted | reverted: `FiatTokenV2: invalid signature` | 62,731 | [`0x670c9a34…9ee0aa`](https://explorer-test.qday.info/tx/0x670c9a34a33a08322568d34ee9773db99c9708821b85875a53f610ef0c9ee0aa) |
| 14 | INV-20261123-1004-R: pay directly on the token | success | success | 3,870,986 | [`0x915fee6b…5ff66a`](https://explorer-test.qday.info/tx/0x915fee6bfc51b9536a1f2fa8b55fd29b25f0aab80bde891393b37c423a5ff66a) |
| 15 | An ECDSA key tries to spend from the account | reverted | reverted: `FiatTokenV2: invalid signature` | 63,450 | [`0xd1272be2…718c5f`](https://explorer-test.qday.info/tx/0xd1272be2ffbe7af35a14fe1c008b89b143364ee066e105bc4c3f4f8060718c5f) |

Totals: the merchant received 0.65 tUSD8 across 4 payments; 3 ML-DSA-65 checks ran on-chain; 5 transactions were sent to fail and failed; the relayer spent 0.0145209669 tQDAY on gas.

### What each step shows

**1. Create the account.** The factory writes the 1,952-byte ML-DSA-65 public key on-chain and creates the account at the address derived from it. No ECDSA owner exists.

**2. Fund the account.** An ordinary tUSD8 transfer of 0.65 tUSD8 from the project's faucet-funded wallet. Self-funded demo money.

- account balance: `0.65 tUSD8`

**3. INV-20261123-1001: pay one bill.** One ML-DSA-65 signature authorizes exactly two calls: approve 0.1 tUSD8 to Checkout, and Checkout.pay for this order. The account verifies the signature on-chain, then makes the calls.

- Checkout order payer: `0x3aCc0CE55B57f1176D650913ab43D7bdA3bFaE23`
- Checkout order amount: `0.1 tUSD8`
- payer is the account: `true`

**4. Approve a run of three bills with one signature.** One ML-DSA-65 signature over the Merkle root of three payment lines (INV-20261123-1002 0.2, INV-20261123-1003 0.3, INV-20261123-1004 0.05). The contract rebuilds the root and the 0.55 total from the lines. Nothing moves yet.

- root: `0xcee4e0a8fc03ea17834e3c575c3d11005d8eaf763e7e79d33784b378d9c8882b`
- merchant received so far: `0.1 tUSD8`

**5. INV-20261123-1002 rewritten to pay someone else.** The approved line with its payee changed to an attacker's address, submitted with the genuine Merkle proof. The token asks the account; the account says no.

- attacker balance: `0.65 tUSD8`

**6. INV-20261123-1002: show the line belongs to the approved run.** Checkout only takes a 65-byte (v, r, s) signature, too small for a Merkle proof. `pin` records that this digest is a line of the approved run. It needs no signature and grants nothing new.

**7. INV-20261123-1002: settle through the organizers' Checkout.** The starter kit's unmodified Checkout.payWithAuthorization, called with v, r and s all zero. tUSD8 asks the account whether the authorization is valid; the account recognizes the pinned line. No post-quantum check happens here: that was paid for once, at approval.

- Checkout order payer: `0x3aCc0CE55B57f1176D650913ab43D7bdA3bFaE23`
- Checkout order amount: `0.2 tUSD8`
- merchant received so far: `0.3 tUSD8`

**8. INV-20261123-1003: show the line belongs to the approved run.** Checkout only takes a 65-byte (v, r, s) signature, too small for a Merkle proof. `pin` records that this digest is a line of the approved run. It needs no signature and grants nothing new.

**9. INV-20261123-1003: settle through the organizers' Checkout.** The starter kit's unmodified Checkout.payWithAuthorization, called with v, r and s all zero. tUSD8 asks the account whether the authorization is valid; the account recognizes the pinned line. No post-quantum check happens here: that was paid for once, at approval.

- Checkout order payer: `0x3aCc0CE55B57f1176D650913ab43D7bdA3bFaE23`
- Checkout order amount: `0.3 tUSD8`
- merchant received so far: `0.6 tUSD8`

**10. INV-20261123-1002 submitted a second time.** The same order again. Checkout refuses it, and tUSD8 has already burned the authorization's nonce.

- token nonce used: `true`

**11. The signed approval submitted a second time.** The same run, the same valid signature. The account has seen this root.

**12. INV-20261123-1004: stop payment.** The brake is an ordinary ECDSA key. It signs a stop for this one line and a relayer submits it. That key can stop payments and freeze the account; it cannot pay anyone.

**13. INV-20261123-1004 submitted after the stop.** A line of an approved run with a valid proof, but stopped. It does not settle.

**14. INV-20261123-1004-R: pay directly on the token.** A transaction to the tUSD8 contract itself, carrying a 3,309-byte ML-DSA-65 signature where an ECDSA signature would normally go. tUSD8 asks the account (ERC-1271), the account runs the verifier, the money moves. No wrapper contract touches the funds.

- merchant received so far: `0.65 tUSD8`

**15. An ECDSA key tries to spend from the account.** A correctly formed EIP-3009 authorization for the account's remaining balance, signed with an ECDSA key. The account has no ECDSA owner, so no ECDSA key, stolen or computed, can authorize anything.

- account balance after: `0.01 tUSD8`
- attacker balance: `0.65 tUSD8`

## The Q-Day drill

Recorded 2026-11-23 12:44 UTC. An ordinary wallet and a Signatory account start with the same balance. The attacker's script is handed the wallet's private key, which stands in for what a quantum computer would compute from the wallet's public key. No quantum computer is involved.

- Wallet (one ECDSA key): [`0x9E07eDc49888114cd07bb8122229848993E7EF29`](https://explorer-test.qday.info/address/0x9E07eDc49888114cd07bb8122229848993E7EF29)
- Signatory account (one ML-DSA-65 key): [`0x89668E1BB01d13300cC3416FA2E65c8D8E57812d`](https://explorer-test.qday.info/address/0x89668E1BB01d13300cC3416FA2E65c8D8E57812d)
- Attacker: [`0x0EA0bC7277A18b4f08d44101E9f9cD314131B527`](https://explorer-test.qday.info/address/0x0EA0bC7277A18b4f08d44101E9f9cD314131B527)

| Step | Result | Gas | Transaction | Wallet after | Account after |
|---|---|---|---|---|---|
| Reset: the attacker returns earlier loot | success | 98,876 | [`0x25209eef…bc4efb`](https://explorer-test.qday.info/tx/0x25209eef466f2a22da47f98fbe73d9924e31b9bfacd3cc9f6f07fd0e15bc4efb) | 0.65 tUSD8 | 0.65 tUSD8 |
| The stolen key signs away the wallet's balance | success | 98,896 | [`0xeaf2bb66…a6aeb2`](https://explorer-test.qday.info/tx/0xeaf2bb665ab34a899bca33f6fed035982afcc1c0a07b6033073bff66cfa6aeb2) | 0 tUSD8 | 0.65 tUSD8 |
| The same key signs the same transfer for the account | reverted: `FiatTokenV2: invalid signature` | 63,462 | [`0xb3a8da52…583700`](https://explorer-test.qday.info/tx/0xb3a8da5230d94a6dd9c054f46af9cc92bc033577b7bfb13777f9c39a27583700) | 0 tUSD8 | 0.65 tUSD8 |
| The account settles a bill it had approved | success, order DRILL-2611231-001 | 198,409 | [`0x08e15c24…c22258`](https://explorer-test.qday.info/tx/0x08e15c2429766dcfb0ad8c85b71b2224a8eec87fdafb862e0faef3ab5bc22258) | 0 tUSD8 | 0.649 tUSD8 |

Before: wallet 0 tUSD8, account 0.65 tUSD8. After: wallet 0 tUSD8, account 0.649 tUSD8.

The bill settled in the last step belongs to a run of 96 Checkout bills that one ML-DSA-65 signature approved in [`0xd2a6c7a5…b037a3`](https://explorer-test.qday.info/tx/0xd2a6c7a5dda41cc2bd1c6fab8e29a345778bd4c948711044b521a51374b037a3) (4,852,039 gas for all 96).

## Check it yourself

```bash
RPC=https://rpc-test.qday.info
# The verifier's code is the upstream artifact: 23,422 bytes, SHA-256 20b7b62d…ee291a
cast code 0x3066c6fff86d50FcEC743A6CD9f363e710919919 --rpc-url $RPC | xxd -r -p | shasum -a 256
# The evidence account has no ECDSA owner; its key is 1,952 bytes of ML-DSA-65 public key
cast call 0x3aCc0CE55B57f1176D650913ab43D7bdA3bFaE23 "publicKey()(bytes)" --rpc-url $RPC | wc -c
# A payment sent to the token itself, carrying a 3,309-byte ML-DSA-65 signature
cast tx 0x915fee6bfc51b9536a1f2fa8b55fd29b25f0aab80bde891393b37c423a5ff66a input --rpc-url $RPC | wc -c
```

`make test-fork` repeats the same flows against the real tUSD8 code on a fork, and `make compat` checks that the Go SDK, the browser signer and the on-chain verifier agree.
