import { links } from "@/lib/chain";
import { shortHash } from "@/lib/format";
import { Outward } from "./Glyphs";

/**
 * A transaction that opens the organizers' explorer (plain text on a local fork). It shows its
 * short hash, or a label: a figure in the monospace, or words ("View payment receipt on Aevum") in
 * the text face.
 */
export function TxLink({
  hash,
  label,
  voice = "figure",
  name,
}: {
  hash: string;
  label?: string;
  voice?: "figure" | "text";
  /** What a screen reader hears when the label alone is the same on every row ("Receipt for invoice INV-1002"). */
  name?: string;
}) {
  const href = links.tx(hash);
  // A local fork has no explorer: there the transaction is named by its hash, whatever the label says.
  if (!href) return <span className="figure">{shortHash(hash)}</span>;
  const text = <span className={label && voice === "text" ? undefined : "figure"}>{label ?? shortHash(hash)}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      style={{ whiteSpace: "nowrap" }}
      aria-label={name ? `${name} (opens the Aevum explorer)` : undefined}
    >
      {text} <Outward style={{ display: "inline", verticalAlign: "0.02em", marginLeft: 2 }} />
      <span className="sr-only"> (opens the Aevum explorer)</span>
    </a>
  );
}

/**
 * An address that opens the organizers' explorer (plain text on a local fork).
 *
 *   short  0x4210…4eD5
 *   full   the whole address, which breaks only where its column is too narrow for one line
 *   split  the whole address on two lines of 21 characters, for a column known to be narrow
 *
 * The arrow stays beside the last characters wherever the address breaks.
 */
export function AddressLink({ address, form = "short" }: { address: string; form?: "short" | "full" | "split" }) {
  const href = links.address(address);
  const arrow = href ? (
    <>
      {" "}
      <Outward style={{ display: "inline", verticalAlign: "0.02em", marginLeft: 2 }} />
    </>
  ) : null;
  const tail = (
    <span style={{ whiteSpace: "nowrap" }}>
      {address.slice(-6)}
      {arrow}
    </span>
  );
  const text =
    form === "short" ? (
      <span className="figure" style={{ whiteSpace: "nowrap" }}>
        {address.slice(0, 6)}…{address.slice(-4)}
        {arrow}
      </span>
    ) : form === "split" ? (
      <span className="figure">
        {address.slice(0, 21)}
        <br />
        {address.slice(21, -6)}
        {tail}
      </span>
    ) : (
      <span className="figure" style={{ overflowWrap: "anywhere" }}>
        {address.slice(0, -6)}
        {tail}
      </span>
    );
  if (!href) return text;
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {text}
      <span className="sr-only"> (opens the Aevum explorer)</span>
    </a>
  );
}
