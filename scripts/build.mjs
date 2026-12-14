// Bundles the engine (src/index.ts) and its dependencies into one ESM file
// inside the plugin, so players only need Node.js to run it.
import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts"],
  outfile: "plugins/dnd-tool/server/index.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  legalComments: "eof",
  // CommonJS dependencies bundled into ESM still call require() for Node built-ins.
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  logLevel: "info",
});
