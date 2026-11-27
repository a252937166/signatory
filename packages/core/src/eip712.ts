import { hashTypedData, type Address, type Hex } from "viem";
import type { RunPlan } from "./payments";

/** EIP-712 domain of a Signatory account. Every digest its key signs is bound to chain and account. */
export function accountDomain(chainId: number, account: Address) {
  return { name: "Signatory Account", version: "1", chainId, verifyingContract: account } as const;
}

const types = {
  Authorize: [{ name: "digest", type: "bytes32" }],
  PaymentRun: [
    { name: "token", type: "address" },
    { name: "root", type: "bytes32" },
    { name: "refs", type: "bytes32" },
    { name: "total", type: "uint256" },
    { name: "lines", type: "uint256" },
    { name: "notAfter", type: "uint64" },
    { name: "releaser", type: "address" },
    { name: "memo", type: "bytes32" },
  ],
  Release: [{ name: "digest", type: "bytes32" }],
  StopLine: [{ name: "digest", type: "bytes32" }],
  StopRun: [{ name: "root", type: "bytes32" }],
  Freeze: [{ name: "epoch", type: "uint256" }],
  Unfreeze: [{ name: "epoch", type: "uint256" }],
  RotateKey: [
    { name: "newKeyHash", type: "bytes32" },
    { name: "epoch", type: "uint256" },
  ],
  SetBrake: [
    { name: "brake", type: "address" },
    { name: "nonce", type: "uint256" },
  ],
  Execute: [
    { name: "calls", type: "Call[]" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
  Call: [
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "data", type: "bytes" },
  ],
} as const;

/** Typed-data definitions, for wallets that show what is being signed (the brake and releaser keys). */
export const signatoryTypes = types;

/** What the ML-DSA-65 key signs to approve `digest` inline (the token's own digest, wrapped). */
export function authorizeDigest(chainId: number, account: Address, digest: Hex): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { Authorize: types.Authorize },
    primaryType: "Authorize",
    message: { digest },
  });
}

/** What the ML-DSA-65 key signs to approve a payment run. */
export function runDigest(chainId: number, account: Address, run: RunPlan): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { PaymentRun: types.PaymentRun },
    primaryType: "PaymentRun",
    message: {
      token: run.token,
      root: run.root,
      refs: run.refs,
      total: run.total,
      lines: BigInt(run.lines.length),
      notAfter: run.notAfter,
      releaser: run.releaser,
      memo: run.memo,
    },
  });
}

/** What a run's releaser key (ECDSA) signs to let one approved line settle. */
export function releaseDigest(chainId: number, account: Address, digest: Hex): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { Release: types.Release },
    primaryType: "Release",
    message: { digest },
  });
}

/** Stop-payment on one authorization. Signed by the brake (ECDSA) or the ML-DSA-65 key. */
export function stopLineDigest(chainId: number, account: Address, digest: Hex): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { StopLine: types.StopLine },
    primaryType: "StopLine",
    message: { digest },
  });
}

export function stopRunDigest(chainId: number, account: Address, root: Hex): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { StopRun: types.StopRun },
    primaryType: "StopRun",
    message: { root },
  });
}

export function freezeDigest(chainId: number, account: Address, epoch: bigint): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { Freeze: types.Freeze },
    primaryType: "Freeze",
    message: { epoch },
  });
}

export function unfreezeDigest(chainId: number, account: Address, epoch: bigint): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { Unfreeze: types.Unfreeze },
    primaryType: "Unfreeze",
    message: { epoch },
  });
}

export function rotateKeyDigest(chainId: number, account: Address, newKeyHash: Hex, epoch: bigint): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { RotateKey: types.RotateKey },
    primaryType: "RotateKey",
    message: { newKeyHash, epoch },
  });
}

export function setBrakeDigest(chainId: number, account: Address, brake: Address, nonce: bigint): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { SetBrake: types.SetBrake },
    primaryType: "SetBrake",
    message: { brake, nonce },
  });
}

export interface Call {
  to: Address;
  value: bigint;
  data: Hex;
}

export function executeDigest(chainId: number, account: Address, calls: readonly Call[], nonce: bigint, deadline: bigint): Hex {
  return hashTypedData({
    domain: accountDomain(chainId, account),
    types: { Execute: types.Execute, Call: types.Call },
    primaryType: "Execute",
    message: { calls: [...calls], nonce, deadline },
  });
}
