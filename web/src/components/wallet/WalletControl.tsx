"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Copy } from "@/components/atlas/Copy";
import { AddressLink } from "@/components/atlas/TxLink";
import { Network, Token } from "@/components/platform/Marks";
import { chain } from "@/lib/chain";
import { liveConnection, picker } from "@/lib/connection";
import { money, shortAddress } from "@/lib/format";
import { useConnection, useHeld, useWallet } from "@/lib/hooks";
import { findWallet } from "@/lib/injected";
import { walletStore } from "@/lib/wallet";
import { knownByRdns } from "@/lib/wallets";
import { DemoMark, OpenMark, WalletMark } from "./WalletMark";
import { WalletPicker } from "./WalletPicker";
import styles from "./Wallet.module.css";

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function Chevron() {
  return (
    <svg className={styles.chevron} width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
      <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

/** A whole address on two even lines of 21 characters, so it never breaks where the column happens to end. */
function Whole({ address }: { address: string }) {
  return (
    <span className="figure">
      {address.slice(0, 21)}
      <br />
      {address.slice(21)}
    </span>
  );
}

/**
 * The app header's right-hand slot: whose wallet is in use, where a visitor looks for it.
 *
 *   no wallet yet          an open ring and "Connect wallet", which opens the list of wallets
 *   a wallet is connected  its mark and address; pressed, what it holds and what it is to the account
 *   the demo wallet        a dotted ring and "Demo wallet"; pressed, what that is, and the way to one's own
 *
 * Every face is the same object: a ruled tile at the left, a label at the right. It is never
 * filled, so the page's own principal action stays the only one.
 *
 * Connecting is always optional: the app works without it, on a wallet made in this browser.
 */
export function WalletControl() {
  const live = useConnection();
  const account = useWallet() ?? null;
  const [menu, setMenu] = useState(false);
  const [working, setWorking] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  // Asked, in the panel, before the demo key is forgotten.
  const [sure, setSure] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  // The wallet connected now (or being asked after a reload), and the one this account was opened with.
  const linked = live.connection;
  const bound = account?.source === "own" ? (account.connection ?? null) : null;
  const face = linked ? "linked" : bound ? "asleep" : account ? "demo" : "connect";
  const address = linked?.address ?? bound?.address ?? account?.legacy.address;
  // What it holds is read while the panel is open.
  const held = useHeld(address, menu);

  useEffect(() => {
    if (!menu) return;
    const press = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setMenu(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", key);
    };
  }, [menu]);

  const balance =
    held === null ? (
      "reading"
    ) : (
      <>
        {money(held)} test <Token />
      </>
    );
  const toggle = () => {
    setTrouble(null);
    setSure(false);
    setMenu((on) => !on);
  };
  /** Runs something the wallet has to answer; the menu stays open and says what went wrong, if anything did. */
  const attempt = async (work: () => Promise<unknown>, then?: () => void) => {
    setWorking(true);
    setTrouble(null);
    try {
      await work();
      then?.();
    } catch (failure) {
      setTrouble(failure instanceof Error ? failure.message : "The wallet did not answer.");
    } finally {
      setWorking(false);
    }
  };
  const reconnect = async () => {
    const wallet = bound ? await findWallet(bound.rdns) : undefined;
    if (!wallet) {
      setMenu(false);
      picker.open();
      return;
    }
    await attempt(
      () => liveConnection.connect(wallet),
      () => setMenu(false),
    );
  };
  const startOver = () => {
    setMenu(false);
    setSure(false);
    walletStore.forget();
  };

  return (
    <div
      className={styles.wallet}
      ref={wrap}
      onBlur={(event) => {
        // Focus that leaves the control closes its panel; a press inside it does not.
        if (menu && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenu(false);
      }}
    >
      {face === "connect" ? (
        <button type="button" className={`btn small ${styles.chip}`} data-face="connect" onClick={picker.open}>
          <OpenMark size={20} />
          {/* One piece, so the button's own spacing does not come between the two words. */}
          <span>
            Connect<span className={styles.rest}> wallet</span>
          </span>
        </button>
      ) : (
        <button
          ref={trigger}
          type="button"
          className={`btn small ${styles.chip}`}
          data-face={face}
          aria-expanded={menu}
          aria-controls={id}
          onClick={toggle}
        >
          {face === "demo" ? (
            <>
              <DemoMark size={20} />
              Demo wallet
            </>
          ) : (
            <>
              <WalletMark icon={linked ? live.icon : bound ? knownByRdns(bound.rdns)?.icon : undefined} size={20} />
              <span className="sr-only">{face === "asleep" ? "Your wallet, not connected: " : `Your wallet, ${linked?.name}: `}</span>
              <span className="figure">{shortAddress(address ?? "")}</span>
            </>
          )}
          <Chevron />
        </button>
      )}

      {menu && face !== "connect" && (
        <div className={styles.menu} id={id} tabIndex={-1} role="group" aria-label={face === "demo" ? "The demo wallet" : "Your wallet"}>
          {face === "linked" && linked && (
            <>
              <div className={styles.menuHead}>
                <WalletMark icon={live.icon} size={32} />
                <div>
                  <p className="name">{linked.name}</p>
                  <p>{live.status === "restoring" ? "Asking it whether it still knows this page" : "Connected to this page"}</p>
                </div>
              </div>
              <p className={styles.whole}>
                <Whole address={linked.address} />
                <Copy text={linked.address} what="your wallet’s address" />
              </p>
              <dl className={styles.facts}>
                <div>
                  <dt>Network</dt>
                  <dd>
                    {live.chainId === null ? (
                      "not said yet"
                    ) : live.chainId === chain.id ? (
                      <>
                        <Network /> testnet
                      </>
                    ) : (
                      <>
                        another one (chain {live.chainId}). It is moved to Aevum before anything is signed.{" "}
                        <button
                          type="button"
                          className={styles.inline}
                          disabled={working}
                          onClick={() => void attempt(() => liveConnection.toAevum())}
                        >
                          Move it now
                        </button>
                      </>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Holds</dt>
                  <dd>{balance}</dd>
                </div>
                <div>
                  <dt>Gas</dt>
                  <dd>none: this site pays it</dd>
                </div>
              </dl>
              <p className={styles.role}>
                {!account
                  ? "It will fund the account you open and hold its brake. It cannot spend from that account."
                  : !bound
                    ? "Not in use: this account was started with the demo wallet, which holds its brake."
                    : same(bound.address, linked.address)
                      ? "It funds this account and holds its brake. It cannot spend from the account."
                      : `This account was opened with ${shortAddress(bound.address)}. Switch ${linked.name} to that address to fund the account or use its brake.`}
              </p>
              {trouble && <p className={styles.trouble}>{trouble}</p>}
              {sure ? (
                <>
                  <p className={styles.role}>
                    Starting again forgets the demo key in this browser. The demo account stays on Aevum, but nothing here will be able to
                    sign for it.
                  </p>
                  <div className={styles.menuActions}>
                    <button type="button" className="btn small" onClick={() => setSure(false)}>
                      Keep it
                    </button>
                    <button type="button" className="btn small danger" onClick={startOver}>
                      Forget the demo key
                    </button>
                  </div>
                </>
              ) : (
                <div className={styles.menuActions}>
                  {account && !bound && (
                    <button type="button" className="btn small" onClick={() => setSure(true)}>
                      Start a new account with it
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => {
                      setMenu(false);
                      void liveConnection.disconnect();
                    }}
                  >
                    Disconnect
                  </button>
                </div>
              )}
            </>
          )}

          {face === "asleep" && bound && (
            <>
              <div className={styles.menuHead}>
                <WalletMark icon={knownByRdns(bound.rdns)?.icon} size={32} />
                <div>
                  <p className="name">{bound.name}</p>
                  <p>Not connected right now</p>
                </div>
              </div>
              <p className={styles.whole}>
                <Whole address={bound.address} />
                <Copy text={bound.address} what="your wallet’s address" />
              </p>
              <p className={styles.role}>
                This account was opened with it: it funds the account and holds its brake. The wallet is locked, or no longer shares that
                address with this page. It is asked again when something needs its signature.
              </p>
              {trouble && <p className={styles.trouble}>{trouble}</p>}
              <div className={styles.menuActions}>
                <button type="button" className="btn small" disabled={working} data-busy={working} onClick={() => void reconnect()}>
                  Reconnect
                </button>
              </div>
            </>
          )}

          {face === "demo" && account && (
            <>
              <div className={styles.menuHead}>
                <DemoMark size={32} />
                <div>
                  <p className="name">Demo wallet</p>
                  <p>Made in this browser, for this visit</p>
                </div>
              </div>
              <dl className={styles.facts}>
                <div>
                  <dt>Address</dt>
                  <dd>
                    <AddressLink address={account.legacy.address} />
                  </dd>
                </div>
                <div>
                  <dt>Holds</dt>
                  <dd>{balance}</dd>
                </div>
              </dl>
              <p className={styles.role}>
                This site lends it test tUSD8. It funds the account and holds its brake, with nothing installed and nothing of yours at
                stake. Your own wallet can do both instead.
              </p>
              <div className={styles.menuActions}>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    setMenu(false);
                    picker.open();
                  }}
                >
                  Connect your own wallet
                </button>
              </div>
            </>
          )}
        </div>
      )}
      <WalletPicker />
    </div>
  );
}
