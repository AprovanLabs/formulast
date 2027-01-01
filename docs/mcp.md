# MCP

Formulast serves MCP over stateless streamable HTTP at `/mcp`, and over stdio with `node dist/mcp.mjs`. No sign-in is needed. Clients built on both the 1.x and 2.x MCP SDKs work.

## Tools

The server exposes four tools however large the catalog grows. They follow the shape used by [Aprovan Registry](https://github.com/AprovanLabs/registry).

| Tool           | Arguments                                                  | Returns                                                                   |
| -------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| `search_tools` | `query`, `provider?`, `limit?` (default 10, at most 50)    | `[{ name, summary, effect }]`, best match first                           |
| `tool_info`    | `tool_name`                                                | Description, `inputSchema`, `outputSchema`, examples, sources, and a link |
| `call_tool`    | `tool_name`, `arguments`                                   | The formula's outputs                                                     |
| `list_tools`   | `provider?`, `group_by?` (`provider`), `limit?`, `offset?` | Names, up to 500 at a time                                                |

A formula's name is `<category>.<camelCaseSlug>`, such as `finance.loanPayment`. `provider` is the category. Every formula has `effect: "observation"`.

```json
{ "tool_name": "finance.loanPayment", "arguments": { "principal": 20000, "rate": 6, "years": 5 } }
```

Percentages are in points, so `rate: 6` means 6%. Unknown arguments are refused.

## Results

- `content[0].text` is the bare result as JSON.
- `structuredContent` is `{ data, meta }`. `meta` holds the catalog version and, for `call_tool`, the engine and a link that opens the same inputs on the site.
- When a formula carries a caution or a list has another page, a second text block holds `{ meta }`.
- Failures set `isError` and carry `{ "error": { "code", "message", "status", "field"? } }`. Codes are `invalid_argument`, `not_found`, `unavailable`, and `internal`.

## Limits

Each client gets 120 requests a minute with bursts of 40. Beyond that the server answers HTTP 429 with `rate_limited` and `Retry-After`. Request bodies are capped at 128 KiB.
