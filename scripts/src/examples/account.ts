/**
 * Find a key's account and read it. It only reads.
 *
 *   MNEMONIC="..." pnpm example:account      (without MNEMONIC it makes a fresh key)
 */
import { createPublicClient, formatUnits, http, zeroHash } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { aevumTestnet, deployment, newMnemonic, walletFromMnemonic } from "@signatory/core";
import { predictAccount, readAccount, readRuns, refText } from "@signatory/core";

const client = createPublicClient({ chain: aevumTestnet, transport: http() });
const mnemonic = process.env.MNEMONIC ?? newMnemonic();

// One mnemonic gives the ML-DSA-65 key, and an ordinary key to act as the account's brake.
const wallet = walletFromMnemonic(mnemonic);
const brake = mnemonicToAccount(mnemonic, { addressIndex: 1 }).address;

// The address follows from the key, the brake and a salt, so it is known before the account exists.
const account = await predictAccount(client, deployment.factory, wallet.keyHash, brake, zeroHash);
const state = await readAccount(client, account, deployment.token);
const held = `${formatUnits(state.balance, 6)} tUSD8${state.frozen ? ", frozen" : ""}`;
console.log(`account ${account}`);
console.log(state.deployed ? `open, holds ${held}` : "not opened yet");

// Every run it has approved, rebuilt from the chain alone.
for (const run of state.deployed ? await readRuns(client, account) : []) {
  const lines = run.lines.map((line) => `${refText(line.ref)} ${line.status}`);
  console.log(`run ${refText(run.memo) ?? run.root.slice(0, 10)}: ${lines.join(", ")}`);
}
