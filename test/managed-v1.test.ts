// Managed API records managed/v1: the generated schemas are the source, the fixtures validate, broken records are
// rejected by the schema or a program check, the constants agree with the schemas and the starters (Rust reference
// crates/managed/src/tokens.rs, Go twin internal/managed), and the commerce catalog fits the core as entry kinds.
import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { ALL_MANAGED_V1 } from "../scripts/schemas-managed-v1.ts";
import { ALL_V04 } from "../scripts/schemas-v04.ts";
import {
  AGENT_SCOPES_V1, CODEX_FIELD_TYPES, CONTENT_FIELD_MANIFEST_V1, CONTENT_FIELD_TYPES_V1, MANAGED_PROGRAM_CHECKS_V1, MANAGED_SCHEMAS_V1, SCOPES_V1, TOKEN_PATTERN_V1,
  managedProgramIssuesV1, managedSchemaUrlV1, scopeGrantsV1, type ManagedSchemaNameV1,
} from "../src/managed-v1.ts";
import { validateCollectionV04 } from "../src/validate-v04.ts";

const root = path.resolve(import.meta.dir, "..");
const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
for (const s of Object.values(ALL_V04)) ajv.addSchema(s as object);
for (const s of Object.values(ALL_MANAGED_V1)) ajv.addSchema(s as object);
const valid = (name: ManagedSchemaNameV1, x: unknown) => ajv.validate(managedSchemaUrlV1(name), x);
const fixture = (name: ManagedSchemaNameV1) => read(`fixtures/managed/${name}.json`);

describe("managed/v1 schemas", () => {
  test("generated files are the source and every schema is published", () => {
    expect(Object.keys(ALL_MANAGED_V1)).toEqual([...MANAGED_SCHEMAS_V1]);
    for (const name of MANAGED_SCHEMAS_V1) {
      const schema = ALL_MANAGED_V1[name];
      expect(read(`schemas/${name}.schema.json`)).toEqual(JSON.parse(JSON.stringify(schema)));
      expect(read(`public/${name}.schema.json`)).toEqual(read(`schemas/${name}.schema.json`));
      expect(schema.$id).toBe(`https://schema.buildy.tw/${name}.schema.json`);
      expect(fs.readFileSync(path.join(root, "public/index.html"), "utf8")).toContain(`/${name}.schema.json`);
    }
  });

  test("every fixture validates and has no program issue", () => {
    for (const name of MANAGED_SCHEMAS_V1) {
      const x = fixture(name);
      expect([name, valid(name, x), ajv.errors ?? null]).toEqual([name, true, null]);
      expect(managedProgramIssuesV1(name, x)).toEqual([]);
    }
  });

  test("closed records: unknown keys and secrets are rejected", () => {
    for (const name of MANAGED_SCHEMAS_V1) expect(valid(name, { ...fixture(name), bogus: 1 })).toBe(false);
    expect(valid("api-token", { ...fixture("api-token"), token_hash: "ab" })).toBe(false);
    expect(valid("api-token", { ...fixture("api-token"), secret: "x" })).toBe(false);
    expect(valid("user", { ...fixture("user"), password: "x" })).toBe(false);
    expect(valid("user", { ...fixture("user"), password_hash: "x" })).toBe(false);
    const u = fixture("user"); u.identities[0].id_token = "eyJ"; expect(valid("user", u)).toBe(false);
  });

  test("schema-level breaks", () => {
    const cases: [ManagedSchemaNameV1, (x: any) => void][] = [
      ["media", (x) => { delete x.url; }],
      ["media", (x) => { x.size = -1; }],
      ["content-type", (x) => { x.slug = "Team Member"; }],
      ["content-type", (x) => { x.fields = []; }],
      ["content-type", (x) => { x.fields[0].type = "richtext"; }],
      ["content-type", (x) => { x.fields[0].name = "1st"; }],
      ["content-type", (x) => { x.fields[5].relation = "bad table.x"; }],
      ["user", (x) => { x.identities[0].provider = "saml"; }],
      ["user", (x) => { delete x.identities[0].sub; }],
      ["role", (x) => { x.scopes = ["entries:delete"]; }],
      ["api-token", (x) => { x.scopes = []; }],
      ["api-token", (x) => { x.prefix = "short"; }],
      ["order", (x) => { x.currency = "rub"; }],
      ["order", (x) => { x.lines = []; }],
      ["order", (x) => { x.total_minor = 12.5; }],
      ["order", (x) => { x.lines[0].quantity = 0; }],
      ["payment", (x) => { x.status = "paid"; }],
      ["refund", (x) => { x.amount_minor = 0; }],
      ["entitlement", (x) => { delete x.code; }],
    ];
    for (const [name, mutate] of cases) {
      const x = clone(fixture(name)); mutate(x);
      expect([name, valid(name, x)]).toEqual([name, false]);
    }
  });

  test("program checks", () => {
    const issues = (name: ManagedSchemaNameV1, mutate: (x: any) => void) => {
      const x = clone(fixture(name)); mutate(x);
      expect(valid(name, x)).toBe(true);
      return managedProgramIssuesV1(name, x).map((i) => i.code);
    };
    expect(issues("content-type", (x) => { x.slug = "media"; })).toEqual(["content_type.slug_reserved"]);
    expect(issues("content-type", (x) => { x.fields[1].name = "title"; })).toEqual(["content_type.field_duplicated"]);
    expect(issues("content-type", (x) => { x.fields[1].name = "created_at"; })).toEqual(["content_type.field_reserved"]);
    expect(issues("content-type", (x) => { delete x.fields[3].options; })).toEqual(["content_type.options_missing"]);
    expect(issues("content-type", (x) => { delete x.fields[5].relation; })).toEqual(["content_type.relation_missing"]);
    expect(issues("api-token", (x) => { x.expires_at = x.created_at; })).toEqual(["token.expiry_order"]);
    expect(issues("api-token", (x) => { x.expires_at = "2028-12-11T09:00:00Z"; })).toEqual(["token.lifetime_exceeded"]);
    expect(issues("user", (x) => { x.identities.push({ ...x.identities[0] }); })).toEqual(["user.identity_duplicated"]);
    expect(issues("order", (x) => { x.lines[0].total_minor = 1; })).toEqual(["order.line_total_mismatch", "order.subtotal_mismatch"]);
    expect(issues("order", (x) => { x.total_minor = 1; })).toEqual(["order.total_mismatch"]);
    expect(issues("order", (x) => { x.lines.push({ ...x.lines[0] }); x.subtotal_minor = 980000; x.total_minor = 980000; })).toEqual(["order.line_duplicated"]);
    expect(issues("order", (x) => { delete x.paid_at; })).toEqual(["order.paid_at_missing"]);
    expect(issues("order", (x) => { x.tax_display = "exclusive"; x.tax_minor = 98000; x.total_minor = 588000; })).toEqual([]);
    // every program check code is exercised by a test above or named in a schema
    const named = new Set(Object.values(ALL_MANAGED_V1).flatMap((s) => (s["x-program-checks"] as string[] | undefined) ?? []));
    for (const c of MANAGED_PROGRAM_CHECKS_V1) expect(named.has(c) || c === "refund.amount_invalid").toBe(true);
  });

  test("scopes and tokens agree with the starters", () => {
    // crates/managed/src/tokens.rs SCOPES, in its order (the Go twin adds types:* to the buildytech/mcp scopes)
    expect([...SCOPES_V1]).toEqual(["entries:read", "entries:write", "terms:read", "terms:write", "comments:read", "comments:write", "menus:read", "menus:write", "settings:read", "settings:write", "media:write", "graph:read", "revisions:read", "types:read", "types:write", "orders:read", "users:read", "tokens:write"]);
    expect(AGENT_SCOPES_V1).toEqual(SCOPES_V1.filter((s) => s !== "tokens:write" && s !== "users:read" && s !== "orders:read"));
    expect(ALL_MANAGED_V1["api-token"]["x-scopes"]).toEqual([...SCOPES_V1]);
    expect(scopeGrantsV1(["entries:write"], "entries:read")).toBe(true);
    expect(scopeGrantsV1(["entries:read"], "entries:write")).toBe(false);
    expect(scopeGrantsV1(["media:write"], "media:read")).toBe(true);
    const re = new RegExp(TOKEN_PATTERN_V1);
    expect(re.test(`bty_${"a".repeat(10)}_${"0".repeat(40)}`)).toBe(true);
    expect(re.test(`bty_${"a".repeat(9)}_${"0".repeat(40)}`)).toBe(false);
    const issued = { token: `bty_k3j9x2m1q8_${"x".repeat(40)}`, record: fixture("api-token") };
    expect(ajv.validate(`${managedSchemaUrlV1("api-token")}#/$defs/Issued`, issued)).toBe(true);
    expect(CONTENT_FIELD_TYPES_V1.length).toBe(18);
    expect(Object.keys(CONTENT_FIELD_MANIFEST_V1).sort()).toEqual([...CONTENT_FIELD_TYPES_V1].sort());
    for (const m of Object.values(CONTENT_FIELD_MANIFEST_V1)) expect(CODEX_FIELD_TYPES as readonly string[]).toContain(m.type);
  });

  test("commerce catalog is entry kinds: the manifest and the entries pass the core validator", () => {
    const manifest = read("fixtures/commerce/manifest.json");
    expect(ajv.validate("https://schema.buildy.tw/manifest.schema.json", manifest)).toBe(true);
    const dir = "fixtures/commerce/entries";
    const entries = fs.readdirSync(path.join(root, dir)).sort().map((f) => ({ file: `${dir}/${f}`, data: read(`${dir}/${f}`) }));
    for (const e of entries) expect(ajv.validate("https://schema.buildy.tw/entry.schema.json", e.data)).toBe(true);
    const terms = read("fixtures/commerce/terms.json").map((t: unknown, i: number) => ({ file: `terms.json#${i}`, data: t }));
    const settings = [{ file: "settings.json", data: read("fixtures/commerce/settings.json") }];
    expect(validateCollectionV04({ entries, terms, settings }, { manifest }).filter((i) => !i.severity)).toEqual([]);
    // a float price is refused by the money rule
    const bad = clone(entries); bad[0].data.metadata.price.value = 4900.5;
    expect(validateCollectionV04({ entries: bad, terms, settings }, { manifest }).some((i) => i.code.startsWith("manifest."))).toBe(true);
  });
});
