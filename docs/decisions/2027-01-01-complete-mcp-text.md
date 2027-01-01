# Complete text in MCP results

2027-01-01. Supersedes the claim in [Four fixed MCP tools](2027-01-01-fixed-mcp-tools.md) that Registry clients work unchanged. The four tools stay.

## Decision

Every successful MCP result is `{ data, meta }`. `structuredContent` holds it and one text block repeats it as JSON.

## Why

Some clients and gateways keep only the text, and many join the blocks and parse them as one JSON value. A single block with the whole result works for both, and it is what the MCP specification recommends alongside `structuredContent`. Registry reads `structuredContent` from upstream servers, or parses the text when there is exactly one block, so both paths give the same value. The envelope matches Registry's own HTTP results.

## Consequences

Clients that read the text find the result under `data`. Registry's MCP tools return the bare result there, so a client written for those needs to unwrap ours.
