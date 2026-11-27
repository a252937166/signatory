/**
 * Approve a run of two bills with one signature, then settle the first. The signature is
 * checked once, at approval (about 4M gas); settling a line needs no key at all.
 *
 *   MNEMONIC="..." GAS_KEY=0x... pnpm example:run
 *
 * MNEMONIC is the account's key and GAS_KEY pays the gas, as in pay.ts.
 */
import { createPublicClient, createWalletClient, http, zeroHash } from "viem";
import type { Address, Hex } from "viem";
import { mnemonicToAccount, privateKeyToAccount } from "viem/accounts";
import { aevumTestnet, deployment, predictAccount, readTokenDomain } from "@signatory/core";
import { approveRunTx, directLine, merkleProof, planRun, refOf } from "@signatory/core";
import { pqSign, runDigest, settleDirectTx, walletFromMnemonic, type Tx } from "@signatory/core";

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}. See the top of this file.`);
  return value;
}

const client = createPublicClient({ chain: aevumTestnet, transport: http() });
const sender = privateKeyToAccount(need("GAS_KEY") as Hex);
const submitter = createWalletClient({ account: sender, chain: aevumTestnet, transport: http() });

async function submit(label: string, tx: Tx, gas?: bigint) {
  // Simulate first: a refusal then costs nothing.
  await client.call({ account: sender.address, ...tx, gas });
  const hash = await submitter.sendTransaction({ ...tx, gas, type: "legacy" });
  const receipt = await client.waitForTransactionReceipt({ hash });
  console.log(`${label}: ${receipt.status}, ${receipt.gasUsed} gas`);
  console.log(`  https://explorer-test.qday.info/tx/${hash}`);
}

const wallet = walletFromMnemonic(need("MNEMONIC"));
const brake = mnemonicToAccount(need("MNEMONIC"), { addressIndex: 1 }).address;
const account = await predictAccount(client, deployment.factory, wallet.keyHash, brake, zeroHash);
const payee = (process.env.PAYEE ?? deployment.merchant) as Address;

// 1. The bills. Each line is an EIP-3009 authorization: a payee, an amount, dates, a reference.
const now = (await client.getBlock()).timestamp;
const hour = { validAfter: 0n, validBefore: now + 3_600n };
const lines = [
  directLine(payee, 1_000n, `RUN-${now}-1`, hour),
  directLine(payee, 2_000n, `RUN-${now}-2`, hour),
];

// 2. One signature over the Merkle root of the lines, their total, their references, the expiry.
const token = await readTokenDomain(client, deployment.token);
const terms = { notAfter: hour.validBefore, memo: refOf("example run") };
const run = planRun(token, account, lines, terms);
const signature = pqSign(runDigest(aevumTestnet.id, account, run), wallet.pq.secretKey);
await submit("approve the run", approveRunTx(account, run, signature), 6_000_000n);

// 3. Settle the first line. No key is involved: a Merkle proof shows the line belongs to the run.
const proof = merkleProof(run.digests, 0);
const settle = settleDirectTx(deployment.token, account, lines[0]!, run.root, proof);
await submit("settle line 1", settle);
