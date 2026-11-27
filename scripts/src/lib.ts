import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BaseError,
  createPublicClient,
  createWalletClient,
  decodeErrorResult,
  formatEther,
  formatUnits,
  http,
  type Address,
  type Hex,
  type PublicClient,
  type TransactionReceipt,
  type WalletClient,
} from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import {
  aevumFork,
  aevumTestnet,
  checkoutAbi,
  explorer,
  signatoryAccountAbi,
  signatoryFactoryAbi,
  pqKeyFromMnemonic,
  pqSign,
  TUSD8_DECIMALS,
} from "@signatory/core";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** `CHAIN=fork` targets a local anvil copy of Aevum (see the Makefile); the default is the real testnet. */
export const onFork = process.env.CHAIN === "fork";
export const chain = onFork ? aevumFork : aevumTestnet;
const rpcUrl = process.env.RPC_URL ?? chain.rpcUrls.default.http[0];

export const publicClient: PublicClient = createPublicClient({
  chain,
  transport: http(rpcUrl, { retryCount: 6, retryDelay: 700, timeout: 30_000 }),
});

export function accountFromEnv(name: string): PrivateKeyAccount {
  const raw = process.env[name]?.trim();
  if (!raw) throw new Error(`${name} is not set. Run through scripts/with-keys.sh or see .env.example.`);
  return privateKeyToAccount((raw.startsWith("0x") ? raw : `0x${raw}`) as Hex);
}

export function walletFor(account: PrivateKeyAccount): WalletClient {
  return createWalletClient({ account, chain, transport: http(rpcUrl, { retryCount: 6, retryDelay: 700 }) });
}

export interface Sent {
  hash: Hex;
  status: "success" | "reverted";
  gasUsed: bigint;
  blockNumber: bigint;
  url: string;
}

export const toSent = (receipt: TransactionReceipt): Sent => ({
  hash: receipt.transactionHash,
  status: receipt.status,
  gasUsed: receipt.gasUsed,
  blockNumber: receipt.blockNumber,
  url: explorer.tx(receipt.transactionHash),
});

/**
 * Sends a legacy transaction and waits for it. With `expectRevert`, gas estimation is skipped
 * so that a transaction known to fail is still mined and leaves its failure on the explorer.
 */
export async function send(
  from: PrivateKeyAccount,
  tx: { to: Address; data?: Hex; value?: bigint; gas?: bigint },
  options: { expectRevert?: boolean; label?: string } = {},
): Promise<Sent> {
  const wallet = walletFor(from);
  // Never spend gas on a surprise: anything not meant to fail is simulated first.
  if (!options.expectRevert && tx.data) {
    try {
      await publicClient.call({ account: from.address, to: tx.to, data: tx.data, value: tx.value, gas: tx.gas });
    } catch {
      const reason = await revertReason(from.address, { to: tx.to, data: tx.data });
      throw new Error(`${options.label ?? "Transaction"} would revert: ${reason}`);
    }
  }
  let gas = tx.gas;
  if (gas === undefined) {
    if (options.expectRevert) throw new Error("A transaction expected to revert needs an explicit gas limit.");
    const estimate = await publicClient.estimateGas({ account: from.address, to: tx.to, data: tx.data, value: tx.value });
    gas = (estimate * 13n) / 10n + 20_000n;
  }
  // Aevum quotes a flat price. Pay a little over it so a small move does not reject the transaction.
  // A local anvil fork ratchets its own quote upward with every legacy transaction, so it is fixed there.
  const gasPrice = onFork ? 1_000_000_000n : ((await publicClient.getGasPrice()) * 11n) / 10n;
  const hash = await wallet.sendTransaction({
    account: from,
    chain,
    to: tx.to,
    data: tx.data,
    value: tx.value,
    gas,
    gasPrice,
    type: "legacy",
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash, pollingInterval: 1_000, timeout: 180_000 });
  const sent = toSent(receipt);
  const expected = options.expectRevert ? "reverted" : "success";
  log(`${sent.status === expected ? "✓" : "✗"} ${options.label ?? "tx"}: ${sent.status}, ${sent.gasUsed} gas, ${sent.hash}`);
  if (sent.status !== expected) throw new Error(`${options.label ?? "Transaction"} was expected to be ${expected}: ${sent.hash}`);
  return sent;
}

/** The reason a call fails, read by simulating it and decoding the revert data. */
export async function revertReason(from: Address, tx: { to: Address; data: Hex }): Promise<string> {
  try {
    await publicClient.call({ account: from, to: tx.to, data: tx.data });
    return "(did not revert in simulation)";
  } catch (error) {
    const data = revertData(error);
    if (data && data !== "0x") {
      try {
        const decoded = decodeErrorResult({
          abi: [...signatoryAccountAbi, ...signatoryFactoryAbi, ...checkoutAbi],
          data,
        }) as { errorName: string; args?: readonly unknown[] };
        if (decoded.errorName === "Error") return String(decoded.args?.[0]);
        return `${decoded.errorName}(${(decoded.args ?? []).map(String).join(", ")})`;
      } catch {
        return `unrecognized revert data ${data.slice(0, 10)}`;
      }
    }
    return (error instanceof Error ? error.message : String(error)).split("\n")[0]!;
  }
}

function revertData(error: unknown): Hex | undefined {
  if (!(error instanceof BaseError)) return undefined;
  const found = error.walk((cause) => {
    const data = (cause as { data?: unknown }).data;
    return typeof data === "string" || typeof (data as { data?: unknown } | undefined)?.data === "string";
  }) as { data?: unknown } | null;
  const data = found?.data;
  if (typeof data === "string") return data as Hex;
  const nested = (data as { data?: unknown } | undefined)?.data;
  return typeof nested === "string" ? (nested as Hex) : undefined;
}

// ------------------------------------------------------------ ML-DSA signing

const SIGNER_BIN = resolve(ROOT, "signer/bin/signatory");

/**
 * Signs with QDay's Go SDK through signer/bin/signatory (the default for evidence runs),
 * or with the in-browser implementation when SIGNER=js. Both derive the same key.
 */
export function makeSigner(mnemonic: string) {
  const useSdk = process.env.SIGNER !== "js";
  if (useSdk && !existsSync(SIGNER_BIN)) {
    throw new Error("signer/bin/signatory is missing. Run `make signer`, or set SIGNER=js.");
  }
  const env = { ...process.env, SIGNATORY_MNEMONIC: mnemonic };
  const jsKeys = pqKeyFromMnemonic(mnemonic);
  return {
    kind: useSdk ? ("qday-pqc-sdk" as const) : ("noble" as const),
    version(): Record<string, unknown> {
      if (!useSdk) return { implementation: "@noble/post-quantum" };
      return JSON.parse(execFileSync(SIGNER_BIN, ["version"], { encoding: "utf8" }));
    },
    publicKey(): Hex {
      if (!useSdk) return `0x${Buffer.from(jsKeys.publicKey).toString("hex")}`;
      return execFileSync(SIGNER_BIN, ["public-key"], { env, encoding: "utf8" }).trim() as Hex;
    },
    sign(digest: Hex): Hex {
      if (!useSdk) return pqSign(digest, jsKeys.secretKey);
      return execFileSync(SIGNER_BIN, ["sign", "--message", digest], { env, encoding: "utf8" }).trim() as Hex;
    },
  };
}

// ------------------------------------------------------------------ helpers

export const log = (message: string) => console.log(message);
export const usd = (value: bigint) => `${formatUnits(value, TUSD8_DECIMALS)} tUSD8`;
export const qday = (value: bigint) => `${formatEther(value)} tQDAY`;

export function readJson<T>(path: string, fallback: T): T {
  const full = resolve(ROOT, path);
  if (!existsSync(full)) return fallback;
  return JSON.parse(readFileSync(full, "utf8")) as T;
}

export function writeJson(path: string, value: unknown) {
  writeFileSync(resolve(ROOT, path), JSON.stringify(value, (_key, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n");
}
