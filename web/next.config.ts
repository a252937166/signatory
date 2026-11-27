import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  // `NEXT_OUTPUT=standalone pnpm build` also writes web/.next/standalone: the server with only the files it needs, for a host
  // that should not install the whole workspace. The workspace root is the tracing root, so the shared core package is included.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  outputFileTracingRoot: path.join(import.meta.dirname, ".."),
  // The shared core package ships TypeScript source.
  transpilePackages: ["@signatory/core"],
  // The app was first published as "the console"; links to it keep working.
  redirects: async () => [{ source: "/console", destination: "/app", permanent: false }],
  turbopack: {
    rules: {
      // `import source from "./file.ts?raw"` gives the file's text: the developers page prints the examples from it.
      "*.ts": { condition: { query: "?raw" }, type: "text" },
    },
  },
};

export default config;
