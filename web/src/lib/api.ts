import type { Address, Hex } from "viem";
import type { DemoStatus, DrillEvent, RelayRequest } from "@signatory/core";

async function post<T>(path: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Could not reach the demo server. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) throw new Error(data.error ?? `The demo server answered ${response.status}.`);
  return data;
}

/** Hands a signed transaction to the demo relayer, which submits it and pays the gas. */
export async function relay(request: RelayRequest): Promise<Hex> {
  return (await post<{ hash: Hex }>("/api/relay", request)).hash;
}

/** Borrows a little tUSD8 from the demo merchant. */
export async function borrow(to: Address): Promise<{ hash: Hex; amount: bigint }> {
  const result = await post<{ hash: Hex; amount: string }>("/api/faucet", { to });
  return { hash: result.hash, amount: BigInt(result.amount) };
}

export async function fetchStatus(): Promise<DemoStatus> {
  const response = await fetch("/api/status", { cache: "no-store" });
  if (!response.ok) throw new Error("status unavailable");
  return (await response.json()) as DemoStatus;
}

const BIGINT_FIELDS = new Set(["wallet", "account", "attacker", "gasUsed", "blockNumber", "amount", "block"]);

/** Drill events arrive as JSON lines with amounts as strings; this restores the bigints. */
export function reviveDrillEvent(line: string): DrillEvent | { type: "error"; message: string } {
  return JSON.parse(line, (key, value) => {
    // `wallet`, `account` and `attacker` are addresses on the start event and balances elsewhere.
    if (BIGINT_FIELDS.has(key) && typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
    return value;
  });
}

export type DrillStreamEvent = DrillEvent | { type: "error"; message: string };

/** Starts the live drill and yields each step as the server reports it mined. */
export async function* streamDrill(signal?: AbortSignal): AsyncGenerator<DrillStreamEvent> {
  let response: Response;
  try {
    response = await fetch("/api/drill", { method: "POST", signal });
  } catch {
    throw new Error("Could not reach the demo server.");
  }
  if (!response.ok || !response.body) {
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? `The demo server answered ${response.status}.`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) yield reviveDrillEvent(line);
    }
  }
  if (buffer.trim()) yield reviveDrillEvent(buffer.trim());
}
