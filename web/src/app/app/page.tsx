import type { Metadata } from "next";
import { Console } from "@/components/console/Console";
import { Header } from "@/components/site/Header";
import { WalletControl } from "@/components/wallet/WalletControl";
import styles from "../pages.module.css";

export const metadata: Metadata = {
  title: "App",
  description:
    "One click opens a Signatory account on Aevum testnet, funds it with test tUSD8 and approves three bills with one ML-DSA-65 signature. Then settle, stop or try to alter them yourself. No wallet, no gas.",
};

export default function AppPage() {
  return (
    <div className={`desk ${styles.desk}`}>
      <div className={`plate ${styles.sheet}`}>
        <Header current="app" end={<WalletControl />} />
        <main id="main">
          <Console />
        </main>
      </div>
    </div>
  );
}
