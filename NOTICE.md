# Third-party notices

Signatory is MIT licensed (see [LICENSE](LICENSE)). It was built during the Aevum Builder Challenge #1 window and stands on the work below.

## Code and artifacts included in this repository

| What | Where | From | License |
|---|---|---|---|
| ML-DSA-65 verifier bytecode, unmodified | `contracts/verifier/mldsa65-v3.hex` | [eth-act/ml-dsa-fv](https://github.com/eth-act/ml-dsa-fv) at `2483b01`, `MlDsaOpt/65/v3/opt.hex` | Apache-2.0 (`contracts/verifier/LICENSE-ml-dsa-fv`) |
| ML-DSA-65 test vectors, unmodified | `contracts/test/fixtures/mldsa65-calldata.txt` | eth-act/ml-dsa-fv, `vectors/mldsa65/calldata.txt` | Apache-2.0 |
| `Checkout.sol`, unmodified | `contracts/src/vendor/aevum-starter-kit/Checkout.sol` | [qday-io/aevum-starter-kit](https://github.com/qday-io/aevum-starter-kit) at `e87bcff`, `contracts/src/Checkout.sol` | MIT, © 2026 PQA Labs (`contracts/src/vendor/aevum-starter-kit/LICENSE`) |
| Shanghai opcode check | `tools/check-shanghai.mjs` | qday-io/aevum-starter-kit, `tools/check-shanghai.mjs` | MIT, © 2026 PQA Labs |
| The marks of six wallets (MetaMask, OKX Wallet, Rabby, Coinbase Wallet, Trust Wallet, TokenPocket), unmodified apart from whitespace | `web/src/components/wallet/marks.ts` | [0xa3k5/web3icons](https://github.com/0xa3k5/web3icons) 4.0.61, `svgs/wallets/background/` | MIT, © 2024 0xa3k5 (`web/src/components/wallet/LICENSE-web3icons`). Each mark is the trademark of its wallet and appears only to name that wallet in the app's list |

The relayer's design (simulate first, rate limits in memory, one nonce-managed account) follows the starter kit's `web/src/app/api/relay/route.ts`; the code here is our own.

## Marks of the network and its token

These two marks are not ours and are not covered by this repository's MIT license. They belong to their owners and appear only to name the network this entry is built on and the token it pays in. No license for them is published; they were copied from QDay's own public sites on 2026-11-26. Signatory is an entry in QDay's Aevum Builder Challenge and is not a QDay product.

| What | Where | From |
|---|---|---|
| QDay's logo (the ring and the word "DAY"), its four paths unmodified; the fill is set to one of the two colours QDay publishes it in, white and `#0055FF`. The round icon is the same ring on a disc of that blue, in the proportions of QDay's own round icon | `web/src/components/platform/Marks.tsx`, `web/brand/og-source.html`, `web/.impeccable/design.json` | `portal.qday.info/assets/QDaylogoasset/qday-logo-h-blue.svg` and `qday-logo-h-white.svg`; the Aevum faucet serves the white file as `faucet.qday.info/qday-logo.svg`. Round icon: `portal.qday.info/assets/QDaylogoasset/qday-logo.svg` |
| The USD8 token icon, the file unmodified (a 52px copy of it is embedded in the design tooling's previews). tUSD8 has no icon of its own: neither the Aevum faucet nor the explorer shows one, so it carries the icon QDay's portal shows for USD8 | `web/src/components/platform/usd8-icon-128x128.png`, `web/.impeccable/design.json` | `portal.qday.info/assets/token-icons/usd8-icon-128x128.png` |

## Used as dependencies, not copied

| Project | Version | License | Used for |
|---|---|---|---|
| [qday-io/qday-pqc-sdk](https://github.com/qday-io/qday-pqc-sdk) | `d702532` | no license file published at that commit; imported as a Go module, not redistributed | ML-DSA-65 keys and signatures in `signer/` |
| [liboqs](https://github.com/open-quantum-safe/liboqs) and liboqs-go | 0.16.0 | MIT | the cryptography behind the SDK |
| OpenZeppelin Contracts | v5.1.0 (git submodule) | MIT | `Clones`, `ECDSA`, `MerkleProof`, `SafeERC20` |
| forge-std | v1.9.6 (git submodule) | MIT or Apache-2.0 | contract tests |
| @noble/post-quantum, @noble/hashes | 0.7.1, 2.4.0 | MIT | ML-DSA-65 in the browser, SHAKE256 |
| @scure/bip39, @scure/bip32 | 2.4.0 | MIT | mnemonics |
| viem | 2.58 | MIT | chain access |
| next, react, react-dom | 16.4.6, 19.2.0 | MIT | the web app |
| tsx, typescript | 4.23, 5.9 | MIT, Apache-2.0 | scripts and type checking |

Fonts used by the web app are loaded through `next/font` from Google Fonts under the SIL Open Font License; they are named in `web/DESIGN.md`.

Their own dependencies carry their own licenses: `pnpm licenses list` prints them all.
