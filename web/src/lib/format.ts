import { formatUnits } from "viem";
import { TUSD8_DECIMALS } from "@signatory/core";

/** A tUSD8 amount with at least two decimals and no trailing noise: 0.30, 0.649, 12.00. */
export function money(value: bigint): string {
  const [whole, fraction = ""] = formatUnits(value, TUSD8_DECIMALS).split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return `${Number(whole).toLocaleString("en-US")}.${trimmed.padEnd(2, "0")}`;
}

/** A tUSD8 amount with exactly three decimals, so a column of them lines up. */
export function amount(value: bigint): string {
  const [whole, fraction = ""] = formatUnits(value, TUSD8_DECIMALS).split(".");
  const kept = fraction.replace(/0+$/, "");
  return `${Number(whole).toLocaleString("en-US")}.${kept.padEnd(3, "0")}`;
}

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
export const shortHash = (hash: string) => `${hash.slice(0, 10)}…${hash.slice(-6)}`;

export const integer = (value: bigint | number) => Number(value).toLocaleString("en-US");

/** 23 Nov 2026, 12:19 UTC */
export function utc(seconds: bigint | number): string {
  const date = new Date(Number(seconds) * 1000);
  const day = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const time = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  return `${day}, ${time} UTC`;
}

/** 23 Nov, 12:19: a UTC time for a table cell, where the text around it has already said UTC. */
export function utcShort(seconds: bigint | number): string {
  const date = new Date(Number(seconds) * 1000);
  const day = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const time = date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  return `${day}, ${time}`;
}

/** 23 Nov */
export function utcDay(seconds: bigint | number): string {
  return new Date(Number(seconds) * 1000).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "in 2 min", "in 45 s", "3 days ago" */
export function relative(seconds: bigint | number, now: number): string {
  const delta = Number(seconds) - now;
  const abs = Math.abs(delta);
  const unit = abs < 90 ? [abs, "s"] : abs < 5400 ? [abs / 60, "min"] : abs < 129_600 ? [abs / 3600, "h"] : [abs / 86_400, "days"];
  const text = `${Math.max(1, Math.round(unit[0] as number))} ${unit[1]}`;
  return delta >= 0 ? `in ${text}` : `${text} ago`;
}
