# One yellow for every subject

2027-01-01.

## Decision

Page headers, subject panels, icon tiles, and result previews on the site share the brand yellows in `packages/kit/src/ui/tokens.css`: `--sun-wash` for large and quiet surfaces and `--sun` for stronger ones. Links and labels that sit with them use `--brand`. This replaces the separate color each subject used to have.

## Why

The per-subject colors were only decoration. One yellow ties every page to the logo and to the headline result inside widgets.

## Consequences

Subjects are told apart by their names and icons alone, and a new subject needs no colors. Colors that carry meaning, such as gains, losses, and chart series, are unchanged.
