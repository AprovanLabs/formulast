# Declared primitives for data, time, and views

2027-01-01

## Decision

New capabilities are declared on the definition: field kinds for times, zones, grids, and JSON, `syntax` on text for files, further `chart` types and reference lines over a table output, `hidden` outputs, and `checks` the build runs. Helpers shared across categories live in `packages/kit/src/lib`. Files move through the host, which the frame asks by field name.

## Why

The next several hundred formulas cover data handling, scheduling, simulation, and solvers. Without shared primitives each would parse its own text, carry its own copy of common math, or need a custom view that agents can't use. Declared data keeps one definition behind the form, MCP, and exported widgets, and leaves the four MCP tools as they are.

## Consequences

- Every view reads a table output, so agents get the same numbers. Later views join `AnyChart`.
- The clock and fresh seeds enter only through the form, as ordinary inputs. `compute` stays deterministic.
- Time zone rules are bundled for a fixed span of years, so every runtime agrees. `scripts/zones.mjs` regenerates them.
- A frame can't choose a file's name, type, or contents. Embedded widgets offer no files.
- Exported widgets map grids and JSON to plain schema types and fall back to lines or tables for newer views.
- Limits on input size grew to fit bulk text. The build tries bulk inputs at full length.
