import type { Address, Hex } from "viem";
import raw from "../../../deployments/aevum.json" with { type: "json" };

/**
 * Where the contracts live. Everything is deployed through the standard CREATE2 deployer, so
 * the addresses are the same on Aevum testnet and on a local fork of it.
 */
export interface Deployment {
  /** ML-DSA-65 verifier: eth-act/ml-dsa-fv v3 runtime bytecode, unmodified. */
  verifier: Address;
  factory: Address;
  implementation: Address;
  /** The organizers' starter-kit Checkout, unmodified, paying `merchant`. */
  checkout: Address;
  merchant: Address;
  token: Address;
  /** Deployment transactions on Aevum testnet (absent for contracts someone else deployed). */
  transactions: Partial<Record<"verifier" | "factory" | "checkout", Hex>>;
  /** Block of the factory deployment on Aevum testnet; nothing of ours exists before it. */
  fromBlock: number;
}

export const deployment = raw as unknown as Deployment;
