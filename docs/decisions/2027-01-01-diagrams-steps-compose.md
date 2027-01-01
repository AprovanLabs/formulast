# Diagrams, handles, steps, and composing

2027-01-01

Extends [Declared primitives for data, time, and views](2027-01-01-declared-kit-primitives.md).

## Decision

- Diagrams such as heatmaps, flows, layouts, and trees join `AnyChart`. A formula may declare up to four, each with its own `when`, and some draw grids.
- Declared `handles` and draggable layouts edit ordinary inputs. Custom views get `Canvas`, `Handle`, and `PaintGrid` for the rest.
- `steps` arranges a long form in stages.
- `compose` calls another formula, which the build inlines into the caller's program.

## Why

Planning, design, and finance formulas need pictures of structure and direct manipulation. Declared views keep that data available to agents. Longer calculators need stages, and some repeat a whole calculation that already exists.

## Consequences

- Every edit made on a diagram lands in an input, so the form, links, and agents can do the same. Handles work with the keyboard.
- Steps change only the form. Agents make one call.
- A composed formula shares its caller's sandbox, size limit, and work budget, so isolation and determinism are unchanged. The number of composed formulas and calls is bounded.
- Changing a formula rechecks those that compose it.
- Exported widgets fall back to lines or tables.
