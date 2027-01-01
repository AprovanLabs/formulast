# MCP

Formulast serves MCP over stateless streamable HTTP at `/mcp`, and over stdio with `node dist/mcp.mjs`. No sign-in is needed. Clients built on both the 1.x and 2.x MCP SDKs work.

## Tools

The server exposes four tools however large the catalog grows. They follow the shape used by [Aprovan Registry](https://github.com/AprovanLabs/registry).

| Tool           | Arguments                                                  | Returns                                                                   |
| -------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| `search_tools` | `query`, `provider?`, `limit?` (default 10, at most 50)    | `[{ name, summary, effect }]`, best match first                           |
| `tool_info`    | `tool_name`                                                | Description, `inputSchema`, `outputSchema`, examples, sources, and a link |
| `call_tool`    | `tool_name`, `arguments`, `what_if?`                       | The formula's outputs, or a what-if analysis                              |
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

## What-if analysis

`what_if` on `call_tool` runs one formula many times in a single call. `arguments` holds the inputs every run shares, and each scenario, sweep value, or row replaces some of them. Each run is the same as a single call with those inputs merged. Inputs given in `arguments` stay as given, and inputs left out take their defaults for that run.

```json
{
  "tool_name": "finance.loanPayment",
  "arguments": { "principal": 300000, "rate": 6, "years": 30 },
  "what_if": { "type": "seek", "input": "principal", "output": "payment", "target": 1500 }
}
```

| `type`    | Fields                                                                        | `data`                                                                                                        |
| --------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `compare` | `scenarios`: 2 to 5 of `{ name?, arguments }`; `outputs?`                     | `differs` (inputs that vary) and `scenarios` with `name`, `inputs`, `outputs`, `change`, `percent`, `changed` |
| `sweep`   | `vary`: 1 or 2 of `{ input, from?, to?, steps?, step?, values? }`; `outputs?` | `vary` with the values used, and `rows` of `{ inputs, outputs }`                                              |
| `seek`    | `input`, `target`, `output?`, `from?`, `to?`, `tolerance?`                    | `status`, `message`, `input`, `output`, `target`, `range`, and the fields below                               |
| `batch`   | `rows`: up to 100 objects of inputs; `outputs?`                               | `rows` in the same order, `succeeded`, `failed`                                                               |

- **Compare** measures each later scenario against the first. `change` is the difference for numbers, dates (in days), and times (in seconds), `percent` is that difference relative to the first value, and `changed` lists every output that differs. `unlike` lists outputs left without a `change` because the two scenarios measure them differently, such as miles and meters or a price per square foot and per square meter.
- **Sweep** varies one input, or two for every combination. Without a range it picks one around the current value, with 11 values (5 each for two inputs). `step` sets the distance between values, in days for dates and seconds for times. Choices and booleans try all their values, and `values` lists exact ones. A sweep returns only the leading output of the run nearest the shared inputs unless `outputs` names more.
- **Dependent inputs.** An input with conditions can be varied or adjusted when it applies. Conditions on outputs are judged by running the shared inputs first, which counts as a run. In a sweep of two inputs, one that applies only at some values of the other is accepted. `differs` in a comparison leaves out inputs that turn out not to apply.
- **Batch** and the other types report a failed run in its place as `{ error, field? }` and carry on.
- `meta.units` holds the units every run shares. When a unit differs between runs, including a unit that follows another output, each row or scenario carries its own `units`.
- `meta.runs` counts the runs made. For a successful seek, `meta.url` opens the answer on the site.

### Goal seek

Goal seek adjusts one number, date, or time input until an output of one of those kinds reaches `target`. `output` defaults to the leading number that has a value for these inputs. The search widens outward from the current value and returns the nearest answer, looking past jumps and resets such as the turn of a year. `from` and `to` limit it, and either may be given alone. A narrow range with both ends is sampled evenly. When the output's unit or format can change, the target is read in that of the starting run, and runs measured differently are skipped.

`tolerance` is how far from the target still counts, in the output's units (days for dates, seconds for times). It must be above 0 when the input and output are both continuous numbers. By default dates and times must match exactly and numbers to one part in ten million of the target. For a target of zero, a small allowance based on how much the output moves near the answer applies instead.

Every outcome is a successful call. Read `status`:

| `status` | Meaning                                                                                             | Fields                                                                                            |
| -------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `found`  | A value gives the target.                                                                           | `value`, `result`, `outputs`, and `others` when the target is also crossed elsewhere              |
| `jump`   | The output steps over the target between neighbouring values, as with whole-number inputs or tiers. | `jump: { before, after }` and `closest`, each `{ value, result }`                                 |
| `none`   | No value tried gives the target.                                                                    | `reason` (`out_of_reach`, `between`, `flat`, or `no_result`), `closest`, `reached: { low, high }` |
| `limit`  | The work limit ran out first. Try a narrower range.                                                 | `closest`, `reached`                                                                              |

`message` says the same in a sentence. The reason `between` means results lie on both sides of the target but the stretch between them has no result, or the tolerance is finer than the output can be computed. The search samples the range, so it can miss a narrow peak between samples.

### Work limits

One request makes at most 100 runs and spends at most 3,000 units of work. Each run costs 20 plus its allowance of 10, 50, or 200 ticks, so 100 light runs fit and about a dozen of the heaviest. Results are capped at 400,000 characters of JSON. Repeated inputs run once.

Asking for more than 100 runs is refused. When the work or size runs out partway, compare, sweep, and batch return what they finished with `stopped: { after, of, reason, message }`, where `reason` is `work` or `size`. Limits count work, never time, so the same request always gives the same result. The server handles four what-if requests at once and answers `unavailable` beyond that or when its workers are busy.

## Limits

Send one message per request. Batches, a JSON array of messages, are refused with HTTP 400. Use `what_if` to run a formula many times.

Requests are charged by cost. One unit covers 25 ms of work or 16 KiB sent and received, whichever is more. Only the request's own work counts, so a call costs about the same whether the server is busy or idle. Every request costs at least 1 unit, a `what_if` request at least 5, and none more than 120. The server charges the full cost when a request ends, so a costly one can delay the next. Answers are compressed for clients that accept gzip, which lowers their cost.

By default each client gets 120 units a minute with bursts of 60, and all clients together get 600 a minute. A deployment may set other rates. Beyond either the server answers HTTP 429 with `rate_limited` and `Retry-After`. Where several instances run, a limit in front of them may answer 429 with a body of its own. The four tools are fixed, so the server announces no changes to them.

Each client runs up to 4 requests at once. Up to 64 more wait their turn for as long as 10 seconds, and each is checked against the budget when its turn comes. Requests that can't wait get 429.

Request bodies are capped at 512 KiB. Outside a tool's `arguments`, a message holds at most 32 KiB and nests at most 32 levels. Validation reports the first problem it finds, and error messages are cut at 4,000 characters.
