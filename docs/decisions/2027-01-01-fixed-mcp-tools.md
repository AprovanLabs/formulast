# Four fixed MCP tools

2027-01-01

## Decision

The MCP server exposes `list_tools`, `search_tools`, `tool_info`, and `call_tool`, following Aprovan Registry's conventions.

## Why

Hundreds of separate tools would crowd an agent's context. Matching Registry lets clients and gateways that know it use Formulast unchanged.

## Consequences

A first call takes a search and a lookup. The server is standalone and doesn't depend on Registry's packages.
