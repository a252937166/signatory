/**
 * Pay once from a Signatory account. The signature travels with the payment and tUSD8 has it
 * checked in the same transaction, for about 3.9M gas.
 *
 *   MNEMONIC="..." GAS_KEY=0x... pnpm example:pay
 *
 * MNEMONIC is the account's key: the app shows a demo account's under "Show the mnemonic".
 * GAS_KEY is any Aevum testnet key holding a little tQDAY. Whoever submits pays the gas, and
 * it does not have to be the payer. PAYEE defaults to this project's test merchant.
 */
import { createPublicClient, createWalletClient, http, zeroHash } from "viem";
import type { Address, Hex } from "viem";
import { mnemonicToAccount, privateKeyToAccount } from "viem/accounts";
import { aevumTestnet, deployment, predictAccount, readTokenDomain } from "@signatory/core";
import { authorizeDigest, directLine, inlinePaymentTx, lineDigest } from "@signatory/core";
import { pqSign, walletFromMnemonic } from "@signatory/core";

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}. See the top of this file.`);
  return value;
}

const client = createPublicClient({ chain: aevumTestnet, transport: http() });
const wallet = walletFromMnemonic(need("MNEMONIC"));
const brake = mnemonicToAccount(need("MNEMONIC"), { addressIndex: 1 }).address;
const account = await predictAccount(client, deployment.factory, wallet.keyHash, brake, zeroHash);
const payee = (process.env.PAYEE ?? deployment.merchant) as Address;

// 1. The payment: an EIP-3009 authorization drawn on the account, good for the next hour.
const now = (await client.getBlock()).timestamp;
const hour = { validAfter: 0n, validBefore: now + 3_600n };
const line = directLine(payee, 1_000n, `EXAMPLE-${now}`, hour);

// 2. tUSD8's own digest for it, wrapped for this account and signed with the ML-DSA-65 key.
const token = await readTokenDomain(client, deployment.token);
const digest = authorizeDigest(aevumTestnet.id, account, lineDigest(token, account, line));
const signature = pqSign(digest, wallet.pq.secretKey);

// 3. Anyone may submit it. tUSD8 asks the account, and the account asks the verifier.
const sender = privateKeyToAccount(need("GAS_KEY") as Hex);
const submitter = createWalletClient({ account: sender, chain: aevumTestnet, transport: http() });
const tx = { ...inlinePaymentTx(deployment.token, account, line, signature), gas: 6_000_000n };
// Simulate first: a refusal then costs nothing.
await client.call({ account: sender.address, ...tx });
const hash = await submitter.sendTransaction({ ...tx, type: "legacy" });
const receipt = await client.waitForTransactionReceipt({ hash });

console.log(`${receipt.status}: 0.001 tUSD8 from ${account} to ${payee}`);
console.log(`${receipt.gasUsed} gas, https://explorer-test.qday.info/tx/${hash}`);
