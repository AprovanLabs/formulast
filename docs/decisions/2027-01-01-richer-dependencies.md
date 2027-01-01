# Richer dependencies between fields

2027-01-01

Supersedes the limits in [Dependent fields as data](2027-01-01-dependent-fields.md). The decision to keep dependencies as plain data stands.

## Decision

`when` accepts comparisons, exclusions, alternatives, and conditions on outputs, and applies to table columns. An input behind `when` may be required while it applies. `follows` reads several inputs or a list of rules. When it switches between known units, the form converts the entered numbers, all of them or none. Links apply the same rules as the form, except that they leave revealed optional inputs blank.

## Why

Authors of several hundred formulas kept working around the same limits: they invented defaults for inputs that only matter in one mode, split fields that depended on two choices, and left entered numbers in the old unit after a switch. Hand-written links that changed a controlling input kept the first example's values for everything that followed it.

## Consequences

- Existing definitions mean what they meant. `When`, `Follows`, and `Specs.chart` keep their shapes.
- A required conditional input keeps its non-null type and reads as `null` when it doesn't apply. Typing it as nullable would make every author narrow it inside the branch where it is always present.
- An input that depends on an output costs a second run when its condition fails or the first run refuses, and at most three more.
- Conversion and moved defaults happen only in the form and in links, through one function. `compute` and MCP calls take inputs as given.
- Conversion is decided for the whole switch. Many existing formulas keep a related input, such as a price per unit, in the chosen unit without declaring it, and converting only the rest gives plausible wrong results. Because some of those inputs have no `follows` at all, the build also tries each conversion on the examples and turns it off when results change. Authors can override that with `convert` on the switching input.
- A revealed optional input stays blank when the form opened with it blank in that same mode, since blank often means automatic there. Only required inputs borrow a value converted from another unit.
- An untouched form moves to the declared defaults on a switch, as links and `compute` do, which keeps the regional defaults authors chose. Once a person has changed one of the numbers a switch converts, the form converts all of them, since mixing rounded defaults with converted values breaks inputs that have to agree. A change is judged from the values, so it survives a reload.
- Links the site writes include any input needed to reopen the same values. Older links omit blank inputs, so a link never fills an optional input it leaves out.
