# MCP

Formulast serves MCP over stateless streamable HTTP at `/mcp`, and over stdio with `node dist/mcp.mjs`. No sign-in is needed. Clients built on both the 1.x and 2.x MCP SDKs work.

## Tools

The server exposes four tools however large the catalog grows. They follow the shape used by [Aprovan Registry](https://github.com/AprovanLabs/registry).

| Tool           | Arguments                                                  | Returns                                                                   |
| -------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| `search_tools` | `query`, `provider?`, `limit?` (default 10, at most 50)    | `[{ name, summary, effect }]`, best match first                           |
| `tool_info`    | `tool_name`                                                | Description, `inputSchema`, `outputSchema`, examples, sources, and a link |
| `call_tool`    | `tool_name`, `arguments`                                   | The formula's outputs                                                     |
| `list_tools`   | `provider?`, `group_by?` (`provider`), `limit?`, `offset?` | Names, up to 5000 at a time                                               |

A formula's name is `<category>.<camelCaseSlug>`, such as `finance.loanPayment`. `provider` is the category. Every formula has `effect: "observation"`.

```json
{ "tool_name": "finance.loanPayment", "arguments": { "principal": 20000, "rate": 6, "years": 5 } }
```

Percentages are in points, so `rate: 6` means 6%. Durations are in seconds, times are `HH:MM`, date-times are `YYYY-MM-DDTHH:MM` without an offset, and time zones are IANA names such as `Europe/Paris`. Grids are `{ columns, rows, labels? }`. Unknown arguments are refused.

When an input applies only in some cases, or its unit, bounds, or default depend on another input, its `description` says so and the schema carries the widest bounds. That includes inputs required only in some cases. Inputs that don't apply are ignored. When a formula has a `solve` group or is arranged in steps, the schema's own `description` says so.

## Results

- A successful result is `{ data, meta }`, where `data` is what the table above lists.
- `structuredContent` holds that object, and the single text block in `content` holds the same object as JSON.
- `meta` holds the catalog version and, for lists and searches, `total` and any `nextOffset`. For `call_tool` it holds the engine, a link that opens the same inputs on the site, and where they apply `units` (by output, or `table.column`, with `s` for durations and the ISO code for money in a named currency), `headline` (the leading output), and `caution`.
- Failures set `isError` and carry `{ "error": { "code", "message", "status", "field"? } }`. Codes are `invalid_argument`, `not_found`, `unavailable`, and `internal`.

## Limits

Each client gets 120 requests a minute with bursts of 40. Beyond that the server answers HTTP 429 with `rate_limited` and `Retry-After`. Request bodies are capped at 512 KiB. Where several instances run, a limit in front of them may answer 429 with a body of its own. The four tools are fixed, so the server announces no changes to them.
