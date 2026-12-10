// @ui8kit/contract: Codex v0.4 core (src/v04.ts, validate-v04.ts) + legacy v0.3 types, validation, snapshot loader, readers and the adapter pattern.
export * from "./codex.js";
export * from "./access.js";
export * from "./library.js";
export * from "./adapter.js";
export { validateSnapshot, validateTaxonomy, validateRevision, type Issue, type RawEntry, type ValidateOptions } from "./validate.js";
// Codex v0.4 core (current contract). Platform adapters are separate entry points, e.g. "@ui8kit/contract/adapters/wordpress".
export * from "./v04.js";
export { ISSUE_CODES_V04, WARNING_CODES_V04, type IssueCodeV04 } from "./codes-v04.js";
export { validateCollectionV04, checkEntryV04, checkTermV04, checkCommentV04, checkMenuV04, checkDictionaryV04, checkSettingsV04, KEYS_V04, E164_PATTERN, EMAIL_PATTERN, HANDLE_PATTERN, TIME_PATTERN, CLOSE_PATTERN, DATE_PATTERN, type IssueV04, type ValidateV04Options, type RecordFile, type CollectionV04 } from "./validate-v04.js";
// Canonical form and digest of an entry (codex-entry/v1), a full manifest (codex-manifest/v2), a term (codex-term/v1) and settings (codex-settings/v1), draft v0.4, docs/canonical.md.
export {
  canonicalize, digest, canonicalizeManifest, manifestDigest, canonicalizeTerm, termDigest, canonicalizeSettings, settingsDigest, sha256Hex, CanonicalError,
  CANONICAL_ENTRY_PROFILE, CANONICAL_MANIFEST_PROFILE, CANONICAL_TERM_PROFILE, CANONICAL_SETTINGS_PROFILE, CANONICAL_ERROR_CODES, MANIFEST_SHAPE, TERM_COMPUTED_FIELDS, type CanonicalErrorCode,
} from "./canonical.js";
// Record id rule (draft v0.4): ASCII id, `<kind>-<n>` for integer primary keys.
export { CODEX_ID_PATTERN, isCodexId, assertCodexId, codexIdForInt } from "./id.js";
// View profile view/v1: template / site-generator contexts as projections of Codex v0.4 records (schemas/view.schema.json).
export * from "./view-v1.js";
// Page spec profile page-spec/v1 + edit operations page-patch/v1: BuildY pages as Stock catalog blocks (schemas/page-spec.schema.json, schemas/page-patch.schema.json).
export * from "./page-spec-v1.js";
// Session profile buildy:v1: a portable BuildY session file (schemas/session.schema.json).
export * from "./session-v1.js";
// Session profile buildy:v2: the session file of the simple line (schemas/session-v2.schema.json).
export * from "./session-v2.js";
// Collection profile buildy-collection:v1: Stock screens and block variants handed to BuildY (schemas/collection.schema.json).
export * from "./collection-v1.js";
// Block contract profile block-contract/v1: one block of the simple line for a builder (schemas/block-contract.schema.json).
export * from "./block-contract-v1.js";
// Managed API records managed/v1: media, runtime content types, users, roles, API tokens and commerce (schemas/<name>.schema.json).
export * from "./managed-v1.js";
