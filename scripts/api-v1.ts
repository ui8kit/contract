// Source of the API documents published next to the schemas (profile managed/v1):
//   - openapi.json: OpenAPI 3.1 of the managed API /api/v1/* as fastyrusty/starter crates/managed (the reference) and
//     fastygo/laravel-starter internal/managed (its twin) serve it, plus the order routes fastygo/market
//     internal/managed serves (commerce sites, scope orders:read); record bodies $ref the Codex schemas by URL;
//   - mcp-tools.schema.json + mcp-tools.json: the buildytech/mcp tools manifest (vendored at v0.1.0, api/vendor/) and the
//     proposed tools for the routes the starters already serve and the contract has no tool for yet.
// `bun run gen` writes api/openapi.json, api/mcp-tools.json, schemas/mcp-tools.schema.json and their public/ copies.
import fs from "node:fs";
import path from "node:path";
import { SCHEMA_BASE_URL } from "../src/codex.ts";
import { CODEX_V04_VERSION } from "../src/v04.ts";
import {
  CONTENT_FIELD_TYPES_V1, MANAGED_PROFILE_V1, MANAGED_VERSION_V1, MEDIA_MAX_BYTES_V1, MEDIA_UPLOAD_MIMES_V1, SCOPES_V1, TOKEN_DAYS_V1,
} from "../src/managed-v1.ts";

const url = (name: string) => `${SCHEMA_BASE_URL}/${name}.schema.json`;
const $ref = (name: string) => ({ $ref: url(name) });
const c = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: unknown, description = "OK") => ({ description, content: { "application/json": { schema } } });
const param = (name: string, description: string, schema: Record<string, unknown> = { type: "string" }) => ({ name, in: "query", required: false, description, schema });
const pathId = (name = "id", description = "Record id") => ({ name, in: "path", required: true, description, schema: { type: "string" } });
const paging = [param("page", "Page, from 1", { type: "integer", minimum: 1, default: 1 }), param("per_page", "Page size", { type: "integer", minimum: 1, maximum: 100, default: 20 })];
const body = (schema: unknown, required = true) => ({ required, content: { "application/json": { schema } } });
const sec = (scope?: string) => (scope ? [{ bearer: [scope] }] : [{}, { bearer: [] }]);
const R = {
  401: { $ref: "#/components/responses/Unauthorized" },
  403: { $ref: "#/components/responses/Forbidden" },
  404: { $ref: "#/components/responses/NotFound" },
  409: { $ref: "#/components/responses/Conflict" },
  422: { $ref: "#/components/responses/Invalid" },
};
const read = (summary: string, ok: unknown, parameters: unknown[] = [], scope?: string, extra: Record<string, unknown> = {}) => ({
  summary, security: sec(scope), parameters, responses: { 200: json(ok), 401: R[401], ...(scope ? { 403: R[403] } : {}), ...extra },
});
const write = (summary: string, scope: string, status: number, ok: unknown, requestBody?: unknown, parameters: unknown[] = [], description?: string) => ({
  summary, ...(description ? { description } : {}), security: sec(scope), parameters, ...(requestBody ? { requestBody } : {}),
  responses: { [status]: status === 204 ? { description: "Done" } : json(ok, status === 201 ? "Created" : "Saved"), 401: R[401], 403: R[403], 404: R[404], 409: R[409], 422: R[422] },
});
const list = (item: unknown) => ({ type: "object", additionalProperties: false, required: ["data", "page", "per_page", "total"], properties: { data: { type: "array", items: item }, page: { type: "integer" }, per_page: { type: "integer" }, total: { type: "integer" } } });
const wrap = (item: unknown) => ({ type: "object", required: ["data"], properties: { data: { type: "array", items: item } } });
const lww = " Last write wins; with strict versions (BUILDY_STRICT_VERSIONS=1) a stale `version` (body or If-Match) is a 409. Every save bumps `version` (also the ETag) and appends a revision.";

const entryWrite = {
  type: "object", additionalProperties: false,
  description: "Entry fields to set (entry.schema.json); only the fields sent change. A runtime content type's record takes title, slug, status and metadata {\"field:<name>\": {value}} (or the bare value) only.",
  properties: {
    kind: { type: "string" }, title: { type: "string" }, slug: { type: "string", pattern: "^[a-z0-9-]+$" }, status: { type: "string" }, visibility: { type: "string" },
    content: { type: "string" }, excerpt: { type: "string" }, author_id: { type: "string" }, parent_id: { type: "string" }, featured_media_id: { type: "string" },
    template: { type: "string" }, terms: { type: "array", items: { type: "object" } }, order: { type: "integer" }, pinned: { type: "boolean" }, format: { type: "string" },
    published_at: { type: "string", format: "date-time" }, metadata: { type: "object" }, locale: { type: "string" }, version: { type: "integer" },
  },
};
const contentTypeWrite = {
  type: "object", additionalProperties: false,
  description: "Content type fields to set; on PUT only the keys sent change and `fields` replaces the list. `options` may also be \"a:A, b:B\" or a list of strings.",
  properties: {
    name: { type: "string" }, slug: { type: "string" }, description: { type: "string" }, icon: { type: "string" },
    fields: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "type"], properties: {
      name: { type: "string" }, label: { type: "string" }, type: { enum: [...CONTENT_FIELD_TYPES_V1] }, required: { type: "boolean" },
      options: { oneOf: [{ type: "string" }, { type: "array", items: { oneOf: [{ type: "string" }, { type: "object", required: ["value"], properties: { value: { type: "string" }, label: { type: "string" } } }] } }] },
      relation: { type: "string" }, help: { type: "string" },
    } } },
  },
};

export const openapi = {
  openapi: "3.1.0",
  jsonSchemaDialect: "https://json-schema.org/draft/2020-12/schema",
  info: {
    title: "BuildY managed site API",
    version: MANAGED_VERSION_V1,
    summary: "The content API of a managed site (Laravel Rust and Laravel Go starters): Codex v0.4 records over REST.",
    description: [
      `Codex v${CODEX_V04_VERSION} records (https://schema.buildy.tw/). Mounted only on a managed project (BUILDY_MANAGED=1 and PostgreSQL); a headless build serves everything the panel edits here.`,
      "Without a token: published content only. With `Authorization: Bearer bty_<prefix>_<secret>`: what the token's scopes allow; a :write scope implies the matching :read.",
      "Lists answer {data, page, per_page, total}. Errors answer {error, message}; a write refused for one field {error: \"invalid\", field, message} (422). A malformed, unknown, revoked or expired token is a 401 with WWW-Authenticate: Bearer realm=\"buildy\".",
      "Writes answer the stored record with its new version (ETag W/\"<n>\") and X-Buildy-Conflict-Policy; X-Buildy-Source: studio|agent (else api) is recorded on the revision.",
      "The site serves this document at GET /api/v1/openapi.json and its MCP tools at GET /api/v1/mcp-tools.json.",
    ].join("\n\n"),
    license: { name: "MIT", identifier: "MIT" },
  },
  "x-codex-version": CODEX_V04_VERSION,
  "x-profile": MANAGED_PROFILE_V1,
  "x-implementations": [
    { name: "fastyrusty/starter", path: "crates/managed", role: "reference" },
    { name: "fastygo/laravel-starter", path: "internal/managed", role: "twin" },
    { name: "fastygo/market", path: "internal/managed", role: "commerce" },
  ],
  servers: [{ url: "{origin}/api/v1", variables: { origin: { default: "https://example.com", description: "The site origin" } } }],
  security: [{}, { bearer: [] }],
  tags: [
    { name: "discovery", description: "What the site serves: record types, this description, UI strings" },
    { name: "entries", description: "Entries of every kind (entry.schema.json), also the records of runtime content types" },
    { name: "content-types", description: "Runtime content types (content-type.schema.json)" },
    { name: "terms", description: "Taxonomies and their terms (term.schema.json, taxonomy.schema.json)" },
    { name: "comments", description: "Comments (comment.schema.json)" },
    { name: "menus", description: "Menus (menu.schema.json)" },
    { name: "settings", description: "Site settings (settings.schema.json) and single settings rows" },
    { name: "media", description: "Uploaded files (media.schema.json)" },
    { name: "revisions", description: "Entry snapshots, one per save (revision.schema.json), and restore" },
    { name: "graph", description: "The site graph for Studio and agents (not a Codex record)" },
    { name: "tokens", description: "API tokens (api-token.schema.json)" },
    { name: "users", description: "The site's users (user.schema.json) and roles (role.schema.json), read only; emails and identities are personal data, so every route needs users:read. Never a password, a password hash or a token secret" },
    { name: "orders", description: "Orders of a commerce site (order.schema.json): read only, never edited as content; customer_email is personal data, so every order route needs orders:read" },
  ],
  paths: {
    "/manifest": { get: { ...read("Record types of the running site (a runtime content type's record id is its slug)", $ref("manifest")), tags: ["discovery"] } },
    "/openapi.json": { get: { ...read("This document as the site serves it (servers /api/v1; the order routes only on a commerce site)", { type: "object" }), tags: ["discovery"] } },
    "/mcp-tools.json": { get: { ...read("The MCP tools the site's POST /mcp serves (this contract's mcp-tools.json, only the tools the site implements)", $ref("mcp-tools")), tags: ["discovery"] } },
    "/dictionary": { get: { ...read("UI strings", $ref("dictionary"), [param("locale", "BCP 47 locale")]), tags: ["discovery"] } },
    "/entries": {
      get: { ...read("Entries: published ones; every status with entries:read", list($ref("entry")), [param("kind", "Entry kind (post, page, a content type slug, ...)"), param("status", "Entry status"), param("q", "Search in title and content"), param("locale", "BCP 47 locale"), param("visibility", "public or private"), ...paging]), tags: ["entries"] },
      post: { ...write("Create an entry: a draft unless status is sent", "entries:write", 201, $ref("entry"), body({ ...entryWrite, required: ["kind"] })), tags: ["entries"] },
    },
    "/entries/{id}": {
      get: { ...read("One entry (drafts with entries:read)", $ref("entry"), [pathId()], undefined, { 404: R[404] }), tags: ["entries"] },
      put: { ...write("Change an entry: only the fields sent change", "entries:write", 200, $ref("entry"), body(entryWrite), [pathId()], lww.trim()), tags: ["entries"] },
      patch: { ...write("Same as PUT", "entries:write", 200, $ref("entry"), body(entryWrite), [pathId()]), tags: ["entries"] },
      delete: { ...write("Delete an entry; its last snapshot stays in the revisions", "entries:write", 204, null, undefined, [pathId()]), tags: ["entries"] },
    },
    "/content-types": {
      get: { ...read("Runtime content types with their fields and record counts", wrap($ref("content-type")), [], "types:read"), tags: ["content-types"] },
      post: { ...write("Create a content type", "types:write", 201, $ref("content-type"), body({ ...contentTypeWrite, required: ["name", "slug", "fields"] })), tags: ["content-types"] },
    },
    "/content-types/{id}": {
      get: { ...read("One content type, by id or slug", $ref("content-type"), [pathId("id", "Content type id or slug")], "types:read", { 404: R[404] }), tags: ["content-types"] },
      put: { ...write("Change a content type: only the keys sent; records keep their documents", "types:write", 200, $ref("content-type"), body(contentTypeWrite), [pathId("id", "Content type id or slug")]), tags: ["content-types"] },
      delete: { ...write("Delete a content type and its records (each record's last snapshot is kept as a deleted revision)", "types:write", 204, null, undefined, [pathId("id", "Content type id or slug")]), tags: ["content-types"] },
    },
    "/terms": {
      get: { ...read("Terms", list($ref("term")), [param("taxonomy", "Taxonomy id (category, tag)"), param("locale", "BCP 47 locale"), ...paging]), tags: ["terms"] },
      post: { ...write("Create a term", "terms:write", 201, $ref("term"), body({ type: "object", required: ["taxonomy_id", "name"], properties: { taxonomy_id: { type: "string" }, name: { type: "string" }, slug: { type: "string" }, description: { type: "string" }, parent_id: { type: "string" }, version: { type: "integer" } } })), tags: ["terms"] },
    },
    "/terms/{id}": {
      get: { ...read("One term", $ref("term"), [pathId()], undefined, { 404: R[404] }), tags: ["terms"] },
      put: { ...write("Change a term", "terms:write", 200, $ref("term"), body({ type: "object", properties: { name: { type: "string" }, slug: { type: "string" }, description: { type: "string" }, parent_id: { type: "string" }, version: { type: "integer" } } }), [pathId()], lww.trim()), tags: ["terms"] },
      delete: { ...write("Delete a term", "terms:write", 204, null, undefined, [pathId()]), tags: ["terms"] },
    },
    "/taxonomies": { get: { ...read("Taxonomies with their terms", wrap($ref("taxonomy"))), tags: ["terms"] } },
    "/comments": {
      get: { ...read("Comments: approved ones of published posts; every status with comments:read", list($ref("comment")), [param("entry_id", "Entry id"), param("status", "approved, hold, spam"), param("locale", "BCP 47 locale"), ...paging]), tags: ["comments"] },
      post: { ...write("Add a comment as the site owner (approved at once)", "comments:write", 201, $ref("comment"), body({ type: "object", additionalProperties: false, required: ["entry_id", "content"], properties: { entry_id: { type: "string" }, content: { type: "string" }, author_name: { type: "string" } } })), tags: ["comments"] },
    },
    "/comments/{id}": {
      get: { ...read("One comment", $ref("comment"), [pathId()], undefined, { 404: R[404] }), tags: ["comments"] },
      put: { ...write("Moderate or edit a comment", "comments:write", 200, $ref("comment"), body({ type: "object", properties: { status: { enum: ["approved", "hold", "spam"] }, content: { type: "string" }, version: { type: "integer" } } }), [pathId()]), tags: ["comments"] },
      delete: { ...write("Delete a comment", "comments:write", 204, null, undefined, [pathId()]), tags: ["comments"] },
    },
    "/menus": { get: { ...read("Menus", wrap($ref("menu"))), tags: ["menus"] } },
    "/menus/{id}": {
      get: { ...read("One menu", $ref("menu"), [pathId("id", "Menu id (primary)")], undefined, { 404: R[404] }), tags: ["menus"] },
      put: { ...write("Set the primary menu: pages in order", "menus:write", 200, $ref("menu"), body({ type: "object", required: ["items"], properties: { items: { type: "array", items: { type: "object", required: ["target"], properties: { target: { type: "object", required: ["kind", "id"], properties: { kind: { const: "page" }, id: { type: "string" } } } } } } } }), [pathId("id", "Menu id (primary)")]), tags: ["menus"] },
    },
    "/settings": {
      get: { ...read("Site settings", $ref("settings")), tags: ["settings"] },
      put: { ...write("Change the site description (the title is SITE_NAME)", "settings:write", 200, $ref("settings"), body({ type: "object", properties: { description: { type: "string" }, version: { type: "integer" } } })), tags: ["settings"] },
    },
    "/settings/{key}": {
      get: { ...read("One settings row", c("SettingRow"), [pathId("key", "Settings key ^[a-z][a-z0-9_]{0,79}$")], "settings:read", { 404: R[404] }), tags: ["settings"] },
      put: { ...write("Set one settings row (created when missing); title and site_name are a 422", "settings:write", 200, c("SettingRow"), body({ type: "object", additionalProperties: false, required: ["value"], properties: { value: { type: ["string", "number", "boolean", "null"], description: "null clears" }, version: { type: "integer" } } }), [pathId("key", "Settings key ^[a-z][a-z0-9_]{0,79}$")]), tags: ["settings"] },
    },
    "/media": {
      get: { ...read("Uploaded media, newest first", list($ref("media")), [param("q", "Matches the file name or alt"), ...paging], "entries:read"), tags: ["media"] },
      post: {
        ...write(`Upload an image: ${MEDIA_UPLOAD_MIMES_V1.join(", ")} sniffed from the bytes, at most ${MEDIA_MAX_BYTES_V1 >> 20} MB; served at /media/<file>`, "media:write", 201, $ref("media")),
        requestBody: { required: true, content: {
          "multipart/form-data": { schema: { type: "object", required: ["file"], properties: { file: { type: "string", contentMediaType: "application/octet-stream" }, alt: { type: "string" } } } },
          "application/json": { schema: { type: "object", additionalProperties: false, required: ["data"], properties: { filename: { type: "string" }, data: { type: "string", description: "base64 (standard or URL, a data: URL works too)" }, alt: { type: "string" } } } },
        } },
        tags: ["media"],
      },
    },
    "/media/{id}": { delete: { ...write("Delete a media file: the file and its row (links in entries are not changed)", "media:write", 204, null, undefined, [pathId()]), tags: ["media"] } },
    "/revisions": { get: { ...read("Entry revisions, newest first", list($ref("revision")), [param("entry_id", "Entry id"), ...paging], "revisions:read"), tags: ["revisions"] } },
    "/revisions/{id}": { get: { ...read("One revision", $ref("revision"), [pathId()], "revisions:read", { 404: R[404] }), tags: ["revisions"] } },
    "/revisions/{id}/restore": {
      post: {
        ...write("Put the entry back to this snapshot as a new version (reason restored)", "entries:write", 200, $ref("entry"), undefined, [pathId()], "The snapshot goes through the normal update (validation, version bump, strict mode, If-Match). A deleted entry is re-created with its old id: 201. A revision of a kind the site no longer has is a 409."),
        responses: { 200: json($ref("entry"), "Restored"), 201: json($ref("entry"), "Re-created"), 401: R[401], 403: R[403], 404: R[404], 409: R[409], 422: R[422] },
        tags: ["revisions"],
      },
    },
    "/graph": { get: { ...read("The site graph: routes, record types, entries and terms with their links (not a Codex record); drafts only with entries:read", c("Graph"), [], "graph:read"), tags: ["graph"] } },
    "/tokens": {
      get: { ...read("API tokens, never a secret or a hash", wrap($ref("api-token")), [], "tokens:write"), tags: ["tokens"] },
      post: {
        ...write("Issue a token; the secret is in this answer only (Cache-Control: no-store)", "tokens:write", 201, { $ref: `${url("api-token")}#/$defs/Issued` }, body({ type: "object", additionalProperties: false, required: ["name"], properties: { name: { type: "string" }, scopes: { type: "array", items: { enum: [...SCOPES_V1] }, description: "Absent: every scope but users:read and tokens:write" }, days: { type: "integer", minimum: 1, maximum: TOKEN_DAYS_V1.max, default: TOKEN_DAYS_V1.default } } })),
        tags: ["tokens"],
      },
    },
    "/tokens/{id}": { delete: { ...write("Revoke a token at once", "tokens:write", 204, null, undefined, [pathId()]), tags: ["tokens"] } },
    "/users": {
      get: { ...read("Users of the site (panel accounts), oldest first: roles, status and identities; email and identities are personal data", list($ref("user")), [param("role", "Role id (admin, editor, viewer)"), param("q", "Part of the display name or email"), ...paging], "users:read"), tags: ["users"] },
    },
    "/users/{id}": {
      get: { ...read("One user by id", $ref("user"), [pathId("id", "User id")], "users:read", { 404: R[404] }), tags: ["users"] },
    },
    "/roles": {
      get: { ...read("The roles users have, with the API scopes and panel capabilities each one grants", wrap($ref("role")), [], "users:read"), tags: ["users"] },
    },
    "/orders": {
      get: { ...read("Orders, newest first, with their lines (commerce sites)", list($ref("order")), [param("status", "Order status (pending, awaiting_payment, paid, fulfilled, cancelled, refund_pending, refunded, disputed)"), param("customer_email", "Exact customer email, case-insensitive"), param("q", "Part of the order number"), ...paging], "orders:read"), tags: ["orders"] },
    },
    "/orders/{id}": {
      get: { ...read("One order with its lines, by id or number", $ref("order"), [pathId("id", "Order id or number")], "orders:read", { 404: R[404] }), tags: ["orders"] },
    },
  },
  components: {
    securitySchemes: {
      bearer: { type: "http", scheme: "bearer", bearerFormat: "bty_<10-char prefix>_<40-char secret>", description: `Scopes: ${SCOPES_V1.join(", ")}. Only the SHA-256 of the secret is stored. Tokens expire (default ${TOKEN_DAYS_V1.default} days, at most ${TOKEN_DAYS_V1.max}).` },
    },
    schemas: {
      Error: { type: "object", required: ["error", "message"], properties: { error: { type: "string" }, message: { type: "string" }, field: { type: "string" } } },
      Conflict: { type: "object", required: ["error", "details"], properties: { error: { const: "conflict" }, message: { type: "string" }, details: { type: "object", required: ["current_version", "your_version"], properties: { current_version: { type: "integer" }, your_version: { type: "integer" }, diff: {}, current: {} } } } },
      SettingRow: { type: "object", additionalProperties: false, required: ["key", "value", "version"], properties: { key: { type: "string", pattern: "^[a-z][a-z0-9_]{0,79}$" }, value: { type: ["string", "number", "boolean", "null"] }, version: { type: "integer", minimum: 1 }, updated_at: { type: "string", format: "date-time" } } },
      GraphNode: { type: "object", required: ["id", "type", "label"], properties: { id: { type: "string" }, type: { enum: ["route", "type", "entry", "term"] }, label: { type: "string" }, kind: { type: "string" }, url: { type: "string" }, status: { type: "string" }, title: { type: "string" }, excerpt: { type: "string" }, cover: { type: "string" }, updated_at: { type: "string" }, entry_id: { type: "string" } } },
      GraphEdge: { type: "object", required: ["source", "target", "kind"], properties: { source: { type: "string" }, target: { type: "string" }, kind: { enum: ["parent", "type", "menu", "category", "tag", "link"] } } },
      Graph: { type: "object", required: ["nodes", "edges"], properties: { nodes: { type: "array", items: c("GraphNode") }, edges: { type: "array", items: c("GraphEdge") }, stats: { type: "object", additionalProperties: { type: "integer" } } } },
    },
    responses: {
      Unauthorized: { ...json(c("Error"), "No token where one is needed, or a malformed, unknown, revoked or expired token"), headers: { "WWW-Authenticate": { schema: { type: "string" } } } },
      Forbidden: json(c("Error"), "The token lacks the scope"),
      NotFound: json(c("Error"), "No such record"),
      Conflict: json(c("Conflict"), "Stale version (strict versions only), or a restore of a kind the site no longer has"),
      Invalid: json(c("Error"), "A field is invalid ({error: \"invalid\", field, message}); nothing changed"),
    },
  },
};

/** operationId of every operation (stable: clients generate method names from them). */
export const OPERATION_IDS: Record<string, string> = {
  "get /manifest": "getManifest", "get /openapi.json": "getOpenapi", "get /mcp-tools.json": "getMcpTools", "get /dictionary": "getDictionary",
  "get /entries": "listEntries", "post /entries": "createEntry", "get /entries/{id}": "getEntry", "put /entries/{id}": "updateEntry", "patch /entries/{id}": "patchEntry", "delete /entries/{id}": "deleteEntry",
  "get /content-types": "listContentTypes", "post /content-types": "createContentType", "get /content-types/{id}": "getContentType", "put /content-types/{id}": "updateContentType", "delete /content-types/{id}": "deleteContentType",
  "get /terms": "listTerms", "post /terms": "createTerm", "get /terms/{id}": "getTerm", "put /terms/{id}": "updateTerm", "delete /terms/{id}": "deleteTerm", "get /taxonomies": "listTaxonomies",
  "get /comments": "listComments", "post /comments": "createComment", "get /comments/{id}": "getComment", "put /comments/{id}": "updateComment", "delete /comments/{id}": "deleteComment",
  "get /menus": "listMenus", "get /menus/{id}": "getMenu", "put /menus/{id}": "updateMenu",
  "get /settings": "getSettings", "put /settings": "updateSettings", "get /settings/{key}": "getSetting", "put /settings/{key}": "setSetting",
  "get /media": "listMedia", "post /media": "uploadMedia", "delete /media/{id}": "deleteMedia",
  "get /revisions": "listRevisions", "get /revisions/{id}": "getRevision", "post /revisions/{id}/restore": "restoreRevision",
  "get /graph": "getGraph", "get /tokens": "listTokens", "post /tokens": "createToken", "delete /tokens/{id}": "revokeToken",
  "get /users": "listUsers", "get /users/{id}": "getUser", "get /roles": "listRoles",
  "get /orders": "listOrders", "get /orders/{id}": "getOrder",
};
for (const [p, item] of Object.entries(openapi.paths as Record<string, Record<string, Record<string, unknown>>>))
  for (const [m, op] of Object.entries(item)) item[m] = { operationId: OPERATION_IDS[`${m} ${p}`], ...op };

// ---------------------------------------------------------------- MCP tools

const root = path.resolve(import.meta.dir, "..");
export const MCP_VENDORED = "api/vendor/buildytech-mcp-tools-v0.1.0.json";
export const mcpUpstream = JSON.parse(fs.readFileSync(path.join(root, MCP_VENDORED), "utf8"));
const idOnly = (description: string) => ({ type: "object", properties: { id: { type: "string", description } }, required: ["id"], additionalProperties: false });
const typeFields = { type: "array", description: "Fields [{name, label, type, required, options, relation, help}] (https://schema.buildy.tw/content-type.schema.json); type is one of " + CONTENT_FIELD_TYPES_V1.join(", "), items: { type: "object" } };

/** Tools for routes the starters already serve that buildytech/mcp v0.1.0 has no tool for (proposed, not in the contract yet). */
export const mcpProposed = {
  basedOn: `${mcpUpstream.version}`,
  status: "proposed",
  note: "Additions for buildytech/mcp: each tool maps to a REST route both starters serve (openapi.json). They land in buildytech/mcp first (contract, both starters' handlers, the conformance suite), then here.",
  scopes: [
    { name: "types:read", description: "Read the runtime content types and their fields." },
    { name: "types:write", description: "Create, change and delete runtime content types (implies types:read); deleting a type deletes its records." },
    { name: "orders:read", description: "Read the orders of a commerce site with their lines and customer emails (personal data)." },
    { name: "users:read", description: "Read the site's users and roles with emails and sign-in identities (personal data); never given by default." },
  ],
  tools: [
    { name: "list_content_types", title: "List content types", task: "See which runtime content types exist and their fields", description: "The runtime content types (made in /admin/types or with create_content_type) with their fields and record counts. Their records are entries of kind = slug with metadata {\"field:<name>\": {value}}.", scope: "types:read", recommended: false, route: "GET /content-types", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
    { name: "get_content_type", title: "Get a content type", task: "Read one content type's fields before writing its records", description: "One runtime content type by id or slug.", scope: "types:read", recommended: false, route: "GET /content-types/{id}", inputSchema: idOnly("Content type id or slug") },
    { name: "create_content_type", title: "Create a content type", task: "Add a new kind of record with its own fields", description: "Create a runtime content type. The slug becomes the entry kind of its records; it starts with a letter and is not a built-in kind, a table or a panel page.", scope: "types:write", recommended: false, route: "POST /content-types", inputSchema: { type: "object", properties: { name: { type: "string", description: "Display name" }, slug: { type: "string", description: "Lowercase words joined by dashes" }, description: { type: "string" }, icon: { type: "string", description: "Lucide icon name" }, fields: typeFields }, required: ["name", "slug", "fields"], additionalProperties: false } },
    { name: "update_content_type", title: "Update a content type", task: "Rename a type or change its fields", description: "Change the keys you send; fields replaces the whole list. Records keep their documents.", scope: "types:write", recommended: false, route: "PUT /content-types/{id}", inputSchema: { type: "object", properties: { id: { type: "string", description: "Content type id or slug" }, name: { type: "string" }, slug: { type: "string" }, description: { type: "string" }, icon: { type: "string" }, fields: typeFields }, required: ["id"], additionalProperties: false } },
    { name: "delete_content_type", title: "Delete a content type", task: "Remove a type and all its records", description: "Delete a runtime content type and its records (each record's last snapshot stays as a revision).", scope: "types:write", recommended: false, route: "DELETE /content-types/{id}", inputSchema: idOnly("Content type id or slug") },
    { name: "restore_revision", title: "Restore a revision", task: "Undo changes: put an entry back to an old snapshot", description: "Put the entry back to this revision's snapshot as a new version (reason restored); a deleted entry is re-created with its id.", scope: "entries:write", recommended: true, route: "POST /revisions/{id}/restore", inputSchema: { type: "object", properties: { id: { type: "string", description: "Revision id" }, version: { type: "integer", description: "The entry version you read (checked only when the site enforces versions)" } }, required: ["id"], additionalProperties: false } },
    { name: "delete_media", title: "Delete a media file", task: "Remove an uploaded image", description: "Delete an uploaded file and its row. Links to it in entries are not changed: update those entries first.", scope: "media:write", recommended: true, route: "DELETE /media/{id}", inputSchema: idOnly("Media id") },
    { name: "get_setting", title: "Get a setting", task: "Read one settings value by key", description: "One settings row {key, value, version, updated_at}.", scope: "settings:read", recommended: true, route: "GET /settings/{key}", inputSchema: { type: "object", properties: { key: { type: "string", description: "Settings key, ^[a-z][a-z0-9_]{0,79}$" } }, required: ["key"], additionalProperties: false } },
    { name: "set_setting", title: "Set a setting", task: "Change one settings value by key", description: "Set one settings row (created when missing); value is a string, number or boolean, null clears. title and site_name are refused (the title is SITE_NAME).", scope: "settings:write", recommended: false, route: "PUT /settings/{key}", inputSchema: { type: "object", properties: { key: { type: "string", description: "Settings key" }, value: { type: ["string", "number", "boolean", "null"] } }, required: ["key", "value"], additionalProperties: false } },
  ],
};

export const mcpToolsSchema = (() => {
  const upstream = JSON.parse(fs.readFileSync(path.join(root, "api/vendor/contract.schema.json"), "utf8"));
  const tool = upstream.properties.tools.items;
  const proposedTool = { ...tool, required: [...tool.required, "route"], properties: { ...tool.properties, route: { description: "The REST route of the starters the tool maps to, e.g. GET /content-types", type: "string", pattern: "^(GET|POST|PUT|PATCH|DELETE) /" } } };
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: url("mcp-tools"),
    title: "BuildY site MCP tools manifest",
    description: "The tools a BuildY managed site serves at /mcp (buildytech/mcp contract/contract.schema.json, published here), plus `source` (where the tools come from) and `proposed` (tools and scopes not in the contract yet).",
    "x-profile": MANAGED_PROFILE_V1,
    type: "object",
    required: upstream.required,
    additionalProperties: false,
    properties: {
      ...upstream.properties,
      source: { type: "object", additionalProperties: false, required: ["repo", "tag", "commit"], properties: { repo: { type: "string" }, tag: { type: "string" }, commit: { type: "string", pattern: "^[0-9a-f]{40}$" } } },
      proposed: {
        type: "object", additionalProperties: false, required: ["basedOn", "status", "scopes", "tools"],
        properties: { basedOn: upstream.properties.version, status: { const: "proposed" }, note: { type: "string" }, scopes: upstream.properties.scopes, tools: { type: "array", items: proposedTool } },
      },
    },
  };
})();

export const mcpTools = {
  $schema: url("mcp-tools"),
  ...Object.fromEntries(Object.entries(mcpUpstream).filter(([k]) => k !== "$schema")),
  source: { repo: "https://github.com/buildytech/mcp", tag: "v0.1.0", commit: "7af5c877a63ffd29677c7ea2ae89e342beb86033" },
  proposed: mcpProposed,
};
