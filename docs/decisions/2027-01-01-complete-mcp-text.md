# Complete text in MCP results

2027-01-01. Extends [Four fixed MCP tools](2027-01-01-fixed-mcp-tools.md).

## Decision

Every successful MCP result has two text blocks: the bare result, then `{ meta }`.

## Why

Some clients show a model only the text. Keeping the bare result first preserves the shape Registry clients expect, and the second block adds what `structuredContent` holds.

## Consequences

Clients that join all text blocks and parse them as one JSON value will fail. Clients should read `structuredContent` or each block on its own.
