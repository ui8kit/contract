# Vendored sources

`buildytech-mcp-tools-v0.3.0.json` is `contract/tools.json` of
[buildytech/mcp](https://github.com/buildytech/mcp) at commit
`baba47d55cbaf2b08f5eb6676744cc4c7596ff4f` (tag `v0.3.0`, contract 0.3.0: 37 tools, 16 scopes),
copied verbatim, and `contract.schema.json` is its `contract/contract.schema.json` at the same commit
(unchanged since `v0.1.0`; the schema of that file; `mcp-tools.schema.json` extends it with `source`
and `proposed`). buildytech/mcp stays the source of truth of the MCP tools; `scripts/api-v1.ts`
publishes it as `https://schema.buildy.tw/mcp-tools.json` with the proposed additions next to it.
Refresh by copying the file of a newer commit or tag, updating `MCP_SOURCE` / `MCP_VENDORED` in
`scripts/api-v1.ts` and running `bun run gen`.
