import type { DemoStatus } from "@signatory/core";
import { chain, drillAccount, keys, settings } from "@/server/chain";
import { drillBusy } from "@/server/drill";
import { budget } from "@/server/limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the live demo can do right now. Public information only. */
export async function GET() {
  const relayer = keys.relayer();
  const merchant = keys.merchant();
  const wallet = keys.drillWallet();
  const attacker = keys.drillAttacker();
  const status: DemoStatus = {
    chainId: chain.id,
    live: Boolean(relayer),
    relayer: relayer?.address ?? null,
    budgetLeft: budget.left(),
    faucet: { enabled: Boolean(relayer && merchant), drip: settings.drip.toString(), source: merchant?.address ?? null },
    drill: {
      enabled: Boolean(relayer && wallet && attacker && drillAccount),
      busy: drillBusy(),
      wallet: wallet?.address ?? null,
      attacker: attacker?.address ?? null,
      account: drillAccount,
    },
  };
  return Response.json(status, { headers: { "cache-control": "no-store" } });
}
