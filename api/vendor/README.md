# Vendored sources

`buildytech-mcp-tools-v0.1.0.json` is `contract/tools.json` of
[buildytech/mcp](https://github.com/buildytech/mcp) at tag `v0.1.0`
(commit `7af5c877a63ffd29677c7ea2ae89e342beb86033`; unchanged at `v0.2.0`), copied verbatim, and `contract.schema.json` is its `contract/contract.schema.json` at the same tag
(the schema of that file; `mcp-tools.schema.json` extends it with `source` and `proposed`).
buildytech/mcp stays the source of truth of the MCP tools; `scripts/api-v1.ts` publishes it as
`https://schema.buildy.tw/mcp-tools.json` with the proposed additions next to it. Refresh by copying
the file of a newer tag and running `bun run gen`.
