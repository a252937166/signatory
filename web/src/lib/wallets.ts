import { coinbase, metamask, okx, rabby, tokenPocket, trust } from "@/components/wallet/marks";

/**
 * The wallets this page names when a visitor asks to connect one.
 *
 * Any wallet that announces itself in the browser (EIP-6963), or sets `window.ethereum`, can be
 * connected whether it is listed here or not. This list is for the rest of the picker: the names
 * a visitor looks for, where to get each one, and how to open this page inside its app on a phone.
 * Every wallet here takes a custom EVM network, which Aevum testnet is.
 */
export interface KnownWallet {
  id: string;
  name: string;
  /** The reverse-DNS names it announces itself under. */
  rdns: string[];
  /** Its mark, as a data: image. */
  icon: string;
  /** Where to get it. */
  get: string;
  /**
   * A link that opens a page in the wallet's own browser on a phone, where the wallet documents
   * one. Inside that browser the wallet is simply found, like an extension on a desktop.
   */
  open?: (page: string) => string;
  /** How to recognise it when all it left is `window.ethereum`. */
  flags: string[];
}

export const KNOWN_WALLETS: KnownWallet[] = [
  {
    id: "metamask",
    name: "MetaMask",
    rdns: ["io.metamask", "io.metamask.mobile", "io.metamask.flask"],
    icon: metamask,
    get: "https://metamask.io/download",
    // docs.metamask.io, "Use deeplinks": the page's address without its scheme.
    open: (page) => `https://link.metamask.io/dapp/${page.replace(/^https?:\/\//, "")}`,
    flags: ["isMetaMask"],
  },
  {
    id: "okx",
    name: "OKX Wallet",
    rdns: ["com.okex.wallet"],
    icon: okx,
    get: "https://web3.okx.com/download",
    // web3.okx.com/build/docs, "App universal link": the app's own link, wrapped in the download page's.
    open: (page) =>
      `https://web3.okx.com/download?deeplink=${encodeURIComponent(`okx://wallet/dapp/url?dappUrl=${encodeURIComponent(page)}`)}`,
    flags: ["isOkxWallet", "isOKExWallet"],
  },
  {
    id: "rabby",
    name: "Rabby",
    rdns: ["io.rabby"],
    icon: rabby,
    get: "https://rabby.io",
    flags: ["isRabby"],
  },
  {
    id: "coinbase",
    name: "Coinbase Wallet",
    rdns: ["com.coinbase.wallet"],
    icon: coinbase,
    get: "https://www.coinbase.com/wallet/downloads",
    // docs.cdp.coinbase.com, "Mobile dapp integration".
    open: (page) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(page)}`,
    flags: ["isCoinbaseWallet"],
  },
  {
    id: "trust",
    name: "Trust Wallet",
    rdns: ["com.trustwallet.app"],
    icon: trust,
    get: "https://trustwallet.com/download",
    // developer.trustwallet.com, "Deep linking": coin 60 is Ethereum, which is to say any EVM chain.
    open: (page) => `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(page)}`,
    flags: ["isTrust", "isTrustWallet"],
  },
  {
    id: "tokenpocket",
    name: "TokenPocket",
    rdns: ["pro.tokenpocket"],
    icon: tokenPocket,
    get: "https://www.tokenpocket.pro/en/download/app",
    flags: ["isTokenPocket"],
  },
];

export function knownByRdns(rdns: string): KnownWallet | undefined {
  return KNOWN_WALLETS.find((wallet) => wallet.rdns.includes(rdns));
}

/**
 * Which wallet stands behind a bare `window.ethereum`. Several wallets also answer to MetaMask's
 * flag so that older pages accept them, so MetaMask is asked about last.
 */
export function knownByFlags(provider: unknown): KnownWallet | undefined {
  const flags = provider as Record<string, unknown> | null | undefined;
  if (!flags) return undefined;
  const set = (wallet: KnownWallet) => wallet.flags.some((flag) => flags[flag] === true);
  return (
    KNOWN_WALLETS.filter((wallet) => wallet.id !== "metamask").find(set) ??
    KNOWN_WALLETS.filter((wallet) => wallet.id === "metamask").find(set)
  );
}
