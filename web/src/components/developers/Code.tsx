import type { ReactNode } from "react";
import { Copy } from "@/components/atlas/Copy";
import styles from "./Developers.module.css";

type Language = "ts" | "solidity" | "sh" | "text";

const LABELS: Record<Language, string> = { ts: "TypeScript", solidity: "Solidity", sh: "Terminal", text: "It prints" };

/** Where a line's comment starts, or -1. `// ` with its space, so the slashes of a URL are not taken for one. */
function commentAt(line: string, language: Language): number {
  if (language === "text") return -1;
  if (language === "sh") {
    const hash = /(^|\s)#\s/.exec(line);
    return hash ? hash.index + hash[1]!.length : -1;
  }
  const at = line.indexOf("// ");
  return at === 0 || (at > 0 && /\s/.test(line[at - 1]!)) ? at : -1;
}

/**
 * A block of code as it is in the repository. Comments are set in the note ink, so the three or
 * four sentences that say what the code does can be read down the block on their own.
 */
export function Code({ code, language, name, children }: { code: string; language: Language; name?: string; children?: ReactNode }) {
  const lines = code.split("\n");
  return (
    <figure className={styles.code}>
      <figcaption>
        {name ? <span className="figure">{name}</span> : <span className="legend quiet">{LABELS[language]}</span>}
        {children}
        {language !== "text" && <Copy text={code} what={name ?? (language === "sh" ? "the commands" : "the code")} />}
      </figcaption>
      <pre tabIndex={0} aria-label={name ?? LABELS[language]}>
        <code>
          {lines.map((line, n) => {
            const at = commentAt(line, language);
            return (
              <span key={n}>
                {at < 0 ? (
                  line
                ) : (
                  <>
                    {line.slice(0, at)}
                    <span className={styles.comment}>{line.slice(at)}</span>
                  </>
                )}
                {n < lines.length - 1 ? "\n" : ""}
              </span>
            );
          })}
        </code>
      </pre>
    </figure>
  );
}
