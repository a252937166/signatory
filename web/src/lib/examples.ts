import account from "../../../scripts/src/examples/account.ts?raw";
import pay from "../../../scripts/src/examples/pay.ts?raw";
import run from "../../../scripts/src/examples/run.ts?raw";
import verify from "../../../scripts/src/examples/verify.ts?raw";

/**
 * The runnable examples, as they are in the repository.
 *
 * The developers page prints these files rather than a copy of them, so what a visitor reads is
 * what `pnpm example:<name>` runs. They are brought in as text by the bundler (see the `?raw` rule
 * in `next.config.ts`), so nothing is read from disk when the page is served.
 */
const SOURCES = { verify, account, pay, run } as const;
export type ExampleName = keyof typeof SOURCES;

/** The example's code without its header comment, which the page says in its own words. */
export function exampleSource(name: ExampleName): string {
  return SOURCES[name].replace(/^\/\*\*[\s\S]*?\*\/\s*/, "").trimEnd();
}
