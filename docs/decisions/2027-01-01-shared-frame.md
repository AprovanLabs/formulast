# One shared frame for standard widgets

2027-01-01. Extends [Isolated frames on a separate origin](2027-01-01-isolated-frames.md).

## Decision

Every formula without `view.tsx` is shown in the same frame. The host passes the definition in through the frame's inputs. Formulas with a custom view keep a frame of their own.

## Why

Each frame carries a full copy of the runtime, about 120 KB compressed. Most formulas differ only in their definition, so one frame lets the browser reuse that copy from page to page and spares the build a compile per formula.

## Consequences

A frame address no longer identifies one formula. The host still decides which program runs, so the frame gains no access. The definition travels with every update to the frame.
