// Empacota o CLI e o servidor MCP em dist/ (ESM). As dependências ficam de fora (packages: external):
// o @react-pdf/renderer só carrega bem como módulo ESM de verdade, não pelo tsx.
import { build } from "esbuild";

await build({
  entryPoints: { cli: "src/cli.ts", mcp: "src/mcp/server.ts", api: "src/index.ts" },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  packages: "external",
  jsx: "automatic",
  logLevel: "warning",
  banner: { js: "" }
});
console.log("dist/ pronto");
