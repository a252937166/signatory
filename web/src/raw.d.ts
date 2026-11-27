/** A file brought in as its text: `import source from "./file.ts?raw"` (the rule is in `next.config.ts`). */
declare module "*?raw" {
  const text: string;
  export default text;
}
