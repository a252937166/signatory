import { encodeAbiParameters, encodeFunctionData, getContractAddress, keccak256, zeroHash, type Address, type Hex } from "viem";
import { checkoutAbi, fiatTokenAbi, signatoryAccountAbi, signatoryFactoryAbi } from "./abi";
import { MULTICALL3 } from "./chain";
import { inlineSignature, runLineSignature, type Line } from "./payments";

/** A transaction anyone may submit: nothing here depends on who sends it. */
export interface Tx {
  to: Address;
  data: Hex;
}

export const multicall3Abi = [
  {
    type: "function",
    name: "aggregate3",
    stateMutability: "payable",
    inputs: [
      {
        name: "calls",
        type: "tuple[]",
        components: [
          { name: "target", type: "address" },
          { name: "allowFailure", type: "bool" },
          { name: "callData", type: "bytes" },
        ],
      },
    ],
    outputs: [
      {
        name: "returnData",
        type: "tuple[]",
        components: [
          { name: "success", type: "bool" },
          { name: "returnData", type: "bytes" },
        ],
      },
    ],
  },
] as const;

/** Runtime code of an EIP-1167 clone of `implementation`: how a Signatory account is recognized. */
export function cloneCode(implementation: Address): Hex {
  return `0x363d3d373d3d3d363d73${implementation.slice(2).toLowerCase()}5af43d82803e903d91602b57fd5bf3`;
}

export function isSignatoryAccount(code: Hex | undefined, implementation: Address): boolean {
  return Boolean(code) && code!.toLowerCase() === cloneCode(implementation);
}

/**
 * The address `SignatoryFactory.predict` answers, worked out here without asking the chain: the
 * factory deploys an EIP-1167 clone with CREATE2, salted with the key's hash, the brake and a salt.
 */
export function accountAddress(factory: Address, implementation: Address, keyHash: Hex, brake: Address, salt: Hex = zeroHash): Address {
  const cloneSalt = keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "address" }, { type: "bytes32" }], [keyHash, brake, salt]));
  const initCode: Hex = `0x3d602d80600a3d3981f3${cloneCode(implementation).slice(2)}`;
  return getContractAddress({ opcode: "CREATE2", from: factory, salt: cloneSalt, bytecode: initCode });
}

export function createAccountTx(factory: Address, publicKey: Hex, brake: Address, salt: Hex = zeroHash): Tx {
  return {
    to: factory,
    data: encodeFunctionData({ abi: signatoryFactoryAbi, functionName: "createAccount", args: [publicKey, brake, salt] }),
  };
}

/** One ML-DSA-65 signature, one payment, sent to the token itself. */
export function inlinePaymentTx(token: Address, account: Address, line: Line, pqSignature: Hex): Tx {
  return {
    to: token,
    data: encodeFunctionData({
      abi: fiatTokenAbi,
      functionName: "transferWithAuthorization",
      args: [account, line.to, line.value, line.validAfter, line.validBefore, line.nonce, inlineSignature(pqSignature)],
    }),
  };
}

export function approveRunTx(
  account: Address,
  run: { token: Address; lines: Line[]; notAfter: bigint; releaser: Address; memo: Hex },
  pqSignature: Hex,
): Tx {
  return {
    to: account,
    data: encodeFunctionData({
      abi: signatoryAccountAbi,
      functionName: "approveRun",
      args: [run.token, run.lines, run.notAfter, run.releaser, run.memo, pqSignature],
    }),
  };
}

/** Settles a direct line of an approved run: the token checks the Merkle proof through the account. */
export function settleDirectTx(
  token: Address,
  account: Address,
  line: Line,
  root: Hex,
  proof: readonly Hex[],
  releaserSignature: Hex = "0x",
): Tx {
  return {
    to: token,
    data: encodeFunctionData({
      abi: fiatTokenAbi,
      functionName: "transferWithAuthorization",
      args: [account, line.to, line.value, line.validAfter, line.validBefore, line.nonce, runLineSignature(root, proof, releaserSignature)],
    }),
  };
}

export function pinTx(account: Address, root: Hex, digest: Hex, proof: readonly Hex[], releaserSignature: Hex = "0x"): Tx {
  return {
    to: account,
    data: encodeFunctionData({
      abi: signatoryAccountAbi,
      functionName: "pin",
      args: [root, digest, [...proof], releaserSignature],
    }),
  };
}

/** The starter kit's Checkout, called as its own relayer calls it, with v, r and s all zero. */
export function checkoutPayTx(checkout: Address, account: Address, line: Line): Tx {
  return {
    to: checkout,
    data: encodeFunctionData({
      abi: checkoutAbi,
      functionName: "payWithAuthorization",
      args: [line.ref, account, line.value, line.validAfter, line.validBefore, 0, zeroHash, zeroHash],
    }),
  };
}

/**
 * Settles a Checkout line of an approved run in one transaction: pin it (unless already
 * pinned), then let Checkout pull the payment. Both calls are permissionless, so batching them
 * through Multicall3 changes nothing about who authorized what.
 */
export function settleCheckoutTx(
  checkout: Address,
  account: Address,
  line: Line,
  digest: Hex,
  root: Hex,
  proof: readonly Hex[],
  options: { alreadyPinned?: boolean; releaserSignature?: Hex } = {},
): Tx {
  const pay = checkoutPayTx(checkout, account, line);
  if (options.alreadyPinned) return pay;
  const pin = pinTx(account, root, digest, proof, options.releaserSignature);
  return {
    to: MULTICALL3,
    data: encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [
        [
          { target: pin.to, allowFailure: false, callData: pin.data },
          { target: pay.to, allowFailure: false, callData: pay.data },
        ],
      ],
    }),
  };
}

export function stopLineTx(account: Address, digest: Hex, authorization: Hex): Tx {
  return {
    to: account,
    data: encodeFunctionData({ abi: signatoryAccountAbi, functionName: "stopLine", args: [digest, authorization] }),
  };
}

export function stopRunTx(account: Address, root: Hex, authorization: Hex): Tx {
  return {
    to: account,
    data: encodeFunctionData({ abi: signatoryAccountAbi, functionName: "stopRun", args: [root, authorization] }),
  };
}

export function freezeTx(account: Address, authorization: Hex): Tx {
  return {
    to: account,
    data: encodeFunctionData({ abi: signatoryAccountAbi, functionName: "freeze", args: [authorization] }),
  };
}

export function unfreezeTx(account: Address, pqSignature: Hex): Tx {
  return {
    to: account,
    data: encodeFunctionData({ abi: signatoryAccountAbi, functionName: "unfreeze", args: [pqSignature] }),
  };
}

/** An ordinary EIP-3009 transfer signed by an ECDSA key (moving funds out of today's wallet). */
export function ecdsaTransferTx(
  token: Address,
  from: Address,
  to: Address,
  value: bigint,
  window: { validAfter: bigint; validBefore: bigint },
  nonce: Hex,
  signature: Hex,
): Tx {
  return {
    to: token,
    data: encodeFunctionData({
      abi: fiatTokenAbi,
      functionName: "transferWithAuthorization",
      args: [from, to, value, window.validAfter, window.validBefore, nonce, signature],
    }),
  };
}
