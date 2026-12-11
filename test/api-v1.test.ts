// API documents of managed/v1: openapi.json (the /api/v1 routes of the starters, record bodies by schema URL) and
// mcp-tools.json (buildytech/mcp contract 0.3.0 tools, vendored, plus the proposed additions). Generated files are the source,
// every $ref resolves, every route of the reference implementation is described, and every scope is a known scope.
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { MCP_VENDORED, mcpTools, mcpToolsSchema, openapi } from "../scripts/api-v1.ts";
import { ALL_MANAGED_V1 } from "../scripts/schemas-managed-v1.ts";
import { ALL_V04 } from "../scripts/schemas-v04.ts";
import { SCOPES_V1 } from "../src/managed-v1.ts";

const root = path.resolve(import.meta.dir, "..");
const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
for (const s of [...Object.values(ALL_V04), ...Object.values(ALL_MANAGED_V1), mcpToolsSchema]) ajv.addSchema(s as object);

// The routes crates/managed/src/http.rs (fastyrusty/starter, the reference) serves and describes in its openapi.json.
/** Order routes of commerce sites (fastygo/market internal/managed), scope orders:read. */
const COMMERCE_ROUTES = ["get /orders", "get /orders/{id}"];
const RUST_ROUTES = [
  "get /manifest", "get /mcp-tools.json", "get /entries", "post /entries", "get /entries/{id}", "put /entries/{id}", "patch /entries/{id}", "delete /entries/{id}",
  "get /terms", "post /terms", "get /terms/{id}", "put /terms/{id}", "delete /terms/{id}", "get /taxonomies",
  "get /comments", "post /comments", "get /comments/{id}", "put /comments/{id}", "delete /comments/{id}",
  "get /menus", "get /menus/{id}", "put /menus/{id}", "get /settings", "put /settings", "get /settings/{key}", "put /settings/{key}",
  "get /content-types", "post /content-types", "get /content-types/{id}", "put /content-types/{id}", "delete /content-types/{id}",
  "get /media", "post /media", "delete /media/{id}", "get /graph", "get /dictionary",
  "get /revisions", "get /revisions/{id}", "post /revisions/{id}/restore", "get /tokens", "post /tokens", "delete /tokens/{id}",
  "get /users", "get /users/{id}", "get /roles",
];

function refs(x: unknown, out: string[] = []): string[] {
  if (Array.isArray(x)) x.forEach((v) => refs(v, out));
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) (k === "$ref" && typeof v === "string" ? out.push(v) : refs(v, out));
  return out;
}

describe("openapi.json", () => {
  test("generated files are the source", () => {
    const want = JSON.parse(JSON.stringify(openapi));
    expect(read("api/openapi.json")).toEqual(want);
    expect(read("public/openapi.json")).toEqual(want);
    expect(openapi.openapi).toBe("3.1.0");
  });

  test("describes every route of the reference implementation, and nothing else", () => {
    const ops = Object.entries(openapi.paths).flatMap(([p, item]) => Object.keys(item).map((m) => `${m} ${p}`));
    expect(ops.filter((o) => o !== "get /openapi.json").sort()).toEqual([...RUST_ROUTES, ...COMMERCE_ROUTES].sort());
    for (const [p, item] of Object.entries(openapi.paths)) for (const [m, op] of Object.entries(item as Record<string, any>)) {
      expect([`${m} ${p}`, Object.keys(op.responses).length > 0, typeof op.operationId]).toEqual([`${m} ${p}`, true, "string"]);
      for (const s of op.security) for (const scopes of Object.values(s) as string[][]) for (const sc of scopes) expect(SCOPES_V1 as readonly string[]).toContain(sc);
      for (const prm of op.parameters ?? []) if (prm.in === "path") expect(p).toContain(`{${prm.name}}`);
    }
  });

  test("operationIds are unique", () => {
    const ids = Object.values(openapi.paths).flatMap((item) => Object.values(item as Record<string, any>).map((op) => op.operationId));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("every $ref resolves: Codex schemas by URL, components locally", () => {
    for (const r of refs(openapi)) {
      if (r.startsWith("#/")) {
        const [, , kind, name] = r.split("/");
        expect([r, Boolean((openapi.components as any)[kind]?.[name])]).toEqual([r, true]);
      } else {
        expect([r, Boolean(ajv.getSchema(r))]).toEqual([r, true]);
      }
    }
  });

  test("response schemas accept the fixtures", () => {
    const schemaOf = (p: string, m: string, status: number) => {
      const s = (openapi.paths as any)[p][m].responses[status].content["application/json"].schema;
      return JSON.parse(JSON.stringify(s).replaceAll("#/components/", "https://schema.buildy.tw/openapi.json#/components/"));
    };
    ajv.addSchema({ $id: "https://schema.buildy.tw/openapi.json", components: openapi.components });
    const ok = (p: string, m: string, status: number, x: unknown) => expect([p, m, ajv.validate(schemaOf(p, m, status), x), ajv.errors ?? null]).toEqual([p, m, true, null]);
    ok("/media", "get", 200, { data: [read("fixtures/managed/media.json")], page: 1, per_page: 20, total: 1 });
    ok("/media", "post", 201, { id: "m1", url: "/media/m1.png", mime: "image/png", size: 10, markdown: "![](/media/m1.png)" });
    ok("/content-types", "get", 200, { data: [read("fixtures/managed/content-type.json")] });
    ok("/tokens", "post", 201, { token: `bty_k3j9x2m1q8_${"a".repeat(40)}`, record: read("fixtures/managed/api-token.json") });
    ok("/settings/{key}", "get", 200, { key: "tagline", value: "Fast sites", version: 2, updated_at: "2026-12-11T09:00:00Z" });
    ok("/graph", "get", 200, { nodes: [{ id: "route:/", type: "route", label: "/" }], edges: [], stats: { entries: 0 } });
    ok("/entries", "get", 200, { data: [read("fixtures/commerce/entries/offer-aurora-standard.json")], page: 1, per_page: 20, total: 1 });
  });
});

describe("mcp-tools.json", () => {
  test("generated files are the source; the upstream part is buildytech/mcp contract 0.3.0 verbatim", () => {
    expect(read("public/mcp-tools.json")).toEqual(JSON.parse(JSON.stringify(mcpTools)));
    expect(read("api/mcp-tools.json")).toEqual(read("public/mcp-tools.json"));
    expect(read("schemas/mcp-tools.schema.json")).toEqual(JSON.parse(JSON.stringify(mcpToolsSchema)));
    expect(read("public/mcp-tools.schema.json")).toEqual(read("schemas/mcp-tools.schema.json"));
    const upstream = read(MCP_VENDORED);
    for (const k of ["version", "server", "scopes", "presets", "tools"]) expect((mcpTools as any)[k]).toEqual(upstream[k]);
    expect(upstream.version).toBe("0.3.0");
    expect(upstream.tools.length).toBe(37);
    expect(MCP_VENDORED).toBe("api/vendor/buildytech-mcp-tools-" + mcpTools.source.tag + ".json");
  });

  test("validates against its schema and the upstream contract schema", () => {
    expect([ajv.validate(mcpToolsSchema, mcpTools), ajv.errors ?? null]).toEqual([true, null]);
    const upstream = read(MCP_VENDORED);
    const contract = read("api/vendor/contract.schema.json");
    expect([ajv.validate(contract, upstream), ajv.errors ?? null]).toEqual([true, null]);
  });

  test("scopes: the contract's and the proposed ones are SCOPES_V1; tools map to REST routes both starters serve", () => {
    const upstream = read(MCP_VENDORED);
    const names = new Set(upstream.tools.map((t: any) => t.name));
    const scopes = new Set([...upstream.scopes.map((s: any) => s.name), ...mcpTools.proposed.scopes.map((s) => s.name)]);
    expect([...scopes].sort()).toEqual([...SCOPES_V1].sort());
    expect(mcpTools.proposed.scopes.map((s) => s.name)).toEqual(["orders:read", "users:read"]);
    expect(mcpTools.proposed.tools).toEqual([]);
    for (const t of upstream.tools) if (t.scope) expect(scopes.has(t.scope)).toBe(true);
    // The tools that came in 0.3.0 from the proposed part of this file, with their REST routes.
    const routes: Record<string, string> = {
      list_content_types: "GET /content-types", get_content_type: "GET /content-types/{id}", create_content_type: "POST /content-types",
      update_content_type: "PUT /content-types/{id}", delete_content_type: "DELETE /content-types/{id}", restore_revision: "POST /revisions/{id}/restore",
      delete_media: "DELETE /media/{id}", get_setting: "GET /settings/{key}", set_setting: "PUT /settings/{key}",
    };
    for (const [name, r] of Object.entries(routes)) {
      const [method, route] = r.split(" ");
      expect([name, names.has(name), Boolean((openapi.paths as any)[route]?.[method.toLowerCase()])]).toEqual([name, true, true]);
    }
  });
});
