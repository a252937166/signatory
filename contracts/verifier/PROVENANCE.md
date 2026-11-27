# The ML-DSA-65 verifier: where it comes from

`mldsa65-v3.hex` is the runtime bytecode of an ML-DSA-65 (FIPS 204) signature verifier for the EVM. This project did not write it and has not changed it.

| | |
|---|---|
| Source | [eth-act/ml-dsa-fv](https://github.com/eth-act/ml-dsa-fv), file `MlDsaOpt/65/v3/opt.hex` |
| Commit | `2483b01eba979610fc845ce617af61fb5df93401` (2 November 2026) |
| License | Apache-2.0, copied here as `LICENSE-ml-dsa-fv` |
| Size | 23,422 bytes of runtime code |
| SHA-256 of the hex file | `00d80d9705f83e6ba7bb7ad457d27013163b75a57b7cde99f3f23c949cb53a3b` |
| SHA-256 of the runtime bytes | `20b7b62dbeccab0b5255fb8202c37233611b10aeb7bb9dd4010d2f2817ee291a` |
| On Aevum testnet | `0x3066c6fff86d50FcEC743A6CD9f363e710919919` |

The hex file's hash is the one upstream pins for this artifact (`V3_SHA256[65]` in its `scripts/opt_selftest.py`). `scripts/src/deploy.ts` refuses to deploy a file with any other hash, and `test/Verifier.t.sol` checks the hash of the bytes the tests run.

## Interface

The contract takes `publicKey (1,952 bytes) ‖ signature (3,309 bytes) ‖ message` as calldata and returns one 32-byte word: 1 if FIPS 204 `ML-DSA.Verify` accepts the signature with an empty context string, 0 otherwise. This is the calling convention proposed for an ML-DSA precompile in [EIP-8355](https://eips.ethereum.org/EIPS/eip-8355). It has no storage, no owner and no upgrade path.

## Why version 3 and not the newest

Upstream's current version (v4) uses the `MCOPY` opcode throughout. Aevum runs the Shanghai EVM, which does not have `MCOPY`, so v4 cannot run there. Version 3 was also formally verified upstream before v4 replaced it.

## What we checked ourselves

- **Upstream's test vectors, on Shanghai rules.** `test/Verifier.t.sol` runs all 57 vectors of upstream's `vectors/mldsa65/calldata.txt` (15 valid, 42 invalid) against this bytecode with `evm_version = "shanghai"`. All give the expected answer.
- **Signatures from QDay's SDK.** `make compat` signs with `qday-pqc-sdk` (liboqs 0.16.0) and with the browser signer, and asks the deployed contract on Aevum to verify both.
- **Cost on Aevum.** One verification of a 32-byte message used 3,707,858 gas in tests; mined transactions that include one used 3.87M to 3.97M in total. Aevum's `zkevm_estimateCounters` put a verification at about 3.4% of the per-batch step limit.

## What to keep in mind

- **The proof is for a newer EVM.** Upstream's Lean proof of this bytecode is stated against Osaka semantics. Aevum is Shanghai. The opcodes this bytecode uses behave the same in both, with the one exception below, but that statement is ours and is backed by the test vectors, not by the proof.
- **One path uses an opcode Aevum lacks.** Version 3 contains two `MCOPY` instructions, both on the path taken when expanding the public key's matrix needs a sixth block of SHAKE output for one polynomial. Upstream puts the chance at about 10⁻³⁸ per polynomial; a key has 30. On Aevum that path would hit an invalid opcode, the call would fail, and the account would treat the signature as invalid. So the failure direction is safe (nothing is wrongly accepted), and it depends only on the public key: a key either never takes that path or always does. The console checks a signature against the chain before sending anything, so an affected key would be caught before it held money.
- **It is third-party code holding up the whole claim.** If this verifier accepted a signature it should not, every account would be affected. We rely on upstream's proof, upstream's vectors and our own tests; none of that is an audit of the deployed bytes by an independent party.
- **Replaceable by design.** Accounts call the verifier at an address fixed in their implementation. When QDay ships its ML-DSA precompile, a new implementation pointing at it needs no other change.
