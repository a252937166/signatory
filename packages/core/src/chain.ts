import { defineChain, type Address } from "viem";

/**
 * QDay Aevum testnet.
 *
 * Differences from Ethereum that matter here:
 *  - The EVM is Shanghai (no MCOPY, no transient storage).
 *  - eth_getLogs covers at most 1,000 blocks per call.
 *  - No WebSocket RPC; poll over HTTPS.
 *  - Legacy (type 0) transactions.
 */
export const aevumTestnet = defineChain({
  id: 44005,
  name: "QDay Aevum Testnet",
  nativeCurrency: { name: "Test QDAY", symbol: "tQDAY", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc-test.qday.info"] } },
  blockExplorers: { default: { name: "Aevum Explorer", url: "https://explorer-test.qday.info" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
  testnet: true,
});

/** A local anvil copy of Aevum (`make fork`). Its own chain ID keeps signatures from crossing over. */
export const aevumFork = defineChain({
  ...aevumTestnet,
  id: 440050,
  name: "Aevum fork (local)",
  rpcUrls: { default: { http: ["http://127.0.0.1:8555"] } },
  blockExplorers: undefined,
});

export const CHAINS = { [aevumTestnet.id]: aevumTestnet, [aevumFork.id]: aevumFork } as const;
export type SupportedChainId = keyof typeof CHAINS;

/** tUSD8 on Aevum testnet: Circle FiatToken v2.2, 6 decimals. */
export const TUSD8: Address = "0x456569838f1d43009A91ebA4263147Afd7233483";
export const TUSD8_DECIMALS = 6;
/** EIP-712 domain fields of tUSD8. */
export const TUSD8_DOMAIN = { name: "tUSD8", version: "2" } as const;

/** Standard helper contracts already deployed on Aevum. */
export const CREATE2_DEPLOYER: Address = "0x4e59b44847b379578588920cA78FbF26c0B4956C";
export const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";

/** Largest block range one eth_getLogs call may cover on Aevum. */
export const MAX_LOG_RANGE = 1000n;

const EXPLORER = "https://explorer-test.qday.info";
export const explorer = {
  base: EXPLORER,
  tx: (hash: string) => `${EXPLORER}/tx/${hash}`,
  address: (address: string) => `${EXPLORER}/address/${address}`,
  block: (block: bigint | number | string) => `${EXPLORER}/block/${block}`,
};
