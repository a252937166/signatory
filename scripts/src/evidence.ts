/**
 * The evidence run: one business case, paid for real on Aevum, every step a transaction.
 *
 * A company holds tUSD8 in a Signatory account and pays its suppliers. Every authorization is
 * an ML-DSA-65 signature made with QDay's Go SDK (signer/bin/signatory). The run also
 * sends the transactions that must fail, so the failures are on the explorer too.
 *
 *   scripts/with-keys.sh pnpm --filter @signatory/scripts evidence            # Aevum testnet
 *   CHAIN=fork scripts/with-keys.sh pnpm --filter @signatory/scripts evidence # rehearsal on a fork
 *
 * RUN=<tag> gives the invoices of this run their own numbers (default: today's date).
 */
import { encodeFunctionData, keccak256, parseEther, parseUnits, stringToHex, zeroHash, type Address, type Hex } from "viem";
import {
  authorizeDigest,
  checkoutAbi,
  checkoutLine,
  directLine,
  executeDigest,
  explorer,
  fiatTokenAbi,
  inlineSignature,
  keyHashOf,
  signatoryAccountAbi,
  signatoryFactoryAbi,
  lineDigest,
  merkleProof,
  planRun,
  pqKeyFromMnemonic,
  predictAccount,
  readOrder,
  readTokenDomain,
  refOf,
  runDigest,
  runLineSignature,
  stopLineDigest,
  type Call,
  type Deployment,
  type Line,
} from "@signatory/core";
import {
  accountFromEnv,
  chain,
  log,
  makeSigner,
  onFork,
  publicClient,
  qday,
  readJson,
  revertReason,
  send,
  usd,
  writeJson,
  type Sent,
} from "./lib";

const units = (amount: string) => parseUnits(amount, 6);
const VERIFY_GAS = 6_000_000n; // one ML-DSA-65 check is about 3.7M; leave room
const REJECT_GAS = 400_000n; // for transactions that are meant to fail

interface Step {
  id: string;
  title: string;
  what: string;
  tx?: Sent;
  expected: "success" | "reverted";
  reason?: string;
  checks?: Record<string, string>;
}

async function main() {
  const deployment = readJson<Deployment>("deployments/aevum.json", {} as Deployment);
  if (!deployment.factory) throw new Error("Deploy first: deployments/aevum.json is empty.");
  const { factory, checkout, merchant, token, verifier } = deployment;

  const deployer = accountFromEnv("DEPLOYER_PRIVATE_KEY");
  const relayer = accountFromEnv("RELAYER_PRIVATE_KEY");
  const brake = accountFromEnv("BRAKE_PRIVATE_KEY");
  const attacker = accountFromEnv("DRILL_ATTACKER_PRIVATE_KEY");
  const mnemonic = process.env.TREASURY_MNEMONIC?.trim();
  if (!mnemonic) throw new Error("TREASURY_MNEMONIC is not set.");

  const tag = process.env.RUN ?? new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const chainId = await publicClient.getChainId();
  const steps: Step[] = [];
  const record = (step: Step) => {
    steps.push(step);
    return step;
  };

  // ---- the key: derived by QDay's SDK, cross-checked against the browser implementation
  const signer = makeSigner(mnemonic);
  const publicKey = signer.publicKey();
  const jsPublicKey = `0x${Buffer.from(pqKeyFromMnemonic(mnemonic).publicKey).toString("hex")}`;
  if (publicKey.toLowerCase() !== jsPublicKey) throw new Error("SDK and browser derivations disagree on the key.");
  const keyHash = keyHashOf(publicKey);
  const salt = keccak256(stringToHex(`signatory evidence ${tag}`));
  const account = await predictAccount(publicClient, factory, keyHash, brake.address, salt);
  log(`signer: ${signer.kind} ${JSON.stringify(signer.version())}`);
  log(`account ${account} (key ${keyHash.slice(0, 18)}…, brake ${brake.address})`);

  const domain = await readTokenDomain(publicClient, token);
  const balanceOf = (who: Address) =>
    publicClient.readContract({ address: token, abi: fiatTokenAbi, functionName: "balanceOf", args: [who] });
  const now = (await publicClient.getBlock()).timestamp;
  const window = { validAfter: 0n, validBefore: now + 7n * 86_400n };

  /** Signs a digest with the SDK and confirms the on-chain verifier accepts it before any gas is spent. */
  async function sign(digest: Hex): Promise<Hex> {
    const signature = signer.sign(digest);
    const ok = await publicClient.readContract({
      address: account,
      abi: signatoryAccountAbi,
      functionName: "verify",
      args: [digest, signature],
    });
    if (!ok) throw new Error("The on-chain verifier rejected a signature the SDK produced.");
    return signature;
  }

  // ---- 0. gas for the relayer
  if ((await publicClient.getBalance({ address: relayer.address })) < parseEther("0.06")) {
    await send(deployer, { to: relayer.address, value: parseEther("0.2") }, { label: "fund relayer with gas" });
  }
  const merchantBefore = await balanceOf(merchant);
  const relayerGasBefore = await publicClient.getBalance({ address: relayer.address });

  // ---- 1. create the account (anyone can; the address depends only on key, brake and salt)
  record({
    id: "create",
    title: "Create the account",
    what: "The factory writes the 1,952-byte ML-DSA-65 public key on-chain and creates the account at the address derived from it. No ECDSA owner exists.",
    expected: "success",
    tx: await send(
      relayer,
      {
        to: factory,
        data: encodeFunctionData({ abi: signatoryFactoryAbi, functionName: "createAccount", args: [publicKey, brake.address, salt] }),
      },
      { label: "create account" },
    ),
  });
  const storedKeyHash = await publicClient.readContract({ address: account, abi: signatoryAccountAbi, functionName: "keyHash" });
  if (storedKeyHash !== keyHash) throw new Error("Account holds another key.");

  // ---- 2. fund it
  const funding = units("0.65");
  record({
    id: "fund",
    title: "Fund the account",
    what: `An ordinary tUSD8 transfer of ${usd(funding)} from the project's faucet-funded wallet. Self-funded demo money.`,
    expected: "success",
    tx: await send(
      deployer,
      { to: token, data: encodeFunctionData({ abi: fiatTokenAbi, functionName: "transfer", args: [account, funding] }) },
      { label: "fund account" },
    ),
    checks: { "account balance": usd(await balanceOf(account)) },
  });

  // ---- 3. INV-1001: one bill, one signature, one transaction, through the organizers' Checkout
  const inv1 = `INV-${tag}-1001`;
  const order1 = refOf(inv1);
  const calls: Call[] = [
    { to: token, value: 0n, data: encodeFunctionData({ abi: fiatTokenAbi, functionName: "approve", args: [checkout, units("0.1")] }) },
    { to: checkout, value: 0n, data: encodeFunctionData({ abi: checkoutAbi, functionName: "pay", args: [order1, units("0.1")] }) },
  ];
  const deadline = now + 3600n;
  const execDigest = executeDigest(chainId, account, calls, 0n, deadline);
  const onChainExecDigest = await publicClient.readContract({
    address: account,
    abi: signatoryAccountAbi,
    functionName: "executeDigest",
    args: [calls, 0n, deadline],
  });
  if (execDigest !== onChainExecDigest) throw new Error("Execute digest mismatch between client and contract.");
  const pay1 = await send(
    relayer,
    {
      to: account,
      gas: VERIFY_GAS,
      data: encodeFunctionData({ abi: signatoryAccountAbi, functionName: "execute", args: [calls, deadline, await sign(execDigest)] }),
    },
    { label: `${inv1}: pay 0.1 through Checkout` },
  );
  const order1Record = await readOrder(publicClient, checkout, order1);
  record({
    id: "inv-1001",
    title: `${inv1}: pay one bill`,
    what: "One ML-DSA-65 signature authorizes exactly two calls: approve 0.1 tUSD8 to Checkout, and Checkout.pay for this order. The account verifies the signature on-chain, then makes the calls.",
    expected: "success",
    tx: pay1,
    checks: {
      "Checkout order payer": order1Record.payer,
      "Checkout order amount": usd(order1Record.amount),
      "payer is the account": String(order1Record.payer.toLowerCase() === account.toLowerCase()),
    },
  });

  // ---- 4. one signature approves a run of three bills
  const inv2 = `INV-${tag}-1002`;
  const inv3 = `INV-${tag}-1003`;
  const inv4 = `INV-${tag}-1004`;
  const lines: Line[] = [
    checkoutLine(checkout, units("0.2"), inv2, window),
    checkoutLine(checkout, units("0.3"), inv3, window),
    directLine(merchant, units("0.05"), inv4, window),
  ];
  const run = planRun(domain, account, lines, { notAfter: window.validBefore, memo: refOf(`suppliers ${tag}`) });
  for (const [i, line] of lines.entries()) {
    const onChain = await publicClient.readContract({
      address: account,
      abi: signatoryAccountAbi,
      functionName: "lineDigest",
      args: [token, line],
    });
    if (onChain !== run.digests[i]) throw new Error(`Line ${i} digest mismatch between client and contract.`);
  }
  const approvalDigest = runDigest(chainId, account, run);
  const approvalSignature = await sign(approvalDigest);
  const approveData = encodeFunctionData({
    abi: signatoryAccountAbi,
    functionName: "approveRun",
    args: [token, lines, run.notAfter, run.releaser, run.memo, approvalSignature],
  });
  record({
    id: "approve-run",
    title: "Approve a run of three bills with one signature",
    what: `One ML-DSA-65 signature over the Merkle root of three payment lines (${inv2} 0.2, ${inv3} 0.3, ${inv4} 0.05). The contract rebuilds the root and the 0.55 total from the lines. Nothing moves yet.`,
    expected: "success",
    tx: await send(relayer, { to: account, gas: VERIFY_GAS, data: approveData }, { label: "approve run" }),
    checks: { root: run.root, "merchant received so far": usd((await balanceOf(merchant)) - merchantBefore) },
  });

  // ---- 5. tamper: the same proof, another payee
  const tampered: Line = { ...lines[0]!, to: attacker.address, pull: false };
  const tamperData = encodeFunctionData({
    abi: fiatTokenAbi,
    functionName: "transferWithAuthorization",
    args: [
      account,
      tampered.to,
      tampered.value,
      tampered.validAfter,
      tampered.validBefore,
      tampered.nonce,
      runLineSignature(run.root, merkleProof(run.digests, 0)),
    ],
  });
  record({
    id: "tamper",
    title: `${inv2} rewritten to pay someone else`,
    what: "The approved line with its payee changed to an attacker's address, submitted with the genuine Merkle proof. The token asks the account; the account says no.",
    expected: "reverted",
    reason: await revertReason(relayer.address, { to: token, data: tamperData }),
    tx: await send(relayer, { to: token, gas: REJECT_GAS, data: tamperData }, { expectRevert: true, label: "tampered line" }),
    checks: { "attacker balance": usd(await balanceOf(attacker.address)) },
  });

  // ---- 6. settle the two Checkout orders, each on its own
  for (const [i, invoice] of [inv2, inv3].entries()) {
    const line = lines[i]!;
    const orderId = refOf(invoice);
    const pinTx = await send(
      relayer,
      {
        to: account,
        data: encodeFunctionData({
          abi: signatoryAccountAbi,
          functionName: "pin",
          args: [run.root, run.digests[i]!, merkleProof(run.digests, i), "0x"],
        }),
      },
      { label: `${invoice}: pin` },
    );
    const payTx = await send(
      relayer,
      {
        to: checkout,
        data: encodeFunctionData({
          abi: checkoutAbi,
          functionName: "payWithAuthorization",
          args: [orderId, account, line.value, line.validAfter, line.validBefore, 0, zeroHash, zeroHash],
        }),
      },
      { label: `${invoice}: Checkout.payWithAuthorization` },
    );
    const order = await readOrder(publicClient, checkout, orderId);
    record({
      id: `pin-${1002 + i}`,
      title: `${invoice}: show the line belongs to the approved run`,
      what: "Checkout only takes a 65-byte (v, r, s) signature, too small for a Merkle proof. `pin` records that this digest is a line of the approved run. It needs no signature and grants nothing new.",
      expected: "success",
      tx: pinTx,
    });
    record({
      id: `inv-${1002 + i}`,
      title: `${invoice}: settle through the organizers' Checkout`,
      what: "The starter kit's unmodified Checkout.payWithAuthorization, called with v, r and s all zero. tUSD8 asks the account whether the authorization is valid; the account recognizes the pinned line. No post-quantum check happens here: that was paid for once, at approval.",
      expected: "success",
      tx: payTx,
      checks: {
        "Checkout order payer": order.payer,
        "Checkout order amount": usd(order.amount),
        "merchant received so far": usd((await balanceOf(merchant)) - merchantBefore),
      },
    });
  }

  // ---- 7. replays
  const replayPay = encodeFunctionData({
    abi: checkoutAbi,
    functionName: "payWithAuthorization",
    args: [refOf(inv2), account, lines[0]!.value, lines[0]!.validAfter, lines[0]!.validBefore, 0, zeroHash, zeroHash],
  });
  record({
    id: "replay-pay",
    title: `${inv2} submitted a second time`,
    what: "The same order again. Checkout refuses it, and tUSD8 has already burned the authorization's nonce.",
    expected: "reverted",
    reason: await revertReason(relayer.address, { to: checkout, data: replayPay }),
    tx: await send(relayer, { to: checkout, gas: REJECT_GAS, data: replayPay }, { expectRevert: true, label: "replayed payment" }),
    checks: {
      "token nonce used": String(
        await publicClient.readContract({
          address: token,
          abi: fiatTokenAbi,
          functionName: "authorizationState",
          args: [account, lines[0]!.nonce],
        }),
      ),
    },
  });
  record({
    id: "replay-approval",
    title: "The signed approval submitted a second time",
    what: "The same run, the same valid signature. The account has seen this root.",
    expected: "reverted",
    reason: await revertReason(relayer.address, { to: account, data: approveData }),
    tx: await send(relayer, { to: account, gas: REJECT_GAS, data: approveData }, { expectRevert: true, label: "replayed approval" }),
  });

  // ---- 8. stop payment on the third line with the brake, then try to settle it
  const brakeSignature = await brake.sign({ hash: stopLineDigest(chainId, account, run.digests[2]!) });
  record({
    id: "stop",
    title: `${inv4}: stop payment`,
    what: "The brake is an ordinary ECDSA key. It signs a stop for this one line and a relayer submits it. That key can stop payments and freeze the account; it cannot pay anyone.",
    expected: "success",
    tx: await send(
      relayer,
      {
        to: account,
        data: encodeFunctionData({ abi: signatoryAccountAbi, functionName: "stopLine", args: [run.digests[2]!, brakeSignature] }),
      },
      { label: `${inv4}: stop` },
    ),
  });
  const stoppedData = encodeFunctionData({
    abi: fiatTokenAbi,
    functionName: "transferWithAuthorization",
    args: [
      account,
      lines[2]!.to,
      lines[2]!.value,
      lines[2]!.validAfter,
      lines[2]!.validBefore,
      lines[2]!.nonce,
      runLineSignature(run.root, merkleProof(run.digests, 2)),
    ],
  });
  record({
    id: "stopped-line",
    title: `${inv4} submitted after the stop`,
    what: "A line of an approved run with a valid proof, but stopped. It does not settle.",
    expected: "reverted",
    reason: await revertReason(relayer.address, { to: token, data: stoppedData }),
    tx: await send(relayer, { to: token, gas: REJECT_GAS, data: stoppedData }, { expectRevert: true, label: "stopped line" }),
  });

  // ---- 9. the same 0.05, paid now: the ML-DSA signature goes straight to the token
  const direct = directLine(merchant, units("0.05"), `${inv4}-R`, window);
  const directTokenDigest = lineDigest(domain, account, direct);
  const wrapped = authorizeDigest(chainId, account, directTokenDigest);
  const onChainWrapped = await publicClient.readContract({
    address: account,
    abi: signatoryAccountAbi,
    functionName: "authorizeDigest",
    args: [directTokenDigest],
  });
  if (wrapped !== onChainWrapped) throw new Error("Authorize digest mismatch between client and contract.");
  const directData = encodeFunctionData({
    abi: fiatTokenAbi,
    functionName: "transferWithAuthorization",
    args: [account, direct.to, direct.value, direct.validAfter, direct.validBefore, direct.nonce, inlineSignature(await sign(wrapped))],
  });
  record({
    id: "inline",
    title: `${inv4}-R: pay directly on the token`,
    what: "A transaction to the tUSD8 contract itself, carrying a 3,309-byte ML-DSA-65 signature where an ECDSA signature would normally go. tUSD8 asks the account (ERC-1271), the account runs the verifier, the money moves. No wrapper contract touches the funds.",
    expected: "success",
    tx: await send(relayer, { to: token, gas: VERIFY_GAS, data: directData }, { label: `${inv4}-R: inline payment on the token` }),
    checks: { "merchant received so far": usd((await balanceOf(merchant)) - merchantBefore) },
  });

  // ---- 10. what an ECDSA key can do to this account: nothing
  await send(
    deployer,
    { to: token, data: encodeFunctionData({ abi: fiatTokenAbi, functionName: "transfer", args: [account, units("0.01")] }) },
    { label: "leave 0.01 in the account" },
  );
  const theft = directLine(attacker.address, units("0.01"), `theft-${tag}`, window);
  const theftSignature = await attacker.sign({ hash: lineDigest(domain, account, theft) });
  const theftData = encodeFunctionData({
    abi: fiatTokenAbi,
    functionName: "transferWithAuthorization",
    args: [account, theft.to, theft.value, theft.validAfter, theft.validBefore, theft.nonce, theftSignature],
  });
  record({
    id: "ecdsa-attack",
    title: "An ECDSA key tries to spend from the account",
    what: "A correctly formed EIP-3009 authorization for the account's remaining balance, signed with an ECDSA key. The account has no ECDSA owner, so no ECDSA key, stolen or computed, can authorize anything.",
    expected: "reverted",
    reason: await revertReason(relayer.address, { to: token, data: theftData }),
    tx: await send(relayer, { to: token, gas: REJECT_GAS, data: theftData }, { expectRevert: true, label: "ECDSA attack" }),
    checks: { "account balance after": usd(await balanceOf(account)), "attacker balance": usd(await balanceOf(attacker.address)) },
  });

  // ---- summary
  const merchantReceived = (await balanceOf(merchant)) - merchantBefore;
  const relayerGasSpent = relayerGasBefore - (await publicClient.getBalance({ address: relayer.address }));
  const expectedTotal = units("0.65");
  if (merchantReceived !== expectedTotal) throw new Error(`Merchant received ${usd(merchantReceived)}, expected ${usd(expectedTotal)}.`);

  const out = {
    network: { name: chain.name, chainId, rehearsal: onFork },
    generatedAt: new Date().toISOString(),
    run: tag,
    signer: { kind: signer.kind, ...signer.version() },
    contracts: { verifier, factory, checkout, token, merchant },
    account: { address: account, keyHash, brake: brake.address, salt, publicKeyBytes: (publicKey.length - 2) / 2 },
    totals: {
      merchantReceived: usd(merchantReceived),
      postQuantumChecks: 3,
      paymentsSettled: 4,
      rejectedOnChain: steps.filter((s) => s.expected === "reverted").length,
      relayerGasSpent: qday(relayerGasSpent),
    },
    steps,
  };
  const file = onFork ? "evidence/fork-rehearsal.json" : "evidence/aevum-testnet.json";
  writeJson(file, out);
  log(`\nmerchant received ${usd(merchantReceived)}; relayer spent ${qday(relayerGasSpent)}; wrote ${file}`);
  if (!onFork) log(`account: ${explorer.address(account)}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
