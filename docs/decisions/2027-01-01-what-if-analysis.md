# What-if analysis over repeated runs

2027-01-01. Extends [Four fixed MCP tools](2027-01-01-fixed-mcp-tools.md).

## Decision

One engine in `packages/kit/src/runtime/whatif/` compares scenarios, sweeps inputs, seeks goals, and runs batches for every formula, by calling `runFormula` repeatedly. The formula page and an optional `what_if` argument on `call_tool` share it.

Each request has one budget, counted in runs and in work granted. The sandbox doesn't report what a run used, so each run gets an allowance that rises only when needed and is charged in full. When the budget runs out, the result holds what finished and says why it stopped.

Goal seek reports `found`, `none`, `jump`, or `limit` as an ordinary result. `found` means the result is within one part in ten million of the target, or within the caller's tolerance. Only a target of zero gets an allowance, taken from the output's movement near the answer.

Over MCP each run equals a single call with the merged inputs. Only the page moves inputs that depend on a varied one, in all four kinds of analysis and by the rules of the form ([Richer dependencies](2027-01-01-richer-dependencies.md)): new defaults, converted units, and revealed inputs. Values a row or sweep gives are kept as given, so the page offers no two-way sweep in which one axis changes the unit or meaning of the other. Conditions and units that read outputs are judged by each run's own outputs. Results measured differently get no difference, goal seek skips runs measured differently from the starting one, and units that vary between runs travel with each run.

## Why

These questions apply across the catalog, and the field descriptions already say enough to answer them. An optional argument keeps the four tools fixed. Counting work granted keeps results deterministic. Finding no answer, or an output that steps over the target, is a fact about the formula that callers need in detail. A tolerance tied to the target keeps one enormous sample from making a wrong answer look close. Keeping shared inputs over MCP means a caller never gets a result computed from an input they didn't send.

## Consequences

Heavy formulas get fewer runs per request, about a dozen at the full allowance. A run that needs a larger allowance runs more than once. Goal seek samples, so it can miss a narrow peak. On the site the analysis sits outside the frame, so embedded widgets don't carry it.
