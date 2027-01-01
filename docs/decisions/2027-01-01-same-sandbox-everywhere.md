# The same sandbox everywhere

2027-01-01

## Decision

Every evaluation, in checks, in the browser, and on the server, runs in `@aprovan/rules-sandbox` under the same limits.

## Why

One engine gives identical results in every place, and a work budget measured in ticks fails the same way on every machine. Running in the browser keeps the server small.

## Consequences

Formulas can't read the clock or draw randomness, so dates and seeds are inputs. Examples must fit in half the budget. The first calculation in a browser loads a WebAssembly engine.
