import { isAddress, isHex, type Address, type Hex } from "viem";
import {
  approveRunTx,
  cloneCode,
  createAccountTx,
  ecdsaTransferTx,
  freezeTx,
  inlinePaymentTx,
  lineDigest,
  lineFromJson,
  ML_DSA_65,
  readTokenDomain,
  settleCheckoutTx,
  settleDirectTx,
  signatoryAccountAbi,
  stopLineTx,
  stopRunTx,
  unfreezeTx,
  type Line,
  type LineJson,
  type RelayRequest,
  type TokenDomain,
  type Tx,
} from "@signatory/core";
import { deployment, publicClient } from "@/server/chain";
import { clientIp, DAY, HOUR, overLimit } from "@/server/limits";
import { relay, RelayError } from "@/server/relayer";

/**
 * The relayer behind the live demo: visitors sign, this route submits and pays the gas.
 *
 * Anyone on the internet can call it, so it only forwards the handful of calls below, to this
 * deployment's contracts and tUSD8, after simulating them. It holds no authority over anyone's
 * money: each call carries a signature the chain itself checks.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_RUN_LINES = 12;
const MAX_PROOF = 10;
const MAX_MIGRATE = 2_000_000n; // 2 tUSD8

const fail = (error: string, status = 400) => Response.json({ error }, { status });
const isAddr = (v: unknown): v is Address => typeof v === "string" && isAddress(v);
const isBytes = (v: unknown, bytes: number): v is Hex => typeof v === "string" && isHex(v) && v.length === 2 + bytes * 2;
const isUint = (v: unknown): v is string => typeof v === "string" && /^\d{1,78}$/.test(v);
const isLine = (v: unknown): v is LineJson => {
  const l = v as Partial<LineJson> | null;
  return Boolean(
    l &&
    isAddr(l.to) &&
    isUint(l.value) &&
    isUint(l.validAfter) &&
    isUint(l.validBefore) &&
    isBytes(l.nonce, 32) &&
    isBytes(l.ref, 32) &&
    typeof l.pull === "boolean",
  );
};
const isPq = (v: unknown): v is Hex => isBytes(v, ML_DSA_65.signatureBytes);
const isEcdsa = (v: unknown): v is Hex => isBytes(v, 65);

let domain: TokenDomain | undefined;
async function tokenDomain() {
  domain ??= await readTokenDomain(publicClient, deployment.token);
  return domain;
}

async function requireAccount(account: unknown): Promise<Address> {
  if (!isAddr(account)) throw new RelayError("Malformed request.");
  const code = await publicClient.getCode({ address: account });
  if (!code || code.toLowerCase() !== cloneCode(deployment.implementation)) {
    throw new RelayError("That address is not a Signatory account from this deployment.");
  }
  return account;
}

const sameAddress = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function build(body: RelayRequest, ip: string): Promise<{ tx: Tx; heavy: boolean }> {
  const { token, factory, checkout } = deployment;
  const heavyCheck = (account: string) => {
    if (overLimit(`heavy:ip:${ip}`, 10, DAY) || overLimit(`heavy:acct:${account.toLowerCase()}`, 8, DAY)) {
      throw new RelayError(
        "This demo allows a limited number of signature checks per visitor per day. Come back tomorrow, or run it yourself from the repository.",
        429,
      );
    }
  };

  switch (body.action) {
    case "createAccount": {
      if (!isBytes(body.publicKey, ML_DSA_65.publicKeyBytes) || !isAddr(body.brake) || !isBytes(body.salt, 32)) {
        throw new RelayError("Malformed request.");
      }
      if (overLimit(`create:ip:${ip}`, 4, DAY)) throw new RelayError("Too many accounts opened from this address today.", 429);
      return { tx: createAccountTx(factory, body.publicKey, body.brake, body.salt), heavy: false };
    }
    case "migrate": {
      if (
        !isAddr(body.from) ||
        !isUint(body.value) ||
        !isUint(body.validAfter) ||
        !isUint(body.validBefore) ||
        !isBytes(body.nonce, 32) ||
        !isEcdsa(body.signature)
      )
        throw new RelayError("Malformed request.");
      const to = await requireAccount(body.to);
      if (BigInt(body.value) > MAX_MIGRATE) throw new RelayError("The demo relayer moves at most 2 tUSD8 at a time.");
      const window = { validAfter: BigInt(body.validAfter), validBefore: BigInt(body.validBefore) };
      return { tx: ecdsaTransferTx(token, body.from, to, BigInt(body.value), window, body.nonce, body.signature), heavy: false };
    }
    case "approveRun": {
      const account = await requireAccount(body.account);
      if (
        !Array.isArray(body.lines) ||
        body.lines.length < 1 ||
        body.lines.length > MAX_RUN_LINES ||
        !body.lines.every(isLine) ||
        !isUint(body.notAfter) ||
        !isAddr(body.releaser) ||
        !isBytes(body.memo, 32) ||
        !isPq(body.signature)
      ) {
        throw new RelayError("Malformed request.");
      }
      const lines = body.lines.map(lineFromJson);
      if (lines.some((line) => line.pull && !sameAddress(line.to, checkout))) {
        throw new RelayError("Pull payments in this demo go through the starter-kit Checkout only.");
      }
      heavyCheck(account);
      return {
        tx: approveRunTx(
          account,
          { token, lines, notAfter: BigInt(body.notAfter), releaser: body.releaser, memo: body.memo },
          body.signature,
        ),
        heavy: true,
      };
    }
    case "settle": {
      const account = await requireAccount(body.account);
      if (
        !isLine(body.line) ||
        !isBytes(body.root, 32) ||
        !Array.isArray(body.proof) ||
        body.proof.length > MAX_PROOF ||
        !body.proof.every((p) => isBytes(p, 32)) ||
        (body.releaserSignature !== undefined && !isEcdsa(body.releaserSignature))
      ) {
        throw new RelayError("Malformed request.");
      }
      const line: Line = lineFromJson(body.line);
      if (!line.pull) return { tx: settleDirectTx(token, account, line, body.root, body.proof, body.releaserSignature), heavy: false };
      if (!sameAddress(line.to, checkout)) throw new RelayError("Pull payments in this demo go through the starter-kit Checkout only.");
      const digest = lineDigest(await tokenDomain(), account, line);
      const pinnedRoot = await publicClient.readContract({
        address: account,
        abi: signatoryAccountAbi,
        functionName: "pinned",
        args: [digest],
      });
      return {
        tx: settleCheckoutTx(checkout, account, line, digest, body.root, body.proof, {
          alreadyPinned: !/^0x0+$/.test(pinnedRoot),
          releaserSignature: body.releaserSignature,
        }),
        heavy: false,
      };
    }
    case "inline": {
      const account = await requireAccount(body.account);
      if (!isLine(body.line) || !isPq(body.signature)) throw new RelayError("Malformed request.");
      const line = lineFromJson(body.line);
      if (line.pull) throw new RelayError("An inline payment is a direct transfer.");
      heavyCheck(account);
      return { tx: inlinePaymentTx(token, account, line, body.signature), heavy: true };
    }
    case "stopLine":
    case "stopRun":
    case "freeze": {
      const account = await requireAccount(body.account);
      const byKey = isPq(body.authorization);
      if (!byKey && !isEcdsa(body.authorization)) throw new RelayError("Malformed request.");
      if (byKey) heavyCheck(account);
      if (body.action === "freeze") return { tx: freezeTx(account, body.authorization), heavy: byKey };
      if (body.action === "stopLine") {
        if (!isBytes(body.digest, 32)) throw new RelayError("Malformed request.");
        return { tx: stopLineTx(account, body.digest, body.authorization), heavy: byKey };
      }
      if (!isBytes(body.root, 32)) throw new RelayError("Malformed request.");
      return { tx: stopRunTx(account, body.root, body.authorization), heavy: byKey };
    }
    case "unfreeze": {
      const account = await requireAccount(body.account);
      if (!isPq(body.signature)) throw new RelayError("Malformed request.");
      heavyCheck(account);
      return { tx: unfreezeTx(account, body.signature), heavy: true };
    }
    default:
      throw new RelayError("Unknown action.");
  }
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  if (overLimit(`relay:ip:${ip}`, 80, HOUR)) return fail("Too many requests. Wait a few minutes.", 429);

  let body: RelayRequest;
  try {
    body = (await request.json()) as RelayRequest;
  } catch {
    return fail("Invalid JSON.");
  }
  if (!body || typeof body !== "object" || typeof body.action !== "string") return fail("Malformed request.");

  try {
    const { tx, heavy } = await build(body, ip);
    const hash = await relay(tx, { heavy });
    return Response.json({ hash });
  } catch (error) {
    if (error instanceof RelayError) return fail(error.message, error.status);
    console.error("[relay]", error);
    return fail("The relayer could not submit this transaction.", 502);
  }
}
