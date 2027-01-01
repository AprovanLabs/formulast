# Strict reading and guarded output in kit helpers

2027-01-01

## Decision

Kit helpers refuse input they would otherwise misread, and the host guards every spreadsheet download.

- `linear` decides from the syntax tree. Chained comparisons expand to `and`, so every reader of the tree agrees. Unit expressions keep an amount and its units together and compare temperatures on one scale.
- `parseCsv` refuses text after a closing quote and keeps blank lines inside a one-column table as empty cells.
- The form refuses a paste or file that holds more cells than fit.
- CSV and TSV written by authors get the same guard against spreadsheet formulas as tables and grids.
- `ics` derives event IDs from the calendar's name and the event's contents.
- Costlier expression work uses more of the step budget, and `notepad` and `csvGrid` have limits of their own.

## Why

Each of these used to produce a plausible result from input it had misread or cut short, or a file that misbehaves in another program. A refusal or a stricter reading is easier to trust.

## Consequences

- Authors who relied on the looser reading see refusals. Workarounds for the old behavior keep working.
- `rpm` is 2π/60 rad/s, as NIST defines it, so torque times rpm gives power. `convert` and the expression evaluator bridge hertz and angular speed at one cycle per turn. Code that evaluates the syntax tree itself needs the same bridge, which `spinOf` and `spinFactor` provide.
- A calendar file describes its zone only when the formula already carries the zone rules, which keeps other programs small.
- `xml` downloads pass through as written. Authored XML has no fixed shape that could be cleaned safely.
