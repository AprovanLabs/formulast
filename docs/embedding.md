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

- Numbers, text, choices, and dates are written as is.
- Booleans are `true` or `false`.
- Lists and tables are URL-encoded JSON.
- An empty value clears an optional input.

Values that don't fit are ignored.

## Widget files

`/api/formulas/<slug>/widget` downloads a standalone module in the Aprovan Docs widget format, with `export const widget` and a pure `export function compute(inputs)`. It has no imports and carries the same checks as the original. Custom views aren't included.
