# Generated widget modules

2027-01-01

## Decision

The build generates an Aprovan Docs widget module from each formula and checks that it validates and gives the same results. `@aprovan/docs` is used only at build time.

## Why

That standard has no imports, units, or expected results, and its compute step depends on a host. Owning the contract lets Formulast stay self-contained while remaining usable by hosts of that standard.

## Consequences

Field counts and sizes follow the standard's limits. Custom views are not exported.
