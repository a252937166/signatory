"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Address } from "viem";
import type { DemoStatus } from "@signatory/core";
import { fetchStatus } from "./api";
import { client } from "./chain";
import { liveConnection, picker, type Live } from "./connection";
import { foundWallets, type FoundWallet } from "./injected";
import { balanceOf } from "./operations";
import { walletStore, type AppWallet } from "./wallet";

/** The latest Aevum block number, polled while the tab is visible. */
export function useBlock(intervalMs = 4_000): bigint | null {
  const [block, setBlock] = useState<bigint | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => {
      if (document.visibilityState !== "visible") return;
      client
        .getBlockNumber({ cacheTime: 0 })
        .then((value) => alive && setBlock(value))
        .catch(() => undefined);
    };
    read();
    const timer = window.setInterval(read, intervalMs);
    document.addEventListener("visibilitychange", read);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [intervalMs]);
  return block;
}

/**
 * What the live demo can do right now, asked of this site's server every 20 seconds while
 * anything on the page is showing it, and at once when the visitor asks to try again.
 */
const demoStatus = (() => {
  let value: DemoStatus | null | undefined = undefined;
  let asking: Promise<void> | null = null;
  let timer: number | undefined;
  const listeners = new Set<() => void>();
  const read = (): Promise<void> =>
    (asking ??= fetchStatus()
      .then((answer) => void (value = answer))
      .catch(() => void (value = null))
      .finally(() => {
        asking = null;
        for (const listener of listeners) listener();
      }));
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) {
        void read();
        timer = window.setInterval(() => void read(), 20_000);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.clearInterval(timer);
      };
    },
    get: () => value,
    getServer: () => undefined,
    read,
  };
})();

/** What the live demo can do right now. `undefined` while loading, `null` if the server did not answer. */
export function useStatus(): DemoStatus | null | undefined {
  return useSyncExternalStore(demoStatus.subscribe, demoStatus.get, demoStatus.getServer);
}

/** Asks this site's server again now. */
export function retryStatus(): Promise<void> {
  return demoStatus.read();
}

/** The visitor's wallet for the app, from this browser's storage. `undefined` until the browser has been asked. */
export function useWallet(): AppWallet | null | undefined {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const wallet = useSyncExternalStore(walletStore.subscribe, () => walletStore.get(), walletStore.getServer);
  return ready ? wallet : undefined;
}

/**
 * The visitor's own wallet as it stands right now: connected to this page or not. On the server
 * and until the browser has been asked it is idle, like a first visit.
 */
export function useConnection(): Live {
  return useSyncExternalStore(liveConnection.subscribe, liveConnection.get, liveConnection.getServer);
}

/** The wallets found in this browser, kept current as they announce themselves. */
export function useFoundWallets(): FoundWallet[] {
  return useSyncExternalStore(foundWallets.subscribe, foundWallets.get, foundWallets.getServer);
}

/** Whether the list of wallets is open. */
export function usePickerOpen(): boolean {
  return useSyncExternalStore(picker.subscribe, picker.get, picker.getServer);
}

/**
 * The tUSD8 an address holds: read when asked for, read again every so often, and tried again
 * soon after a read that failed. Null until the first answer for that address.
 */
export function useHeld(address: Address | undefined, active = true): bigint | null {
  const [held, setHeld] = useState<{ of: Address; value: bigint } | null>(null);
  useEffect(() => {
    if (!address || !active) return;
    let alive = true;
    let timer: number | undefined;
    const read = () => {
      balanceOf(address).then(
        (value) => {
          if (!alive) return;
          setHeld({ of: address, value });
          timer = window.setTimeout(read, 15_000);
        },
        () => {
          if (alive) timer = window.setTimeout(read, 3_000);
        },
      );
    };
    read();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [address, active]);
  return held && address && held.of === address ? held.value : null;
}

/** A clock in whole seconds, for relative times. */
export function useNow(intervalMs = 1_000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** True below a viewport width. False on the server and until the browser has been asked. */
export function useNarrow(maxWidth: number): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [maxWidth]);
  return narrow;
}
