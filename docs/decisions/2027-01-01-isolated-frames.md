# Isolated frames on a separate origin

2027-01-01

## Decision

Widgets render in `@aprovan/patchwork` isolated frames served from their own origin. A frame asks its host to run the formula and may do nothing else outside itself.

## Why

It is the widget model other Aprovan hosts use, and it keeps formula views apart from the pages that show them as the catalog grows.

## Consequences

Deployments need a second origin. Embeds load a host page, `/embed/<slug>`, because a frame needs a host. Each frame carries its own copy of the runtime, so pages mount few at a time.
