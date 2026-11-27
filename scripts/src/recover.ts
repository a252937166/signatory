/**
 * Sends a Signatory account's whole tUSD8 balance to an address, with one ML-DSA-65 signature
 * from the treasury key. Used to bring demo funds back from accounts of earlier deployments.
 *
 *   ACCOUNT=0x… [TO=0x…] scripts/with-keys.sh pnpm --filter @signatory/scripts recover
 */
import type { Address } from "viem";
import {
  authorizeDigest,
  directLine,
  fiatTokenAbi,
  inlinePaymentTx,
  lineDigest,
  readTokenDomain,
  signatoryAccountAbi,
  TUSD8,
} from "@signatory/core";
import { accountFromEnv, log, makeSigner, publicClient, send, usd } from "./lib";

async function main() {
  const account = process.env.ACCOUNT as Address | undefined;
  if (!account) throw new Error("Set ACCOUNT to the Signatory account to empty.");
  const mnemonic = process.env.TREASURY_MNEMONIC?.trim();
  if (!mnemonic) throw new Error("TREASURY_MNEMONIC is not set.");
  const relayer = accountFromEnv("RELAYER_PRIVATE_KEY");
  const to = (process.env.TO as Address | undefined) ?? accountFromEnv("DEPLOYER_PRIVATE_KEY").address;

  const balance = await publicClient.readContract({ address: TUSD8, abi: fiatTokenAbi, functionName: "balanceOf", args: [account] });
  if (balance === 0n) return log("Nothing to recover.");
  const chainId = await publicClient.getChainId();
  const now = (await publicClient.getBlock()).timestamp;
  const line = directLine(to, balance, `RECOVER-${now}`, { validAfter: 0n, validBefore: now + 3_600n });
  const digest = authorizeDigest(chainId, account, lineDigest(await readTokenDomain(publicClient, TUSD8), account, line));
  const signature = makeSigner(mnemonic).sign(digest);
  const ok = await publicClient.readContract({
    address: account,
    abi: signatoryAccountAbi,
    functionName: "verify",
    args: [digest, signature],
  });
  if (!ok) throw new Error("This account does not answer to the treasury key.");
  await send(
    relayer,
    { ...inlinePaymentTx(TUSD8, account, line, signature), gas: 6_000_000n },
    { label: `recover ${usd(balance)} to ${to}` },
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
