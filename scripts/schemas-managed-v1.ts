// Source of the managed API record schemas (profile managed/v1, JSON Schema draft 2020-12). `bun run gen` writes
// schemas/<name>.schema.json and public/<name>.schema.json. Constants come from src/managed-v1.ts; test/managed-v1.test.ts
// keeps the TS types, the constants and these schemas in agreement.
import {
  CONTENT_FIELD_MANIFEST_V1, CONTENT_FIELD_NAME_PATTERN_V1, CONTENT_FIELD_TYPES_V1, CONTENT_FIELD_VALUES_V1, CONTENT_RELATION_PATTERN_V1, CONTENT_TYPE_LIMITS_V1,
  CONTENT_TYPE_RESERVED_SLUGS_V1, CONTENT_FIELD_RESERVED_NAMES_V1, CONTENT_TYPE_SLUG_PATTERN_V1, ENTITLEMENT_STATUSES_V1, IDENTITY_PROVIDERS_V1,
  MANAGED_PROFILE_V1, MANAGED_PROGRAM_CHECKS_V1, MANAGED_VERSION_V1, MEDIA_MAX_BYTES_V1, MEDIA_UPLOAD_MIMES_V1, MONEY_MAX_V1,
  ORDER_CANCEL_REASONS_V1, ORDER_STATUSES_V1, PAYMENT_STATUSES_V1, REFUND_REASONS_V1, REFUND_STATUSES_V1, SALE_MODELS_V1, SCOPES_V1,
  AGENT_SCOPES_V1, TAX_DISPLAYS_V1, TAX_MODES_V1, TOKEN_DAYS_V1, TOKEN_PATTERN_V1, TOKEN_PREFIX_PATTERN_V1, USER_STATUSES_V1, BUILTIN_ROLES_V1,
  managedSchemaUrlV1, type ManagedSchemaNameV1,
} from "../src/managed-v1.ts";
import { CODEX_V04_VERSION, schemaUrlV04 } from "../src/v04.ts";

const S = "https://json-schema.org/draft/2020-12/schema";
const str = { type: "string" };
const nonEmpty = { type: "string", minLength: 1, pattern: "\\S" };
const ident = { type: "string", pattern: "^[a-z][a-z0-9_-]{0,62}$" };
const locale = { type: "string", pattern: "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$", description: "BCP 47 tag, e.g. ru, en-US." };
const version = { type: "integer", minimum: 1 };
const time = { type: "string", format: "date-time" };
const bool = { type: "boolean" };
const currency = { type: "string", pattern: "^[A-Z]{3}$", description: "ISO 4217, e.g. RUB, USD" };
const money = (description: string) => ({ type: "integer", minimum: -MONEY_MAX_V1, maximum: MONEY_MAX_V1, description: `${description}; integer minor units (1250 = 12.50)` });
const amount = (description: string) => ({ ...money(description), minimum: 0 });
const ref = (description: string) => ({ ...nonEmpty, description });
const origin = {
  description: "Where the record came from (migrations). Platform ids are strings here.",
  type: "array",
  items: { type: "object", additionalProperties: false, required: ["system", "id"], properties: { system: nonEmpty, id: nonEmpty } },
};
const metadata = {
  description: "Typed values: numbers stay numbers, booleans stay booleans.",
  type: "object",
  propertyNames: { pattern: "\\S" },
  additionalProperties: { type: "object", additionalProperties: false, required: ["value"], properties: { value: {}, private: bool } },
};
const scope = { enum: [...SCOPES_V1] };
const scopes = { type: "array", uniqueItems: true, items: scope };
const closed = (required: string[], properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required, properties });

const meta = (name: ManagedSchemaNameV1, title: string, description: string) => ({
  $schema: S,
  $id: managedSchemaUrlV1(name),
  title,
  description: `${description} Codex v${CODEX_V04_VERSION} draft, profile ${MANAGED_PROFILE_V1} (docs/core-draft.md section 8 in github.com/ui8kit/contract). Structural check; the rules a schema cannot say are the program checks of src/managed-v1.ts (x-program-checks).`,
  "x-codex-version": CODEX_V04_VERSION,
  "x-profile": MANAGED_PROFILE_V1,
  "x-profile-version": MANAGED_VERSION_V1,
});
const checks = (prefix: string) => MANAGED_PROGRAM_CHECKS_V1.filter((c) => c.startsWith(`${prefix}.`));

export const media = {
  ...meta("media", "Media file", "A media file as the managed API serves it (GET|POST /api/v1/media). url is the core draft's `file`; entries, settings and users point to it by id."),
  ...closed(["id", "url", "mime", "size"], {
    id: nonEmpty,
    url: { ...nonEmpty, description: "Where the file is served: /media/<file> or an absolute http(s) URL" },
    mime: { type: "string", pattern: "^[a-z]+/[a-z0-9.+-]+$", description: "MIME type sniffed from the bytes" },
    size: { type: "integer", minimum: 0, description: "Bytes" },
    alt: str, title: str, caption: str,
    width: { type: "integer", minimum: 1 }, height: { type: "integer", minimum: 1 },
    attached_to: { ...nonEmpty, description: "Id of the entry that owns the file (a reference, not a hierarchy)" },
    markdown: { type: "string", description: "![alt](url), the snippet agents paste into Markdown content" },
    locale, origin, metadata, version, created_at: time, updated_at: time,
  }),
  "x-upload": { mimes: [...MEDIA_UPLOAD_MIMES_V1], maxBytes: MEDIA_MAX_BYTES_V1 },
};

const contentField = closed(["name", "label", "type", "required"], {
  name: { type: "string", pattern: CONTENT_FIELD_NAME_PATTERN_V1, description: `Stored as metadata["field:<name>"] of the type's entries; not ${CONTENT_FIELD_RESERVED_NAMES_V1.join(", ")}` },
  label: nonEmpty,
  type: { enum: [...CONTENT_FIELD_TYPES_V1] },
  required: bool,
  options: { type: "array", minItems: 1, items: closed(["value", "label"], { value: nonEmpty, label: str }), description: "Choices of a select" },
  relation: { type: "string", pattern: CONTENT_RELATION_PATTERN_V1, description: "Target of a relation: table.column or type:<slug>.<field>" },
  help: str,
});

export const contentType = {
  ...meta("content-type", "Runtime content type", "A content type made at runtime (/admin/types, /api/v1/content-types). Its records are entries of kind = slug with the declared fields in metadata[\"field:<name>\"]; the manifest lists it as a record type with id = slug and fields field:<name>."),
  ...closed(["id", "slug", "name", "description", "icon", "fields", "created_at", "updated_at"], {
    id: nonEmpty,
    slug: { type: "string", pattern: CONTENT_TYPE_SLUG_PATTERN_V1, maxLength: CONTENT_TYPE_LIMITS_V1.maxSlugLength, description: "The entry kind of the records; not a built-in kind, a table or a reserved slug" },
    name: { type: "string", minLength: 1, maxLength: CONTENT_TYPE_LIMITS_V1.maxNameLength },
    description: { type: "string", maxLength: CONTENT_TYPE_LIMITS_V1.maxDescriptionLength },
    icon: { type: "string", maxLength: CONTENT_TYPE_LIMITS_V1.maxIconLength, description: "Lucide icon name (default database)" },
    fields: { type: "array", minItems: 1, items: { $ref: "#/$defs/Field" } },
    records: { type: "integer", minimum: 0, description: "Number of records (read only)" },
    url: { type: "string", description: "Public list of the published records, e.g. /c/<slug> (read only)" },
    created_at: time, updated_at: time,
  }),
  $defs: { Field: contentField },
  "x-field-values": { ...CONTENT_FIELD_VALUES_V1 },
  "x-manifest-projection": { ...CONTENT_FIELD_MANIFEST_V1 },
  "x-reserved-slugs": [...CONTENT_TYPE_RESERVED_SLUGS_V1],
  "x-reserved-field-names": [...CONTENT_FIELD_RESERVED_NAMES_V1],
  "x-program-checks": checks("content_type"),
};

const identity = closed(["provider", "sub"], {
  provider: { enum: [...IDENTITY_PROVIDERS_V1] },
  issuer: { type: "string", description: "OIDC issuer URL (e.g. the Authfly issuer); absent for password" },
  sub: { ...nonEmpty, description: "OIDC subject (the only claim stored), or the local login for password" },
});

export const user = {
  ...meta("user", "User", "A person who signs in. Passwords, password hashes, ID tokens and API token secrets are never part of the record."),
  ...closed(["id", "display_name", "roles", "created_at", "updated_at"], {
    id: nonEmpty,
    display_name: nonEmpty,
    login: str,
    email: { type: "string", "x-ui-hint": "email", "x-private": true, description: "Personal data: answered only to a reader allowed to see it" },
    roles: { type: "array", uniqueItems: true, items: ident, description: `Role ids (role.schema.json); the starters use ${BUILTIN_ROLES_V1.join(", ")}` },
    status: { enum: [...USER_STATUSES_V1] },
    identities: { type: "array", items: { $ref: "#/$defs/Identity" }, description: "Sign-in identities; an OIDC identity keeps only (issuer, sub)" },
    avatar_media_id: str,
    locale, origin, metadata, version, created_at: time, updated_at: time,
  }),
  $defs: { Identity: identity },
  "x-program-checks": checks("user"),
};

export const role = {
  ...meta("role", "Role", "A named set of API scopes (and host capabilities) given to users."),
  ...closed(["id", "label", "scopes"], {
    id: ident, label: nonEmpty, description: str,
    scopes: { ...scopes, description: "API scopes the role grants (a :write scope grants the matching :read)" },
    capabilities: { type: "array", uniqueItems: true, items: nonEmpty, description: "Host-specific capabilities (panel pages, actions)" },
  }),
  "x-builtin-roles": [...BUILTIN_ROLES_V1],
  "x-program-checks": checks("role"),
};

export const apiToken = {
  ...meta("api-token", "API token", "A stored API token as the API lists it: never the secret, never its hash. The bearer secret (bty_<prefix>_<secret>) is answered once on creation; only the SHA-256 of the secret is stored."),
  ...closed(["id", "name", "prefix", "scopes", "expires_at", "created_at"], {
    id: nonEmpty, name: nonEmpty,
    prefix: { type: "string", pattern: TOKEN_PREFIX_PATTERN_V1, description: "The lookup prefix: bty_ and the 10 characters after it (the first 14 characters of the secret), as the starters and fastygo/market store and list it" },
    scopes: { ...scopes, minItems: 1 },
    expires_at: time, revoked_at: time, last_used_at: { ...time, description: "Recorded at most once a minute" },
    user_id: { ...nonEmpty, description: "The user the token acts for, when the host binds tokens to users" },
    created_at: time,
  }),
  $defs: {
    Scope: scope,
    Issued: closed(["token", "record"], {
      token: { type: "string", pattern: TOKEN_PATTERN_V1, description: "The secret, shown once (Cache-Control: no-store)" },
      record: { $ref: "#" },
    }),
  },
  "x-scopes": [...SCOPES_V1],
  "x-agent-scopes": [...AGENT_SCOPES_V1],
  "x-token-days": { ...TOKEN_DAYS_V1 },
  "x-program-checks": checks("token"),
};

const orderLine = closed(["id", "product_id", "title", "quantity", "unit_price_minor", "total_minor"], {
  id: nonEmpty,
  product_id: ref("Entry id of the product (kind product)"),
  offer_id: ref("Entry id of the offer (kind offer) the line was bought at"),
  seller_id: ref("Entry id of the seller (kind seller)"),
  title: { ...nonEmpty, description: "Product title at checkout (snapshot)" },
  product_slug: str, license_type: ident, license_title: str,
  quantity: { type: "integer", minimum: 1 },
  unit_price_minor: amount("Unit price at checkout"),
  unit_discount_minor: amount("Discount per unit"),
  total_minor: money("quantity * (unit_price_minor - unit_discount_minor)"),
  tax_category: str,
  tax_rate_bp: { type: "integer", minimum: 0, maximum: 100000, description: "Tax rate in basis points (2000 = 20%)" },
  tax_mode: { enum: [...TAX_MODES_V1] },
  tax_minor: amount("Tax of the line"),
  sale_model: { enum: [...SALE_MODELS_V1], description: "principal: the shop sells; agent: the shop sells on behalf of the seller" },
  commission_minor: amount("Platform commission of the line"),
  support_months: { type: "integer", minimum: 0 },
});

const stamps = { version, created_at: time, updated_at: time };

export const order = {
  ...meta("order", "Order", "A checkout: the customer, the lines (snapshots of the offers) and the totals, in one currency. Not an entry: orders have their own lifecycle and are never edited as content."),
  ...closed(["id", "number", "status", "currency", "lines", "subtotal_minor", "discount_minor", "tax_minor", "total_minor", "tax_display", "version", "created_at", "updated_at"], {
    id: nonEmpty,
    number: { ...nonEmpty, description: "Human order number (unique), e.g. SE-2026-000123" },
    status: { enum: [...ORDER_STATUSES_V1] },
    currency,
    customer_id: ref("User id of the customer (user.schema.json)"),
    customer_email: { type: "string", "x-ui-hint": "email", "x-private": true, description: "Personal data; a guest checkout has an email and no customer_id" },
    storefront: str, region: str,
    customer_country: { type: "string", pattern: "^[A-Z]{2}$", description: "ISO 3166-1 alpha-2" },
    lines: { type: "array", minItems: 1, items: { $ref: "#/$defs/Line" } },
    subtotal_minor: money("Sum of the lines' total_minor"),
    discount_minor: amount("Order-level discount"),
    tax_minor: amount("Tax of the order"),
    total_minor: money("subtotal_minor - discount_minor (+ tax_minor when tax_display is exclusive)"),
    tax_display: { enum: [...TAX_DISPLAYS_V1] },
    idempotency_key: str, terms_version: str,
    paid_at: time, cancelled_at: time,
    cancel_reason: { enum: [...ORDER_CANCEL_REASONS_V1] },
    origin, metadata, ...stamps,
  }),
  $defs: { Line: orderLine },
  "x-program-checks": checks("order"),
};

export const payment = {
  ...meta("payment", "Payment", "One payment attempt of an order at a provider. The provider's raw payload stays in the platform."),
  ...closed(["id", "order_id", "provider", "method", "status", "amount_minor", "currency", "version", "created_at", "updated_at"], {
    id: nonEmpty, order_id: ref("Order id"),
    provider: ident, method: ident, provider_payment_id: str,
    status: { enum: [...PAYMENT_STATUSES_V1] },
    amount_minor: amount("Amount charged"), currency,
    attempt: { type: "integer", minimum: 1 },
    confirmation_url: { type: "string", format: "uri", description: "Where the customer confirms the payment (redirect flows)" },
    idempotency_key: str,
    ...stamps,
  }),
};

export const refund = {
  ...meta("refund", "Refund", "Money returned for a payment (full or partial)."),
  ...closed(["id", "payment_id", "order_id", "provider", "status", "reason", "amount_minor", "currency", "version", "created_at", "updated_at"], {
    id: nonEmpty, payment_id: ref("Payment id"), order_id: ref("Order id"),
    provider: ident, provider_refund_id: str,
    status: { enum: [...REFUND_STATUSES_V1] },
    reason: { enum: [...REFUND_REASONS_V1] },
    note: str,
    amount_minor: { ...amount("Amount returned"), minimum: 1 }, currency,
    requested_by: { type: "string", description: "User id of whoever asked (operator, customer)" },
    idempotency_key: str,
    ...stamps,
  }),
  "x-program-checks": checks("refund"),
};

export const entitlement = {
  ...meta("entitlement", "Entitlement", "What a paid order line gives the customer: a licence to download and get support for a digital product."),
  ...closed(["id", "customer_id", "order_id", "order_line_id", "product_id", "code", "status", "granted_at", "version", "created_at", "updated_at"], {
    id: nonEmpty, customer_id: ref("User id"), order_id: ref("Order id"), order_line_id: ref("Line id within the order"),
    product_id: ref("Entry id of the product"), offer_id: ref("Entry id of the offer"),
    license_type: ident,
    code: { ...nonEmpty, description: "Purchase code shown to the buyer (unique)" },
    status: { enum: [...ENTITLEMENT_STATUSES_V1] },
    support_until: time, granted_at: time,
    ...stamps,
  }),
};

/** The schemas in MANAGED_SCHEMAS_V1 order (file name -> schema). */
export const ALL_MANAGED_V1: Record<ManagedSchemaNameV1, Record<string, unknown>> = {
  media, "content-type": contentType, user, role, "api-token": apiToken, order, payment, refund, entitlement,
};

// The media id an entry or settings record names is a media.schema.json record; the revision snapshot is an entry.
export const MANAGED_REFS_V1 = { entry: schemaUrlV04("entry"), settings: schemaUrlV04("settings") };
