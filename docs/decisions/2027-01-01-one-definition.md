# One typed definition per formula

2027-01-01

## Decision

Each formula is a `defineFormula` call in its own folder, found automatically. The form, validation, JSON Schema, and exported widget all come from it.

## Why

Hundreds of formulas will be written in parallel. A typed contract catches mistakes early, generated forms keep the catalog consistent, and having no shared index avoids merge conflicts. Custom views stay optional.

## Consequences

Fields are limited to a fixed set of kinds. Authors describe results as data and can't rely on a view to compute them.
