# Richer dependencies between fields

2027-01-01

Supersedes the limits in [Dependent fields as data](2027-01-01-dependent-fields.md). The decision to keep dependencies as plain data stands.

## Decision

`when` accepts comparisons, exclusions, alternatives, and conditions on outputs, and applies to table columns. An input behind `when` may be required while it applies. `follows` reads several inputs or a list of rules. When it switches between known units, the form converts the entered number. Links apply the same rules as the form.

## Why

Authors of several hundred formulas kept working around the same limits: they invented defaults for inputs that only matter in one mode, split fields that depended on two choices, and left entered numbers in the old unit after a switch. Hand-written links that changed a controlling input kept the first example's values for everything that followed it.

## Consequences

- Existing definitions mean what they meant. `When`, `Follows`, and `Specs.chart` keep their shapes.
- A required conditional input keeps its non-null type and reads as `null` when it doesn't apply. Typing it as nullable would make every author narrow it inside the branch where it is always present.
- An input that depends on an output costs a second run when its condition fails, and at most three more.
- Conversion and moved defaults happen only in the form and in links, through one function. `compute` and MCP calls take inputs as given.
- Links the site writes include any input needed to reopen the same values.
