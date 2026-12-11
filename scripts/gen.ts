// Writes schemas/*.schema.json and the static schema site in public/ (served by Vercel as-is).
// The Codex v0.4 core, the view profile view/v1 the page spec profiles page-spec/v1 + page-patch/v1, the page spec profiles page-spec/v2 + page-patch/v2, the session profiles buildy:v1 + buildy:v2 and the collection profile buildy-collection:v1, the block contract block-contract/v1 and the managed API records managed/v1 are published, at stable unversioned URLs: https://schema.buildy.tw/<name>.schema.json.
// Versioned URLs start at v0.5.
import fs from "node:fs";
import path from "node:path";
import { ALL_V04 } from "./schemas-v04.ts";
import { view } from "./schemas-view-v1.ts";
import { pagePatch, pageSpec } from "./schemas-page-spec-v1.ts";
import { pagePatchV2, pageSpecV2 } from "./schemas-page-spec-v2.ts";
import { sessionSchema } from "./schemas-session-v1.ts";
import { sessionSchemaV2 } from "./schemas-session-v2.ts";
import { collectionSchema } from "./schemas-collection-v1.ts";
import { blockContractSchema } from "./schemas-block-contract-v1.ts";
import { ALL_MANAGED_V1 } from "./schemas-managed-v1.ts";
import { mcpTools, mcpToolsSchema, openapi } from "./api-v1.ts";
import { SCHEMA_BASE_URL } from "../src/codex.ts";
import { CODEX_V04_VERSION } from "../src/v04.ts";

const root = path.resolve(import.meta.dir, "..");
const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
const write = (p: string, s: string) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };

export function render(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, schema] of Object.entries(ALL_V04)) {
    const body = json(schema);
    out[`schemas/${name}.schema.json`] = body;
    out[`public/${name}.schema.json`] = body;
  }
  // View profile view/v1 (src/view-v1.ts): a projection of the records above for templates and site generators.
  out["schemas/view.schema.json"] = json(view);
  out["public/view.schema.json"] = json(view);
  // Page spec profile page-spec/v1 and its edit operations page-patch/v1 (src/page-spec-v1.ts): BuildY page documents.
  // Session profile buildy:v1 (src/session-v1.ts): a portable BuildY session file.
  // Session profile buildy:v2 (src/session-v2.ts): the session file of the simple line (no Stock, chat in ext.chat only).
  // Collection profile buildy-collection:v1 (src/collection-v1.ts): Stock screens and blocks handed to BuildY.
  // Block contract profile block-contract/v1 (src/block-contract-v1.ts): one block of the simple line for a builder.
  for (const [name, schema] of [["page-spec", pageSpec], ["page-patch", pagePatch], ["page-spec-v2", pageSpecV2], ["page-patch-v2", pagePatchV2], ["session", sessionSchema], ["session-v2", sessionSchemaV2], ["collection", collectionSchema], ["block-contract", blockContractSchema]] as const) {
    out[`schemas/${name}.schema.json`] = json(schema);
    out[`public/${name}.schema.json`] = json(schema);
  }
  // Managed API records managed/v1 (src/managed-v1.ts): media, content types, users, roles, API tokens and commerce.
  for (const [name, schema] of Object.entries(ALL_MANAGED_V1)) {
    out[`schemas/${name}.schema.json`] = json(schema);
    out[`public/${name}.schema.json`] = json(schema);
  }
  // API documents (scripts/api-v1.ts): OpenAPI 3.1 of /api/v1 and the MCP tools manifest (buildytech/mcp contract 0.3.0 + proposed).
  out["schemas/mcp-tools.schema.json"] = json(mcpToolsSchema);
  out["public/mcp-tools.schema.json"] = json(mcpToolsSchema);
  for (const [name, doc] of [["openapi", openapi], ["mcp-tools", mcpTools]] as const) {
    out[`api/${name}.json`] = json(doc);
    out[`public/${name}.json`] = json(doc);
  }
  const docs = [["openapi.json", "OpenAPI 3.1 of the managed site API /api/v1 (Laravel Rust and Laravel Go starters)"], ["mcp-tools.json", "MCP tools of a managed site (buildytech/mcp contract 0.3.0) and the proposed additions"]]
    .map(([f, d]) => `      <tr><td>${d}</td><td><a href="/${f}">${SCHEMA_BASE_URL}/${f}</a></td></tr>`).join("\n");
  const rows = [...Object.keys(ALL_V04), "view", "page-spec", "page-patch", "page-spec-v2", "page-patch-v2", "session", "session-v2", "collection", "block-contract", ...Object.keys(ALL_MANAGED_V1), "mcp-tools"].map((n) => `      <tr><td>${n}</td><td><a href="/${n}.schema.json">${SCHEMA_BASE_URL}/${n}.schema.json</a></td></tr>`).join("\n");
  out["public/index.html"] = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>@ui8kit/contract schemas</title>
  <style>body{font:16px/1.5 system-ui,sans-serif;max-width:52rem;margin:3rem auto;padding:0 1rem}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:.4rem;text-align:left}code{background:#f4f4f4;padding:0 .2rem}</style>
</head>
<body>
  <h1>@ui8kit/contract</h1>
  <p>JSON Schemas (draft 2020-12) of the <a href="https://github.com/fastygo/codex">Codex</a> v${CODEX_V04_VERSION} core (draft). Source: <a href="https://github.com/ui8kit/contract">github.com/ui8kit/contract</a>.</p>
  <table>
    <thead><tr><th>Schema</th><th>URL</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
  <h2>API documents</h2>
  <table>
    <thead><tr><th>Document</th><th>URL</th></tr></thead>
    <tbody>
${docs}
    </tbody>
  </table>
  <p>URLs are stable and unversioned while there are no consumers; versioned URLs start at v0.5.</p>
</body>
</html>
`;
  return out;
}

if (import.meta.main) {
  for (const [rel, body] of Object.entries(render())) write(path.join(root, rel), body);
  console.log("gen: schemas/ and public/ written");
}
