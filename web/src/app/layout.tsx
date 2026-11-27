import type { Metadata, Viewport } from "next";
import { Fragment_Mono, Noto_Serif_Display, Schibsted_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// Names and headlines: an engraved italic, as on a printed star chart.
const serif = Noto_Serif_Display({
  subsets: ["latin"],
  style: ["italic", "normal"],
  weight: ["300", "400", "500"],
  variable: "--font-serif",
  display: "swap",
});
// Everything read at length or pressed.
const sans = Schibsted_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-sans", display: "swap" });
// Measurements: hashes, addresses, coordinates.
const mono = Fragment_Mono({ subsets: ["latin"], weight: "400", variable: "--font-mono", display: "swap" });

// Share images need an absolute address; set NEXT_PUBLIC_SITE_URL where the site is hosted.
const site = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  ...(site ? { metadataBase: new URL(site) } : {}),
  title: { default: "Signatory: the tUSD8 account whose key survives Q-Day", template: "%s · Signatory" },
  description:
    "A tUSD8 business account on QDay Aevum: one ML-DSA-65 signature, verified on-chain, approves a batch of supplier bills, and each then settles through Checkout. Break an elliptic-curve key and nothing moves.",
};

export const viewport: Viewport = { themeColor: "#0b1428", colorScheme: "dark light" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <a className="skip" href="#main">
          Skip to the page
        </a>
        {children}
      </body>
    </html>
  );
}
