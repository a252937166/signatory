import { isAddress, type Address } from "viem";
import { ecdsaTransferTx, fiatTokenAbi, randomNonce, readTokenDomain, type TokenDomain } from "@signatory/core";
import { deployment, keys, publicClient, settings } from "@/server/chain";
import { clientIp, DAY, faucetDay, overLimit } from "@/server/limits";
import { relay, RelayError } from "@/server/relayer";

/**
 * Lends a visitor a little tUSD8 so they can try the flow. The money comes from the demo
 * merchant, which is also who the demo's bills pay, so most of it comes back. The merchant
 * signs an ordinary EIP-3009 transfer and the relayer submits it.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => Response.json({ error }, { status });
let domain: TokenDomain | undefined;

export async function POST(request: Request) {
  const merchant = keys.merchant();
  if (!merchant || !keys.relayer()) return fail("Demo funds are not available on this server.", 503);

  let to: unknown;
  try {
    ({ to } = (await request.json()) as { to?: unknown });
  } catch {
    return fail("Invalid JSON.");
  }
  if (typeof to !== "string" || !isAddress(to)) return fail("Malformed request.");
  const recipient = to as Address;

  const ip = clientIp(request);

  try {
    const balanceOf = (who: Address) =>
      publicClient.readContract({
        address: deployment.token,
        abi: fiatTokenAbi,
        functionName: "balanceOf",
        args: [who],
      });
    const [held, available, block] = await Promise.all([balanceOf(recipient), balanceOf(merchant.address), publicClient.getBlock()]);
    if (held >= settings.drip) return fail("This wallet already holds enough tUSD8 to try the demo.", 409);
    if (available < settings.drip) return fail("The demo's lending pool is empty for now.", 503);
    if (!faucetDay.allows()) return fail("The demo has lent its daily amount. It resets at 00:00 UTC.", 503);
    // A wallet may borrow again once its first loan has gone out through the account, so the
    // flow can be repeated; the caps below and the day's total keep that bounded.
    if (overLimit(`faucet:to:${recipient.toLowerCase()}`, 2, DAY))
      return fail("This wallet has borrowed twice today. It can borrow again tomorrow.", 429);
    if (overLimit(`faucet:ip:${ip}`, 4, DAY)) return fail("Demo funds are limited to four loans per visitor per day.", 429);

    domain ??= await readTokenDomain(publicClient, deployment.token);
    const window = { validAfter: 0n, validBefore: block.timestamp + 600n };
    const nonce = randomNonce();
    const signature = await merchant.signTypedData({
      domain,
      types: {
        TransferWithAuthorization: [
          { name: "from", type: "address" },
          { name: "to", type: "address" },
          { name: "value", type: "uint256" },
          { name: "validAfter", type: "uint256" },
          { name: "validBefore", type: "uint256" },
          { name: "nonce", type: "bytes32" },
        ],
      },
      primaryType: "TransferWithAuthorization",
      message: {
        from: merchant.address,
        to: recipient,
        value: settings.drip,
        ...window,
        nonce,
      },
    });
    const hash = await relay(ecdsaTransferTx(deployment.token, merchant.address, recipient, settings.drip, window, nonce, signature));
    faucetDay.add();
    return Response.json({ hash, amount: settings.drip.toString() });
  } catch (error) {
    if (error instanceof RelayError) return fail(error.message, error.status);
    console.error("[faucet]", error);
    return fail("Could not send demo funds.", 502);
  }
}
