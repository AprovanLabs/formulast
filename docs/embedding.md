# Embedding

Each formula page has an **Embed** tab that produces a snippet with the current inputs.

```html
<div data-formulast="loan-payment" data-title="Loan payment" data-inputs="principal=250000&amp;rate=5.5"></div>
<script src="https://YOUR-HOST/embed.js" async></script>
```

`embed.js` adds an iframe and fits its height to the content. Load it once per page. After adding elements later, call `window.formulast.mount()`.

## Plain iframe

`/embed/<slug>` works as an iframe source on its own. It posts `{ type: 'formulast:height', height }` to its parent.

## Preset inputs

Pass inputs in the query string. `/formulas/<slug>` accepts the same.

- Numbers, text, choices, dates, times, and time zones are written as is. Durations are in seconds.
- Booleans are `true` or `false`.
- Lists, tables, grids, and JSON values are URL-encoded JSON.
- An empty value clears an optional input.

Inputs left out come from the first example. When a link changes an input that others depend on, those others take their defaults for the new case or convert to its units, as if the change were made in the form. A value the link gives always wins.

Values that don't fit are ignored. Embedded widgets leave out the copy, download, and open file buttons.

## Widget files

`/api/formulas/<slug>/widget` downloads a standalone module in the Aprovan Docs widget format, with `export const widget` and a pure `export function compute(inputs)`. It has no imports and carries the same checks as the original. Custom views, steps, and handles aren't included. Grids travel as objects with `columns` and `rows`. Only the first chart is kept. Band and area charts fall back to line charts, scatter charts, timelines, calendars, and diagrams to tables, and charts over grids are left out.
