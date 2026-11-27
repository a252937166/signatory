import { createPublicClient, http, type PublicClient } from "viem";
import { aevumFork, aevumTestnet, deployment, explorer } from "@signatory/core";

/** `NEXT_PUBLIC_CHAIN=fork` points the whole app at a local anvil copy of Aevum. */
export const onFork = process.env.NEXT_PUBLIC_CHAIN === "fork";
export const chain = onFork ? aevumFork : aevumTestnet;

/** Reads go straight from the browser to the public RPC: nothing the pages show passes through our server. */
export const client: PublicClient = createPublicClient({
  chain,
  transport: http(undefined, { batch: { wait: 10 }, retryCount: 3, retryDelay: 500, timeout: 20_000 }),
  batch: { multicall: { wait: 10 } },
});

export { deployment };

/** Explorer links. A local fork has no explorer, so links are omitted there. */
export const links = {
  tx: (hash: string) => (onFork ? null : explorer.tx(hash)),
  address: (address: string) => (onFork ? null : explorer.address(address)),
  block: (block: bigint | number | string) => (onFork ? null : explorer.block(block)),
};
