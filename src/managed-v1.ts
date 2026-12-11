// Managed API records (Codex v0.4 draft, profile managed/v1): the records the starters' managed API serves next to the
// core records (fastyrusty/starter crates/managed, the reference; fastygo/laravel-starter internal/managed, its twin):
// media, runtime content types, users with roles and OIDC identities, API tokens and their scopes, and the commerce
// records of a shop (orders, payments, refunds, entitlements). docs/core-draft.md section 8 explains the choices.
// Schemas: scripts/schemas-managed-v1.ts -> schemas/<name>.schema.json, served at https://schema.buildy.tw/<name>.schema.json.
// Catalog content (product, offer, seller) stays entry kinds with a manifest (fixtures/commerce/manifest.json), as the core
// rule says ("a new entity is a new kind"); only records with their own lifecycle and money integrity get schemas here.
import { SCHEMA_BASE_URL } from "./codex.js";

export const MANAGED_PROFILE_V1 = "managed/v1";
export const MANAGED_VERSION_V1 = "1.0.0";

export const MANAGED_SCHEMAS_V1 = ["media", "content-type", "user", "role", "api-token", "order", "payment", "refund", "entitlement"] as const;
export type ManagedSchemaNameV1 = (typeof MANAGED_SCHEMAS_V1)[number];
export const managedSchemaUrlV1 = (name: ManagedSchemaNameV1) => `${SCHEMA_BASE_URL}/${name}.schema.json`;

// ---------------------------------------------------------------- scopes and tokens

/**
 * Token scopes of the managed API (`SCOPES` in crates/managed/src/tokens.rs and internal/managed/tokens.go).
 * `orders:read` is served by commerce sites only (fastygo/market internal/managed: GET /orders, GET /orders/{id}).
 * `users:read` reads the site's users and roles (GET /users, GET /users/{id}, GET /roles); emails and identities are personal data.
 * A `:write` scope grants the matching `:read` scope.
 */
export const SCOPES_V1 = [
  "entries:read", "entries:write", "terms:read", "terms:write", "comments:read", "comments:write", "menus:read", "menus:write",
  "settings:read", "settings:write", "media:write", "graph:read", "revisions:read", "types:read", "types:write", "orders:read", "users:read", "tokens:write",
] as const;
export type ScopeV1 = (typeof SCOPES_V1)[number];
/** Scopes a token gets only when they are asked for by name: `tokens:write` and personal data (`orders:read` customer emails, `users:read` user emails). */
export const EXPLICIT_SCOPES_V1 = ["orders:read", "users:read", "tokens:write"] as const;
/** Scopes of a token created without a scope list (`AGENT_SCOPES`): every scope but `EXPLICIT_SCOPES_V1`. */
export const AGENT_SCOPES_V1 = SCOPES_V1.filter((s) => !(EXPLICIT_SCOPES_V1 as readonly string[]).includes(s)) as Exclude<ScopeV1, (typeof EXPLICIT_SCOPES_V1)[number]>[];

/** Whether `scopes` grant `scope` (a `:write` scope grants the matching `:read`). */
export function scopeGrantsV1(scopes: readonly string[], scope: string): boolean {
  if (scopes.includes(scope)) return true;
  return scope.endsWith(":read") && scopes.includes(`${scope.slice(0, -":read".length)}:write`);
}

/** The bearer secret shown once: `bty_` + 10-char lookup prefix + `_` + 40-char secret (lowercase a-z and 0-9). */
export const TOKEN_PATTERN_V1 = "^bty_[a-z0-9]{10}_[a-z0-9]{40}$";
/** The stored lookup prefix the API lists: `bty_` and the 10 characters after it (the first 14 characters of the secret). */
export const TOKEN_PREFIX_PATTERN_V1 = "^bty_[a-z0-9]{10}$";
/** Default and longest lifetime of a token, in days. */
export const TOKEN_DAYS_V1 = { default: 90, max: 365 } as const;

/** A stored API token as an API lists it: never the secret and never its SHA-256 hash (`api_tokens.token_hash`). */
export type ApiTokenV1 = {
  id: string;
  name: string;
  prefix: string;
  scopes: ScopeV1[];
  expires_at: string;
  revoked_at?: string;
  last_used_at?: string;
  /** The user the token acts for, when the host binds tokens to users (the starters issue them from the CLI). */
  user_id?: string;
  created_at: string;
};
/** `POST /api/v1/tokens` and `managed:token-create`: the secret, once, and the stored record. */
export type IssuedTokenV1 = { token: string; record: ApiTokenV1 };

// ---------------------------------------------------------------- users, roles, identities

/** Roles of the starters' panel (`admin_users.role`). Hosts may add their own role ids (role.schema.json). */
export const BUILTIN_ROLES_V1 = ["admin", "editor", "viewer"] as const;
export const USER_STATUSES_V1 = ["active", "suspended"] as const;
export type UserStatusV1 = (typeof USER_STATUSES_V1)[number];
/** Identity providers: `password` (a local password, its hash never leaves the platform) and `oidc` (Authfly or another issuer). */
export const IDENTITY_PROVIDERS_V1 = ["password", "oidc"] as const;
export type IdentityProviderV1 = (typeof IDENTITY_PROVIDERS_V1)[number];

/**
 * A sign-in identity. For OIDC only the issuer and the `sub` claim are stored (the user is looked up by
 * `(provider, issuer, sub)`, the starters' `(provider = 'oidc', external_id = sub)`); profile claims are copied into the
 * user record by the host if at all. Never a password, a hash, an ID token or a refresh token.
 */
export type IdentityV1 = { provider: IdentityProviderV1; issuer?: string; sub: string };

export type UserV1 = {
  id: string;
  display_name: string;
  login?: string;
  /** Private (personal data): only with a scope that allows it. */
  email?: string;
  roles: string[];
  status?: UserStatusV1;
  identities?: IdentityV1[];
  avatar_media_id?: string;
  locale?: string;
  origin?: { system: string; id: string }[];
  metadata?: Record<string, { value: unknown; private?: boolean }>;
  version?: number;
  created_at: string;
  updated_at: string;
};

export type RoleV1 = { id: string; label: string; description?: string; scopes: ScopeV1[]; capabilities?: string[] };

// ---------------------------------------------------------------- media

/** What the starters accept on upload (sniffed from the bytes), and the limit. */
export const MEDIA_UPLOAD_MIMES_V1 = ["image/png", "image/jpeg", "image/webp"] as const;
export const MEDIA_MAX_BYTES_V1 = 5 << 20;

/**
 * A media file. `url` is where it is served (`/media/<file>` or an absolute http(s) URL); it is the core draft's `file`.
 * `markdown` is the `![alt](url)` snippet the API answers for agents. Entries point to media by `id`
 * (`featured_media_id`, settings `logo_media_id` / `icon_media_id`, user `avatar_media_id`).
 */
export type MediaV1 = {
  id: string;
  url: string;
  mime: string;
  size: number;
  alt?: string;
  title?: string;
  caption?: string;
  width?: number;
  height?: number;
  /** Id of the entry that owns the file (a reference, not a hierarchy). */
  attached_to?: string;
  markdown?: string;
  locale?: string;
  origin?: { system: string; id: string }[];
  metadata?: Record<string, { value: unknown; private?: boolean }>;
  version?: number;
  created_at?: string;
  updated_at?: string;
};

// ---------------------------------------------------------------- runtime content types

/** Field types of a runtime content type (`FieldType` in crates/admin/src/schema.rs). */
export const CONTENT_FIELD_TYPES_V1 = [
  "text", "email", "url", "textarea", "markdown", "number", "money", "select", "relation", "relation_many",
  "boolean", "date", "datetime", "image", "file", "slug", "json", "color",
] as const;
export type ContentFieldTypeV1 = (typeof CONTENT_FIELD_TYPES_V1)[number];
/** The JSON value a record of the type carries in `metadata["field:<name>"].value`, per field type. */
export const CONTENT_FIELD_VALUES_V1: Record<ContentFieldTypeV1, string> = {
  text: "string", email: "string (an email address)", url: "string (http(s) URL)", textarea: "string", markdown: "string (Markdown)",
  number: "number", money: "integer in minor units (1250 = 12.50; currency from the entry or settings)", select: "string, one of the options' values",
  relation: "string, the id of the target record", relation_many: "array of target record ids", boolean: "boolean",
  date: "string YYYY-MM-DD", datetime: "string RFC 3339", image: "string, a /media/ path or an http(s) URL", file: "string, a /media/ path or an http(s) URL",
  slug: "string of lowercase letters, digits and dashes", json: "any JSON value", color: "string #rrggbb",
};
/**
 * How a content type field appears as a Codex manifest field (`fields[]` of the record type with id = slug, field id
 * `field:<name>`): the manifest type is one of the Codex field types (github.com/fastygo/codex schema.FieldType), the
 * panel type survives as a rule or a UI hint. `rules` are Codex rule names (fastygo.codex/*).
 */
export const CONTENT_FIELD_MANIFEST_V1: Record<ContentFieldTypeV1, { type: string; rules?: string[]; hint?: string }> = {
  text: { type: "text" }, email: { type: "string", hint: "email" }, url: { type: "string", rules: ["fastygo.codex/uri"] },
  textarea: { type: "textarea" }, markdown: { type: "markdown" }, number: { type: "number" },
  money: { type: "number", rules: ["fastygo.codex/money"] }, select: { type: "select" }, relation: { type: "relation" },
  relation_many: { type: "relation", hint: "many" }, boolean: { type: "boolean" }, date: { type: "string", hint: "date" },
  datetime: { type: "datetime" }, image: { type: "string", hint: "image" }, file: { type: "string", hint: "file" },
  slug: { type: "string", hint: "slug" }, json: { type: "json" }, color: { type: "string", hint: "color" },
};
/** The field types of the Codex manifest (schema.FieldType in github.com/fastygo/codex). */
export const CODEX_FIELD_TYPES = ["text", "string", "textarea", "richtext", "markdown", "number", "boolean", "select", "datetime", "json", "object", "relation", "collection", "computed", "encrypted"] as const;
/** Slugs a content type cannot take (the panel's own pages); built-in kinds and table names are refused too. */
export const CONTENT_TYPE_RESERVED_SLUGS_V1 = ["types", "media", "login", "logout"] as const;
/** Field names a content type cannot declare (the record's own columns). */
export const CONTENT_FIELD_RESERVED_NAMES_V1 = ["id", "type_id", "created_at", "updated_at"] as const;
export const CONTENT_TYPE_SLUG_PATTERN_V1 = "^[a-z][a-z0-9]*(-[a-z0-9]+)*$";
export const CONTENT_FIELD_NAME_PATTERN_V1 = "^[a-z_][a-z0-9_]{0,62}$";
/** `table.column` (a table of the site) or `type:<slug>.<field>` (another content type). */
export const CONTENT_RELATION_PATTERN_V1 = "^(type:[a-z0-9]+(-[a-z0-9]+)*|[a-z_][a-z0-9_]{0,62})\\.[a-z_][a-z0-9_]{0,62}$";
export const CONTENT_TYPE_LIMITS_V1 = { maxSlugLength: 64, maxNameLength: 120, maxDescriptionLength: 500, maxIconLength: 40 } as const;
/** The metadata key of a declared field in an entry of the type. */
export const contentFieldKeyV1 = (name: string) => `field:${name}`;

export type ContentFieldV1 = {
  name: string;
  label: string;
  type: ContentFieldTypeV1;
  required: boolean;
  options?: { value: string; label: string }[];
  relation?: string;
  help?: string;
};
/**
 * A runtime content type (`/admin/types`, `/api/v1/content-types`). Its records are entries of `kind` = `slug` with the
 * fields in `metadata["field:<name>"]`; the manifest lists it as a record type with id = slug and fields `field:<name>`.
 */
export type ContentTypeV1 = {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  fields: ContentFieldV1[];
  /** Number of records (read only). */
  records?: number;
  /** Public list of the published records, e.g. /c/<slug> (read only). */
  url?: string;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------- commerce

export const ORDER_STATUSES_V1 = ["pending", "awaiting_payment", "paid", "fulfilled", "cancelled", "refund_pending", "refunded", "disputed"] as const;
export const ORDER_CANCEL_REASONS_V1 = ["timeout_requested", "provider_canceled", "buyer", "operator"] as const;
export const TAX_DISPLAYS_V1 = ["inclusive", "exclusive"] as const;
export const TAX_MODES_V1 = ["inclusive", "exclusive", "exempt", "reverse_charge", "none"] as const;
export const SALE_MODELS_V1 = ["principal", "agent"] as const;
export const PAYMENT_STATUSES_V1 = ["created", "pending", "succeeded", "canceled", "failed", "refunded", "disputed"] as const;
export const REFUND_STATUSES_V1 = ["pending", "succeeded", "failed"] as const;
export const REFUND_REASONS_V1 = ["buyer_request", "not_completable", "dispute_lost", "operator", "provider_initiated"] as const;
export const ENTITLEMENT_STATUSES_V1 = ["active", "revoked", "refunded", "disputed"] as const;
/** Largest safe money amount in minor units (JS, Go and PHP read it exactly). */
export const MONEY_MAX_V1 = Number.MAX_SAFE_INTEGER;

/** One line of an order: a snapshot of the offer at checkout. Money is integer minor units in the order's currency. */
export type OrderLineV1 = {
  id: string;
  product_id: string;
  offer_id?: string;
  seller_id?: string;
  title: string;
  product_slug?: string;
  license_type?: string;
  license_title?: string;
  quantity: number;
  unit_price_minor: number;
  unit_discount_minor?: number;
  /** quantity * (unit_price_minor - unit_discount_minor). */
  total_minor: number;
  tax_category?: string;
  /** Tax rate in basis points (2000 = 20%). */
  tax_rate_bp?: number;
  tax_mode?: (typeof TAX_MODES_V1)[number];
  tax_minor?: number;
  sale_model?: (typeof SALE_MODELS_V1)[number];
  commission_minor?: number;
  support_months?: number;
};
export type OrderV1 = {
  id: string;
  number: string;
  status: (typeof ORDER_STATUSES_V1)[number];
  currency: string;
  customer_id?: string;
  /** Private (personal data). */
  customer_email?: string;
  storefront?: string;
  region?: string;
  customer_country?: string;
  lines: OrderLineV1[];
  subtotal_minor: number;
  discount_minor: number;
  tax_minor: number;
  total_minor: number;
  tax_display: (typeof TAX_DISPLAYS_V1)[number];
  idempotency_key?: string;
  terms_version?: string;
  paid_at?: string;
  cancelled_at?: string;
  cancel_reason?: (typeof ORDER_CANCEL_REASONS_V1)[number];
  origin?: { system: string; id: string }[];
  metadata?: Record<string, { value: unknown; private?: boolean }>;
  version: number;
  created_at: string;
  updated_at: string;
};
export type PaymentV1 = {
  id: string;
  order_id: string;
  provider: string;
  method: string;
  provider_payment_id?: string;
  status: (typeof PAYMENT_STATUSES_V1)[number];
  amount_minor: number;
  currency: string;
  attempt?: number;
  confirmation_url?: string;
  idempotency_key?: string;
  version: number;
  created_at: string;
  updated_at: string;
};
export type RefundV1 = {
  id: string;
  payment_id: string;
  order_id: string;
  provider: string;
  provider_refund_id?: string;
  status: (typeof REFUND_STATUSES_V1)[number];
  reason: (typeof REFUND_REASONS_V1)[number];
  note?: string;
  amount_minor: number;
  currency: string;
  requested_by?: string;
  idempotency_key?: string;
  version: number;
  created_at: string;
  updated_at: string;
};
export type EntitlementV1 = {
  id: string;
  customer_id: string;
  order_id: string;
  order_line_id: string;
  product_id: string;
  offer_id?: string;
  license_type?: string;
  /** Purchase code shown to the buyer (unique). */
  code: string;
  status: (typeof ENTITLEMENT_STATUSES_V1)[number];
  support_until?: string;
  granted_at: string;
  version: number;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------- program checks

/** Checks a reader runs after the schema (rules a JSON Schema cannot say). Stable codes, like the core issue codes. */
export const MANAGED_PROGRAM_CHECKS_V1 = [
  "content_type.slug_reserved",
  "content_type.field_duplicated",
  "content_type.field_reserved",
  "content_type.options_missing",
  "content_type.relation_missing",
  "token.scope_duplicated",
  "token.expiry_order",
  "token.lifetime_exceeded",
  "user.identity_duplicated",
  "role.scope_duplicated",
  "order.line_total_mismatch",
  "order.subtotal_mismatch",
  "order.total_mismatch",
  "order.line_duplicated",
  "order.paid_at_missing",
  "refund.amount_invalid",
] as const;
export type ManagedProgramCheckV1 = (typeof MANAGED_PROGRAM_CHECKS_V1)[number];
export type ManagedIssueV1 = { code: ManagedProgramCheckV1; path: string };

const DAY_MS = 86_400_000;

/** The program checks that fail on a schema-valid record of `name` (empty: none). */
export function managedProgramIssuesV1(name: ManagedSchemaNameV1, record: any): ManagedIssueV1[] {
  const out: ManagedIssueV1[] = [];
  const add = (code: ManagedProgramCheckV1, path: string) => out.push({ code, path });
  const dupes = (list: string[], code: ManagedProgramCheckV1, base: string) => {
    const seen = new Set<string>();
    list.forEach((v, i) => { if (seen.has(v)) add(code, `${base}.${i}`); seen.add(v); });
  };
  switch (name) {
    case "content-type": {
      const ct = record as ContentTypeV1;
      if ((CONTENT_TYPE_RESERVED_SLUGS_V1 as readonly string[]).includes(ct.slug)) add("content_type.slug_reserved", "slug");
      dupes(ct.fields.map((f) => f.name), "content_type.field_duplicated", "fields");
      ct.fields.forEach((f, i) => {
        if ((CONTENT_FIELD_RESERVED_NAMES_V1 as readonly string[]).includes(f.name)) add("content_type.field_reserved", `fields.${i}.name`);
        if (f.type === "select" && !f.options?.length) add("content_type.options_missing", `fields.${i}.options`);
        if ((f.type === "relation" || f.type === "relation_many") && !f.relation) add("content_type.relation_missing", `fields.${i}.relation`);
      });
      break;
    }
    case "api-token": {
      const t = record as ApiTokenV1;
      dupes(t.scopes, "token.scope_duplicated", "scopes");
      const created = Date.parse(t.created_at), expires = Date.parse(t.expires_at);
      if (!(expires > created)) add("token.expiry_order", "expires_at");
      else if (expires - created > (TOKEN_DAYS_V1.max + 1) * DAY_MS) add("token.lifetime_exceeded", "expires_at");
      break;
    }
    case "user": {
      const u = record as UserV1;
      dupes((u.identities ?? []).map((x) => `${x.provider}|${x.issuer ?? ""}|${x.sub}`), "user.identity_duplicated", "identities");
      break;
    }
    case "role": {
      dupes((record as RoleV1).scopes, "role.scope_duplicated", "scopes");
      break;
    }
    case "order": {
      const o = record as OrderV1;
      dupes(o.lines.map((l) => l.id), "order.line_duplicated", "lines");
      let sum = 0;
      o.lines.forEach((l, i) => {
        if (l.total_minor !== l.quantity * (l.unit_price_minor - (l.unit_discount_minor ?? 0))) add("order.line_total_mismatch", `lines.${i}.total_minor`);
        sum += l.total_minor;
      });
      if (o.subtotal_minor !== sum) add("order.subtotal_mismatch", "subtotal_minor");
      const tax = o.tax_display === "exclusive" ? o.tax_minor : 0;
      if (o.total_minor !== o.subtotal_minor - o.discount_minor + tax) add("order.total_mismatch", "total_minor");
      if (["paid", "fulfilled", "refund_pending", "refunded", "disputed"].includes(o.status) && !o.paid_at) add("order.paid_at_missing", "paid_at");
      break;
    }
    case "refund": {
      if (!((record as RefundV1).amount_minor > 0)) add("refund.amount_invalid", "amount_minor");
      break;
    }
    default:
      break;
  }
  return out;
}
