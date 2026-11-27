/**
 * Prepares the Q-Day drill's two treasuries on Aevum:
 *
 *   - the Signatory account: created if needed, funded, and given a run of small Checkout
 *     bills approved by ONE ML-DSA-65 signature from QDay's SDK. Each drill settles one of
 *     them, so the account's key is never needed on the server that hosts the demo.
 *   - the ordinary wallet: funded to the same balance.
 *
 *   scripts/with-keys.sh pnpm --filter @signatory/scripts drill:setup
 *   CHAIN=fork scripts/with-keys.sh pnpm --filter @signatory/scripts drill:setup
 *
 * DRILL_SALT picks the account (default "signatory drill"); DRILL_FLOAT is each treasury's
 * balance in tUSD8 (default 0.5); DRILL_BILLS is how many bills to approve (default 96).
 */
import { encodeFunctionData, keccak256, parseUnits, stringToHex, type Hex } from "viem";
import {
  approveRunTx,
  checkoutLine,
  createAccountTx,
  fiatTokenAbi,
  keyHashOf,
  nextCheckoutLine,
  planRun,
  predictAccount,
  readTokenDomain,
  refOf,
  runDigest,
  signatoryAccountAbi,
  type Deployment,
} from "@signatory/core";
import { accountFromEnv, log, makeSigner, onFork, publicClient, readJson, send, usd, writeJson } from "./lib";

const units = (amount: string) => parseUnits(amount, 6);

async function main() {
  const deployment = readJson<Deployment>("deployments/aevum.json", {} as Deployment);
  if (!deployment.factory) throw new Error("Deploy first.");
  const { token, checkout, factory } = deployment;

  const deployer = accountFromEnv("DEPLOYER_PRIVATE_KEY");
  const relayer = accountFromEnv("RELAYER_PRIVATE_KEY");
  const brake = accountFromEnv("BRAKE_PRIVATE_KEY");
  const wallet = accountFromEnv("DRILL_VICTIM_PRIVATE_KEY");
  const mnemonic = process.env.TREASURY_MNEMONIC?.trim();
  if (!mnemonic) throw new Error("TREASURY_MNEMONIC is not set.");

  const float = units(process.env.DRILL_FLOAT ?? "0.5");
  const bills = Number(process.env.DRILL_BILLS ?? 96);
  const billValue = units("0.001");
  const chainId = await publicClient.getChainId();
  const signer = makeSigner(mnemonic);
  const publicKey = signer.publicKey();
  const salt = keccak256(stringToHex(process.env.DRILL_SALT ?? "signatory drill"));
  const account = await predictAccount(publicClient, factory, keyHashOf(publicKey), brake.address, salt);
  log(`drill account ${account}, wallet ${wallet.address}`);

  const balanceOf = (who: Hex) => publicClient.readContract({ address: token, abi: fiatTokenAbi, functionName: "balanceOf", args: [who] });
  const transfer = (to: Hex, value: bigint, label: string) =>
    send(deployer, { to: token, data: encodeFunctionData({ abi: fiatTokenAbi, functionName: "transfer", args: [to, value] }) }, { label });

  // the account
  const code = await publicClient.getCode({ address: account });
  if (!code || code === "0x") {
    await send(relayer, createAccountTx(factory, publicKey, brake.address, salt), { label: "create drill account" });
  }
  const accountBalance = await balanceOf(account);
  if (accountBalance < float) await transfer(account, float - accountBalance, "fund drill account");

  // its bills: one signature, many small Checkout orders
  const waiting = await nextCheckoutLine(publicClient, deployment, account);
  if (waiting) {
    const left = waiting.run.lines.filter((line) => line.status === "payable").length;
    log(`· the account already has ${left} approved bills waiting`);
  } else {
    const now = (await publicClient.getBlock()).timestamp;
    const window = { validAfter: 0n, validBefore: now + 75n * 86_400n };
    const batch = Number(await publicClient.readContract({ address: account, abi: signatoryAccountAbi, functionName: "runCount" })) + 1;
    const tag = `${new Date().toISOString().slice(2, 10).replaceAll("-", "")}${batch}`;
    const lines = Array.from({ length: bills }, (_, i) =>
      checkoutLine(checkout, billValue, `DRILL-${tag}-${String(i + 1).padStart(3, "0")}`, window),
    );
    const domain = await readTokenDomain(publicClient, token);
    const run = planRun(domain, account, lines, { notAfter: window.validBefore, memo: refOf(`drill bills ${tag}`) });
    const digest = runDigest(chainId, account, run);
    const signature = signer.sign(digest);
    const ok = await publicClient.readContract({
      address: account,
      abi: signatoryAccountAbi,
      functionName: "verify",
      args: [digest, signature],
    });
    if (!ok) throw new Error("The on-chain verifier rejected the SDK's signature.");
    const sent = await send(
      relayer,
      { ...approveRunTx(account, run, signature), gas: 9_000_000n },
      { label: `approve ${bills} drill bills with one signature` },
    );
    log(`  ${sent.gasUsed} gas for ${bills} bills: ${sent.gasUsed / BigInt(bills)} per bill at approval`);
    if (!onFork) {
      // Approvals are recorded per account: a new account starts a new list.
      const previous = readJson<{ account?: string; approvals?: unknown[] }>("deployments/drill.json", {});
      const earlier = previous.account?.toLowerCase() === account.toLowerCase() ? (previous.approvals ?? []) : [];
      writeJson("deployments/drill.json", {
        ...previous,
        account,
        approvals: [...earlier, { tag, root: run.root, bills, tx: sent.hash, gasUsed: sent.gasUsed }],
      });
    }
  }

  // the wallet: same balance as the account, counting what the attacker will hand back at reset
  const attacker = accountFromEnv("DRILL_ATTACKER_PRIVATE_KEY").address;
  const [walletBalance, attackerBalance, accountNow] = await Promise.all([
    balanceOf(wallet.address),
    balanceOf(attacker),
    balanceOf(account),
  ]);
  if (walletBalance + attackerBalance < accountNow) {
    await transfer(wallet.address, accountNow - walletBalance - attackerBalance, "fund drill wallet");
  }

  if (onFork) {
    // A fork has its own chain id, so its approvals mean nothing on Aevum: keep them out of the record.
    log(`fork only: start the web app with DRILL_ACCOUNT=${account}`);
  } else {
    const previous = readJson<Record<string, unknown>>("deployments/drill.json", {});
    writeJson("deployments/drill.json", { ...previous, account, wallet: wallet.address, attacker, brake: brake.address });
  }
  log(`account ${usd(await balanceOf(account))}, wallet ${usd(await balanceOf(wallet.address))}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
