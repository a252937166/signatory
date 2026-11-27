"use client";

import { useEffect, useRef, useState } from "react";
import { Copy } from "@/components/atlas/Copy";
import { Onward, Outward, StateGlyph } from "@/components/atlas/Glyphs";
import { chain } from "@/lib/chain";
import { liveConnection, picker } from "@/lib/connection";
import { shortAddress } from "@/lib/format";
import { useFoundWallets, usePickerOpen } from "@/lib/hooks";
import { findWallets, type ConnectStep, type FoundWallet } from "@/lib/injected";
import { KNOWN_WALLETS } from "@/lib/wallets";
import { WalletMark } from "./WalletMark";
import styles from "./Wallet.module.css";

/** What a wallet is being asked while it connects. Its own window shows the request; this says which. */
const ASKING: Record<ConnectStep, (name: string) => string> = {
  account: (name) => `Asking for your address. Answer it in ${name}.`,
  network: (name) => `Asking it for QDay Aevum testnet. Answer it in ${name}.`,
};

/**
 * The list of wallets: those found in this browser, which connect when pressed, and the others a
 * visitor might be looking for, with where to get each. On a phone outside a wallet's own
 * browser, a wallet's row opens this page inside its app instead.
 */
export function WalletPicker() {
  const open = usePickerOpen();
  const found = useFoundWallets();
  const dialog = useRef<HTMLDialogElement>(null);
  const closing = useRef<number | undefined>(undefined);
  const [pending, setPending] = useState<{ rdns: string; step: ConnectStep } | null>(null);
  const [problem, setProblem] = useState<{ rdns: string; text: string } | null>(null);
  const [landed, setLanded] = useState<{ rdns: string; address: string } | null>(null);
  // A phone browser has no extensions; the page's own address is only of use to a wallet app if it is public.
  const [phone, setPhone] = useState(false);
  const [page, setPage] = useState<string | null>(null);

  useEffect(() => {
    setPhone(/Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent));
    const { protocol, hostname, origin, pathname } = window.location;
    if (protocol === "https:" && !/^(localhost|127\.|\[::1\]$)/.test(hostname)) setPage(`${origin}${pathname}`);
  }, []);

  // The dialog element is the modal; this keeps it in step with the store, and the page still behind it.
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      setProblem(null);
      setLanded(null);
      const root = document.documentElement;
      const gap = window.innerWidth - root.clientWidth;
      root.style.overflow = "hidden";
      if (gap > 0) root.style.paddingRight = `${gap}px`;
      node.showModal();
      // The first thing to press is the first wallet, not the way out. A wallet that loads late is asked for again.
      node.querySelector<HTMLElement>("li button, li a")?.focus();
      void findWallets();
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  useEffect(
    () => () => {
      window.clearTimeout(closing.current);
      document.documentElement.style.overflow = "";
      document.documentElement.style.paddingRight = "";
    },
    [],
  );

  const connect = async (wallet: FoundWallet) => {
    setPending({ rdns: wallet.rdns, step: "account" });
    setProblem(null);
    try {
      const connection = await liveConnection.connect(wallet, (step) => setPending({ rdns: wallet.rdns, step }));
      setLanded({ rdns: wallet.rdns, address: connection.address });
      // Long enough to read that it worked; the header's control carries it from there.
      closing.current = window.setTimeout(picker.close, 700);
    } catch (failure) {
      setProblem({ rdns: wallet.rdns, text: failure instanceof Error ? failure.message : `${wallet.name} did not connect.` });
    } finally {
      setPending(null);
    }
  };

  // On a phone, with a public address to hand over, a row opens this page inside that wallet's app.
  const inApp = phone && page !== null;
  const others = KNOWN_WALLETS.filter(
    (known) =>
      !found.some((wallet) => known.rdns.includes(wallet.rdns) || (wallet.icon !== undefined && wallet.icon === known.icon)) &&
      (!inApp || known.open !== undefined),
  );
  const busyWith = pending ? found.find((wallet) => wallet.rdns === pending.rdns) : undefined;
  const said =
    busyWith && pending
      ? ASKING[pending.step](busyWith.name)
      : landed
        ? `Connected as ${shortAddress(landed.address)}.`
        : (problem?.text ?? "");

  return (
    <dialog
      ref={dialog}
      className={styles.picker}
      aria-labelledby="picker-title"
      aria-describedby="picker-lead"
      onClose={() => {
        window.clearTimeout(closing.current);
        document.documentElement.style.overflow = "";
        document.documentElement.style.paddingRight = "";
        picker.close();
      }}
      onClick={(event) => {
        // A press on the veil around the sheet closes it; one inside does not.
        if (event.target === event.currentTarget) picker.close();
      }}
    >
      <div className={styles.pickerHead}>
        <h2 id="picker-title" className="name heading">
          Connect a wallet
        </h2>
        <button type="button" className={styles.close} aria-label="Close" onClick={picker.close}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M1.5 1.5l9 9M10.5 1.5l-9 9" fill="none" stroke="currentColor" strokeWidth="1.3" />
          </svg>
        </button>
        <p id="picker-lead">It funds your account and holds its brake. It only signs what it shows you in full: no transaction, no gas.</p>
      </div>

      <div className={styles.pickerBody}>
        {found.length > 0 && (
          <>
            <h3 className="legend quiet">In this browser</h3>
            <ul className={styles.list}>
              {found.map((wallet) => {
                const working = pending?.rdns === wallet.rdns;
                const done = landed?.rdns === wallet.rdns;
                const failed = problem?.rdns === wallet.rdns;
                return (
                  <li key={wallet.rdns}>
                    <button
                      type="button"
                      className={styles.row}
                      data-state={working ? "working" : done ? "done" : failed ? "failed" : undefined}
                      disabled={pending !== null || landed !== null}
                      onClick={() => void connect(wallet)}
                    >
                      <WalletMark icon={wallet.icon} size={32} />
                      <span className={styles.rowText}>
                        <strong>{wallet.name}</strong>
                        {working && pending && <span>{ASKING[pending.step](wallet.name)}</span>}
                        {done && landed && (
                          <span>
                            Connected as <span className="figure">{shortAddress(landed.address)}</span>.
                          </span>
                        )}
                        {failed && problem && <span className={styles.rowProblem}>{problem.text}</span>}
                      </span>
                      <span className={styles.rowAct}>
                        {working ? (
                          <StateGlyph kind="working" />
                        ) : done ? (
                          <StateGlyph kind="done" />
                        ) : (
                          <>
                            {failed ? "Try again" : "Connect"} <Onward />
                          </>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {found.length === 0 && (
          <p className={styles.none}>
            {phone
              ? "This browser has no wallet in it. Open this page inside your wallet app, where the wallet is found by itself."
              : "No wallet was found in this browser. Get one below, then reload this page."}
          </p>
        )}

        {others.length > 0 && (
          <>
            <h3 className="legend quiet">{found.length > 0 ? "More wallets" : inApp ? "Open this page in" : "Popular wallets"}</h3>
            <ul className={styles.list}>
              {others.map((known) => {
                const opens = inApp && page !== null && known.open ? known.open(page) : null;
                return (
                  <li key={known.id}>
                    <a className={styles.row} href={opens ?? known.get} {...(opens ? {} : { target: "_blank", rel: "noreferrer" })}>
                      <WalletMark icon={known.icon} size={32} />
                      <span className={styles.rowText}>
                        <strong>{known.name}</strong>
                      </span>
                      <span className={styles.rowAct}>
                        {opens ? "Open in the app" : "Get it"} <Outward />
                        <span className="sr-only">{opens ? " (leaves this browser)" : " (opens its download page)"}</span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {inApp && page !== null ? (
          <p className={styles.any}>
            In any other wallet app, open its browser and go to this page. <Copy text={page} what="this page’s address" />
          </p>
        ) : (
          <p className={styles.any}>
            Any other wallet in this browser that takes a custom network works too: QDay Aevum testnet, chain {chain.id}.
          </p>
        )}
        <p className="sr-only" role="status">
          {said}
        </p>
      </div>

      <div className={styles.pickerFoot}>
        <p>You do not need one: the demo wallet works with nothing installed.</p>
        <button type="button" className="btn small" onClick={picker.close}>
          Not now
        </button>
      </div>
    </dialog>
  );
}
