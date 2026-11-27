import {
  BaseError,
  createPublicClient,
  createWalletClient,
  decodeErrorResult,
  http,
  parseEther,
  parseUnits,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { nonceManager, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import {
  aevumFork,
  aevumTestnet,
  checkoutAbi,
  deployment,
  signatoryAccountAbi,
  signatoryFactoryAbi,
  TUSD8_DECIMALS,
} from "@signatory/core";
import drillFile from "../../../deployments/drill.json" with { type: "json" };

/**
 * Server-side view of the chain and of the demo's keys. Nothing in this folder is imported by
 * browser code: the keys below stay on the server, and none of them can move a visitor's money.
 *
 *   RELAYER_PRIVATE_KEY         pays gas for visitors' transactions
 *   MERCHANT_PRIVATE_KEY        the demo merchant; lends each visitor a little tUSD8
 *   DRILL_VICTIM_PRIVATE_KEY    the ordinary wallet in the Q-Day drill
 *   DRILL_ATTACKER_PRIVATE_KEY  the attacker in the Q-Day drill
 *
 * The drill's Signatory account has an ML-DSA-65 key. That key is not here and is not needed.
 */
export const onFork = process.env.NEXT_PUBLIC_CHAIN === "fork";
export const chain = onFork ? aevumFork : aevumTestnet;
const rpcUrl = process.env.RPC_URL ?? chain.rpcUrls.default.http[0];

export const publicClient: PublicClient = createPublicClient({
  chain,
  transport: http(rpcUrl, { retryCount: 4, retryDelay: 600, timeout: 20_000 }),
  batch: { multicall: true },
});

function keyFromEnv(name: string, managed = false): PrivateKeyAccount | null {
  const raw = process.env[name]?.trim();
  if (!raw) return null;
  const key = (raw.startsWith("0x") ? raw : `0x${raw}`) as Hex;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) return null;
  return managed ? privateKeyToAccount(key, { nonceManager }) : privateKeyToAccount(key);
}

const cache = new Map<string, PrivateKeyAccount | null>();
function cached(name: string, managed = false) {
  if (!cache.has(name)) cache.set(name, keyFromEnv(name, managed));
  return cache.get(name) ?? null;
}

export const keys = {
  relayer: () => cached("RELAYER_PRIVATE_KEY", true),
  merchant: () => cached("MERCHANT_PRIVATE_KEY"),
  drillWallet: () => cached("DRILL_VICTIM_PRIVATE_KEY"),
  drillAttacker: () => cached("DRILL_ATTACKER_PRIVATE_KEY"),
};

export function walletFor(account: PrivateKeyAccount) {
  return createWalletClient({ account, chain, transport: http(rpcUrl, { retryCount: 4, retryDelay: 600 }) });
}

/** The Signatory account the drill attacks. Public information. */
export const drillAccount: Address | null =
  (process.env.DRILL_ACCOUNT as Address | undefined) ?? (drillFile as { account?: Address }).account ?? null;

export const settings = {
  /** Relayer gas the demo may spend per UTC day. */
  dailyBudget: parseEther(process.env.RELAYER_DAILY_BUDGET_TQDAY ?? "0.15"),
  /** tUSD8 lent to each visitor. */
  drip: parseUnits(process.env.FAUCET_DRIP_TUSD8 ?? "0.03", TUSD8_DECIMALS),
  dripsPerDay: Number(process.env.FAUCET_DAILY_DRIPS ?? 40),
};

export { deployment };

/** The reason a call would fail, decoded where our ABIs know the error. */
export async function revertReason(from: Address, tx: { to: Address; data: Hex; gas?: bigint }): Promise<string | null> {
  try {
    await publicClient.call({ account: from, to: tx.to, data: tx.data, gas: tx.gas });
    return null;
  } catch (error) {
    const data = revertData(error);
    if (data && data !== "0x") {
      try {
        const decoded = decodeErrorResult({
          abi: [...signatoryAccountAbi, ...signatoryFactoryAbi, ...checkoutAbi],
          data,
        }) as { errorName: string; args?: readonly unknown[] };
        if (decoded.errorName === "Error") return String(decoded.args?.[0]);
        return decoded.errorName;
      } catch {
        return "The contract refused this call.";
      }
    }
    if (error instanceof BaseError && /insufficient funds/i.test(error.message)) return "The relayer is out of gas.";
    return "The call failed.";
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
