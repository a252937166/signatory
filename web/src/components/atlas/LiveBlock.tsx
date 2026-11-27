"use client";

import { integer } from "@/lib/format";
import { useBlock } from "@/lib/hooks";
import styles from "./LiveBlock.module.css";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/**
 * The current Aevum block, read by this browser from the public RPC.
 *
 * It is set as a counter: each place is a wheel of ten digits that rolls to its new value, so a
 * new block is seen arriving rather than found to have changed.
 */
export function LiveBlock({ fallback }: { fallback: number }) {
  const block = useBlock();
  const text = integer(block ?? fallback);
  const places = text.split("");
  return (
    <span className={styles.counter} title="Read from the Aevum RPC by your browser">
      <span className="sr-only">{text}</span>
      <span className={styles.wheels} aria-hidden="true">
        {places.map((char, n) => {
          // Places are counted from the right, so a wheel keeps its place when the number grows a digit.
          const place = places.length - n;
          return /\d/.test(char) ? (
            <span key={place} className={styles.wheel}>
              <span style={{ transform: `translateY(${-Number(char) * 10}%)` }}>
                {DIGITS.map((digit) => (
                  <span key={digit}>{digit}</span>
                ))}
              </span>
            </span>
          ) : (
            <span key={place}>{char}</span>
          );
        })}
      </span>
    </span>
  );
}
