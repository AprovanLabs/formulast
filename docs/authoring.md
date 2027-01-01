# Writing formulas

## Start

```sh
pnpm formulas new <category>/<slug>   # creates formulas/<category>/<slug>/formula.ts
pnpm formulas <slug>                  # runs every check on it
pnpm formulas run <slug> '{"a": 1}'   # tries your own inputs
pnpm dev                              # see it in the browser
```

Search `formulas/` first. If a formula already answers the question, improve that one.

The slug is the formula's permanent address (`/formulas/<slug>`) and, with the category, its tool name (`finance.loanPayment`). It must be unique across the catalog. Use the name people search for, in lowercase words joined by dashes, starting with a letter. Leave out "calculator". When a formula replaces one with another slug, add the old slug to `MOVED` in `packages/kit/src/runtime/curation.ts` so its links keep working.

## Folder contents

| File              | Purpose                                          |
| ----------------- | ------------------------------------------------ |
| `formula.ts`      | Required. `export default defineFormula({...})`. |
| `view.tsx`        | Optional custom results view.                    |
| `*.ts`            | Helpers for this formula.                        |
| `*.json`, `*.txt` | Reference data, imported directly.               |
| `*.test.ts`       | Optional unit tests.                             |
| `*.md`            | Optional notes, such as where data came from.    |

Code shared within a category goes in `formulas/<category>/_shared/`. A formula can't import another category's `_shared/`. To reuse another formula, [compose it](#composing-formulas). Helpers for every category are in the [shared libraries](#shared-libraries).

## Definition

| Property            | Rule                                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`             | Sentence case, up to 60 characters, such as "Compound interest". Titles can't end in "calculator".                                                                                                                  |
| `summary`           | One sentence of 20 to 140 characters ending with a period. Start with a verb, as in "Works out…".                                                                                                                   |
| `about`             | 60 to 900 characters in your own words: when to use it, what it assumes, and its limits.                                                                                                                            |
| `tags`              | 2 to 10 lowercase search terms and synonyms of up to 32 characters, closest first. Search also reads the labels of fields and options. Shared tags decide related formulas and the topic filters on category pages. |
| `equation`          | Optional. The math in plain Unicode text, one relation per line, up to 800 characters.                                                                                                                              |
| `sources`           | Optional `{ title, url? }` with an https URL. Cite the standard, paper, or agency behind any non-obvious method.                                                                                                    |
| `caution`           | Up to 240 characters shown under results. Add one for health, safety, legal, tax, and investing.                                                                                                                    |
| `chart`             | Optional chart or diagram over a table or grid output, or a list of up to four. See [Charts and views](#charts-and-views).                                                                                          |
| `headline`          | Optional. Which output leads when that varies. See [Fields that depend on others](#fields-that-depend-on-others).                                                                                                   |
| `solve`             | Optional `{ inputs: [...], count }` for "fill in any two" formulas.                                                                                                                                                 |
| `steps`             | Optional named stages of a long form. See [Steps](#steps).                                                                                                                                                          |
| `layout`            | Optional `'canvas'`, which puts the diagram first at full width with the form below.                                                                                                                                |
| `inputs`, `outputs` | Up to 32 and 16 fields. A single value in the first output becomes the headline. Outputs that are `null` or empty are hidden.                                                                                       |
| `compute`           | A pure, synchronous function from inputs to outputs.                                                                                                                                                                |
| `examples`          | 2 to 10 cases with expected outputs. The widget opens with the first.                                                                                                                                               |
| `refusals`          | Optional cases that must be refused: `{ inputs, message? }`.                                                                                                                                                        |
| `checks`, `probes`  | Optional properties every result must have, and extra inputs to try. See [Property checks](#property-checks).                                                                                                       |

## Fields

Names are camelCase. An output can't reuse an input's name, and `id`, `of`, `class`, `key`, `ref`, and `children`, `constructor`, and `prototype` are reserved.

| Field               | Value                        | Notes                                                                                                                  |
| ------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `f.number`          | number                       | `unit`, `min`, `max`, `step`, `decimals`, `grouping`, `si`, `convert`                                                  |
| `f.integer`         | number                       | Whole numbers.                                                                                                         |
| `f.money`           | number                       | Dollars with two decimals, or another ISO `currency` such as `EUR`. A `unit` such as `/kWh` follows the amount.        |
| `f.percent`         | number                       | **In points: 6 means 6%.** Passing 0.06 means 0.06%.                                                                   |
| `f.text`            | string                       | `maxLength` (default 2000, at most 10,000), `multiline`                                                                |
| `f.bulk`            | string                       | Long text, up to 50,000 characters, that can be opened from a file. `syntax`, `maxLength`                              |
| `f.code`            | string                       | Data or code with copy and download. `syntax`, `maxLength` (default 10,000, at most 50,000)                            |
| `f.boolean`         | boolean                      | `convert` when other fields' units follow it                                                                           |
| `f.choice`          | string                       | 2 to 200 `options`, such as `{ metric: 'Metric', imperial: 'Imperial' }`. `convert` when other fields' units follow it |
| `f.date`            | string                       | `YYYY-MM-DD`                                                                                                           |
| `f.time`            | string                       | `HH:MM` or `HH:MM:SS`                                                                                                  |
| `f.datetime`        | string                       | `YYYY-MM-DDTHH:MM`, without an offset                                                                                  |
| `f.duration`        | number                       | **In seconds.** `min`, `max`, and `unit` for bare typed numbers.                                                       |
| `f.seed`            | number                       | Input only. Defaults to 1 and has a Reroll button.                                                                     |
| `f.zone`            | string                       | An IANA time zone such as `Europe/Paris`                                                                               |
| `f.list`            | array                        | `of` is a number or string field, such as number, text, date, or time. `min`/`max` bound the length.                   |
| `f.table`           | array of records             | `columns` holds up to 12 single-value fields. Three or more columns in an input table get the full width.              |
| `f.grid`            | `{ columns, rows, labels? }` | Columns from the data, or a matrix. `of`, `min`, `max`, `minColumns`, `maxColumns`, `labels`, `square`                 |
| `f.json`            | any JSON                     | Nested data. `shape: 'object' \| 'array'`, `maxLength`                                                                 |
| `f.optional(field)` | value or `null`              | For single values that may be absent.                                                                                  |
| `f.hidden(field)`   | same                         | An output for agents and charts that the widget doesn't list.                                                          |

Every field takes `label` (up to 48 characters) and `help` (up to 200). Inputs and their table columns take `default`. Inputs and their table columns also take `when`, and top-level inputs take `advanced`. Help on a table column is listed under the table.

- **Every number input needs `min` and `max`**, including list items, table columns, and grid cells. Choose bounds that cover real use and keep the computation finite and fast. Number outputs take no bounds.
- An input without `default` is required. Give defaults to settings most people leave alone. Don't default the main quantity, or an agent that forgets it gets a plausible wrong answer.
- `advanced: true` folds an input under "More options" and needs a `default` or `f.optional`.
- `decimals` affects display only. Return full precision unless rounding is part of the method. It takes 0 to 12, on `f.money` too. Small percentages keep two significant digits.
- `grouping: false` drops thousands separators for codes and timestamps. Four-digit values in a field labelled "Year" already go without.
- `si: true` on a number output picks a fitting prefix, so 4700 Ω reads 4.7 kΩ. Agents still get the value in the declared unit.
- Put units in `unit` (up to 16 characters). Use `f.percent` and `f.money` for `%` and `$`. Prefer SI, and offer a unit choice where many users expect imperial.
- Lists, tables, and grid rows, outputs included, hold at most 200 items unless `max` says otherwise (limit 1000). Set a lower `max` when work grows with length.

## Time, seeds, and currencies

- **Times** are wall-clock values with no offset. `f.time` takes `HH:MM` and `f.datetime` takes `YYYY-MM-DDTHH:MM`, both optionally with `:SS`. Helpers in `formulast` do the arithmetic in seconds: `timeSeconds`, `writeTime` (wraps past midnight), `dateTimeSeconds`, `writeDateTime`, `addSeconds`, `secondsBetween`, and the constants `MINUTE`, `HOUR`, and `DAY`.
- **Durations** are always seconds, in `min`, `max`, `default`, examples, and over MCP. People type "1h 30m", "90 min", or "1:30". `unit` (`s`, `min`, `h`, or `d`, default `min`) only decides what a bare typed number means. With `unit: 's'`, "4:30" reads as minutes and seconds.
- The form adds **Today** or **Now** beside date and time inputs. The browser fills in the value, so `compute` stays free of any clock.
- **Seeds.** `seed: f.seed()` is a whole number from 0 to 999,999 with a Reroll button. Pass it to `random(seed)` from `formulast/lib/random`. Fix the number of trials so the worst case fits the budget.
- **Currencies.** `f.money({ currency: 'EUR' })` shows euros. To let people choose, add the input `currency: currencyInput()`, which sits under "More options", and put `follows: inCurrency()` on each money field, both from `formulast/lib/money`. Amounts are not converted.

## Long text and files

```ts
inputs: { source: f.bulk({ label: 'CSV', syntax: 'csv' }) },
outputs: {
  rows: f.integer({ label: 'Rows' }),
  cleaned: f.code({ label: 'Cleaned CSV', syntax: 'csv', maxLength: 50000 }),
},
```

- `f.bulk` is for long input and holds 50,000 characters. `f.code` holds 10,000 unless `maxLength` raises it, up to 50,000. Both are plain strings to `compute` and to agents.
- Inputs get a monospace editor and an **Open file** button. Outputs get a monospace block with their own copy and download buttons, and never become the headline. Table and grid outputs download as CSV and JSON outputs as `.json` without any extra work.
- Every CSV and TSV download, `f.code` included, puts `'` before text cells that a spreadsheet would run as a formula, such as `=1+1`. Numbers like `-5` or `-$1,200` stay as they are. The text shown and copied is unchanged. `writeCsv(rows, ',', { safe: true })` and `inertCell` from `formulast/lib/csv` do the same in your own code.
- `syntax` picks the file type: `text`, `csv`, `tsv`, `json`, `ics`, `svg`, `md`, `sql`, `xml`, `yaml`, `toml`, `css`, `diff`, `srt`, or `vtt`. `follows` can switch it for converters.
- An `svg` output is shown as a picture. Write a complete `<svg xmlns="http://www.w3.org/2000/svg" viewBox="…">` and style it with attributes. Downloads keep only plain drawing elements, so scripts, `<style>` blocks, links, images, and `foreignObject` are removed. Escape any text from inputs. `xml` downloads are passed through as written, so escape input text there too and never emit markup from it.
- `ics([{ title, start, end?, description?, location?, rrule?, uid? }], { name?, zone?, utc? })` from `formulast/lib/clock` writes calendar files. A date `start` makes an all-day event and `end` is exclusive. Each event's UID comes from the calendar's name and the event's contents; pass `uid` to keep one stable across edits. With `zone`, the file also describes that zone when the formula has an `f.zone` field or imports `formulast/lib/zones`. Other zone names, such as `Eastern Standard Time`, are written as given.
- The checks try every `f.bulk` and `f.code` input at full length, including the example text repeated. Make sure the output fits too: raise its `maxLength`, lower the input's, or refuse.
- Embedded widgets leave out the file buttons, and the page address stops carrying inputs once they pass 4000 characters.

## Grids and JSON

Use `f.grid` when the columns come from the data or when you need a matrix. Prefer `f.table` when the columns are fixed.

```ts
inputs: {
  scores: f.grid({
    label: 'Scores',
    of: f.number({ label: 'Score', min: 0, max: 10 }),
    labels: true,
    min: 2, max: 20, minColumns: 2, maxColumns: 10,
  }),
},
// { columns: ['Cost', 'Speed'], labels: ['A', 'B'], rows: [[3, 8], [6, 5]] }
```

- Without `of`, each cell is a number, text, a boolean, or `null`. With `of`, every cell has that type. Wrap it in `f.optional` to allow empty cells.
- `min` and `max` bound rows (default 200, at most 1000) and `minColumns` and `maxColumns` bound columns (default 24, at most 60). A grid holds at most 10,000 cells. `min` and `minColumns` apply to inputs only. `labels: true` requires one name per row and `square: true` keeps rows and columns equal.
- People can paste from a spreadsheet, edit the grid as text, or open a CSV file. Pasting also fills ordinary tables. When the cells don't fit, the form says so and takes none of them. Without `of`, a first row of only numbers counts as data and the columns are named `Column 1`, `Column 2`, and so on.
- `formulast/lib/csv` helps: `csvGrid(text)` (at most 50,000 cells) and `gridCsv(grid)` convert, `columnIndex(grid, name)` finds a column, `numbersIn(grid, i)` reads its numbers, `records` and `gridOf` move between grids and records, and `matrix(rows)` numbers the columns. `parseCsv` refuses text after a closing quote. It skips blank lines, except between the rows of a one-column table, where a blank line is an empty cell.

`f.json` carries any JSON value, including `null` at the top, so handle that in `compute`. `shape: 'object'` or `'array'` narrows it. Inputs hold 50,000 characters, outputs 150,000, and nesting stops at 16 levels. The key `__proto__` is refused. Agents pass objects directly. Check the structure yourself and refuse what you can't use. To inspect malformed JSON, take `f.bulk` text instead.

## Outputs for agents only

`f.hidden(field)` keeps an output out of the widget while agents and exported widgets still receive it. Use it for chart data, the position of a reference line, or detail only a program wants. Hidden outputs count toward the limit of 16, and at least one output or a chart must stay visible. A custom view still receives them, but can't offer them for download.

## Charts and views

`chart` draws one table or grid output, or takes a list of up to four views drawn in order. Agents get the same numbers from that output, so put everything meaningful in it. Every chart takes `type`, `table`, and optionally `title`, `when`, and `open`.

| `type`      | Takes                                                                        | Draws                                                                                                                           |
| ----------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `line`      | `x`, `y`, `group?`, `curve?`, `points?`                                      | Lines over numbers, dates, or categories. `group` splits rows into one line per group.                                          |
| `area`      | `x`, `y`, `curve?`, `stacked?`                                               | Filled lines.                                                                                                                   |
| `bar`       | `x`, `y`, `stacked?`                                                         | Grouped or stacked bars.                                                                                                        |
| `scatter`   | `x`, `y`, `group?`, `label?`, `size?`, `trend?`                              | Points over a number `x`. `group` colors them, `label` names them, `size` scales them, and `trend` is a column drawn as a line. |
| `band`      | `x`, `y`, `bands`, `curve?`, `points?`                                       | Up to three shaded `[low, high]` ranges under optional lines.                                                                   |
| `timeline`  | `label`, `start`, `end`, `lane?`, `group?`                                   | Spans of dates, times, date-times, or numbers.                                                                                  |
| `calendar`  | `date`, `label?`, `value?`, `group?`                                         | Days by month, shaded by `value` or colored by `group`.                                                                         |
| `heatmap`   | `x`, `y`, `value?`, `center?`, `range?`                                      | Cells shaded by value.                                                                                                          |
| `waterfall` | `x`, `y`, `total?`                                                           | A running total built from rises and falls.                                                                                     |
| `flow`      | `from`, `to`, `value`                                                        | Amounts moving between nodes, as a Sankey diagram.                                                                              |
| `network`   | `from`, `to`, `value?`, `group?`                                             | Nodes and directed links. Loops are allowed.                                                                                    |
| `treemap`   | `label`, `value`, `group?`                                                   | Rectangles sized by value, gathered by `group`.                                                                                 |
| `layout`    | `x`, `y`, `width`, `height`, `label?`, `group?`, `panel?`, `cut?`, `bounds?` | Rectangles placed to scale, such as a floor plan or a cutting sheet.                                                            |
| `box`       | `x`, `low`, `q1`, `median`, `q3`, `high`, `outliers?`                        | Distributions side by side.                                                                                                     |
| `venn`      | `sets`, `value`                                                              | Overlaps among two to four sets.                                                                                                |
| `tree`      | `label`, `parent`, `value?`, `edge?`, `group?`, `chosen?`                    | A hierarchy or decision tree.                                                                                                   |

```ts
chart: {
  type: 'band', table: 'path', x: 'year', y: ['median'],
  bands: [['p10', 'p90'], ['p25', 'p75']],
  lines: [{ y: 'goal', label: 'Goal' }],
},
```

- `when` shows a chart only while [conditions](#fields-that-depend-on-others) on inputs or outputs hold. Use it with a list of charts to switch views by mode.
- The table behind a chart is folded away. `open: true` keeps it open, and `f.hidden` leaves it out.
- People can point at or tap a part of most diagrams to read its values.

### Line, area, bar, scatter, and band

- `y` lists 1 to 4 number columns, or none on a band chart. A column with no values in a run is left out. `null` breaks a line, and a lone value between gaps is drawn as a dot. List the widest band first.
- `scale: 'fit'` leaves out zero and `scale: 'log'` spaces values by powers of ten. `xScale: 'log'` does the same along a number `x`. Neither applies to bars, and area charts take only `xScale`. Scatter charts fit their range by default.
- `xRange` and `yRange` fix the ends of an axis as `[low, high]`, except on bars.
- `lines` adds up to six dashed reference lines. `{ y: 70, label: 'High' }` is horizontal and `{ x: 'deadline' }` vertical on a number, date, or time axis. A name reads the position from an input or output of the same kind as the axis, and `null` hides the line. Bars and box plots take only `y` and timelines only `x`.
- `curve: 'step'` holds each value until the next. `points` draws up to two more columns as dots over the lines. `stacked` piles series on one another.
- A line chart with `group` takes one `y` column and a number `x`.

### Diagrams

- **Timeline.** A date `end` includes that day and a time `end` before `start` runs past midnight. `lane` puts several spans on one row. The first 60 lanes are drawn.
- **Calendar.** `date` may also be a date-time and values on one day add up. Give `value` or `group`. With `label` and at most three months, the entries are written out.
- **Heatmap.** Give `x`, `y`, and `value` for one cell per row, or `x` and a list in `y` for one row of cells per table row. `center` shades values below and above it in two colors, as for correlations around 0. `range` fixes the color scale. Cells show the field's `decimals` when they fit. The first 80 rows are drawn.
- **Waterfall.** `y` holds changes. Rows marked by the boolean `total` start at zero and take their own `y`, or the sum so far when `y` is `null`. Up to 60 rows are drawn.
- **Flow and network.** Each row links `from` to `to`. Flows must not loop; use a network when they do. Flows draw up to 300 links and networks up to 40 nodes.
- **Treemap.** Only positive values are drawn.
- **Layout.** `x` and `y` are the top left corner and `y` grows down. `bounds: [width, height]` sizes the area with numbers or names of inputs or outputs. `panel` splits rows into separate drawings, up to 12, and the boolean `cut` draws a rectangle dashed.
- **Box plot.** `outliers` is a text column of comma-separated numbers. Takes `scale` and `lines` and draws up to 40 rows.
- **Venn.** `sets` lists two to four boolean columns. Each row gives the value of the region inside exactly the sets marked true. A row with none is shown as "In none".
- **Tree.** `label` is unique per node and `parent` names another node, or is empty at the root. `edge` labels the branch into a node and the boolean `chosen` marks a path. Deep trees become an indented list on narrow screens. Up to 200 nodes are drawn.

### Charts over grids

When series come from the data, point `table` at a grid output and leave out the column names. `line`, `area`, `bar`, and `scatter` put the row labels, or else the first column, along the bottom and draw up to eight number columns. They take fixed `lines` only. `heatmap` shades every cell. `flow` and `network` read rows as sources and columns as targets.

### Handles

`handles` lets people drag points on a line, area, scatter, or band chart with a number `x`. The arrow keys work too.

```ts
chart: {
  type: 'line', table: 'curve', x: 't', y: ['level'], xRange: [0, 10], yRange: [0, 100],
  handles: [{ x: 'peak', y: 'height' }, { y: 'limit', at: 8 }, { rows: 'marks', x: 'at' }],
},
```

- `x` and `y` name number inputs. With `rows`, they name columns of that input table and each row gets a handle. Declare up to 12 handles.
- A handle with one axis follows the first line, or sits at `at`: a number, an input or output, or with `rows` a column of the chart's table.
- `step` sets rounding. Axes hold still during a drag. Fix `xRange` and `yRange` when the data itself moves with the handle.
- On a `layout`, `drag: 'items'` names an input table with the same `x` and `y` columns, and rectangle `i` moves row `i`. `resize: true` adds a corner handle for `width` and `height`.

Exported widgets show band and area charts as lines, scatter charts and diagrams as tables, and only the first chart. Charts over grids are left out.

## Fields that depend on others

These are plain data, so the form, validation, and the schema agents read all agree. Use them before reaching for a custom view.

```ts
inputs: {
  units: f.choice({ label: 'Units', options: { metric: 'Metric', us: 'US' }, default: 'metric' }),
  speed: f.number({
    label: 'Speed', unit: 'km/h', min: 10, max: 200, default: 90,
    follows: { units: { us: { unit: 'mph', max: 120, default: 60 } } },
  }),
  tolls: f.boolean({ label: 'Include tolls', default: false }),
  toll: f.money({ label: 'Toll', min: 0, max: 500, default: 5, when: { tolls: true } }),
},
outputs: {
  time: f.number({ label: 'Time', unit: 'h' }),
  cost: f.money({ label: 'Cost' }),
},
headline: { tolls: { true: 'cost' } },
```

### Conditions

- `when` shows an input, or a column of an input table, only while every named field has the given value. A list accepts any of its values and `null` means left out.
- A test compares: `{ above: 0, atMost: 10 }`. `above`, `atLeast`, `below`, and `atMost` work on numbers, dates, and times. `{ not: 'none' }` excludes a value or a list, and `{ not: null }` means given.
- A list of condition sets holds when any one does: `when: [{ kind: 'house' }, { area: { above: 150 } }]`.
- Whenever the condition fails, `compute` receives the default, or `null` for an optional input, whatever the caller sent.
- **Without a default, the input is required while it applies.** Otherwise `compute` receives `null`, or `[]` for a list or table. The type stays non-null, so read the value only inside the branch where it applies. Grids and JSON need a default. When the form reveals such an input, it fills it from an example that uses it, so give one. Links do the same for required inputs and leave optional ones blank. The form also fills a revealed optional input, unless the first example shows it blank in that same mode.
- A condition may name an output, as in `when: { eligible: true }`. The input then needs a default or `f.optional`. The formula runs once with the given value and, if the condition fails, again with the default. When that first run refuses, it is retried with the default, and the retry counts if the condition then fails. Keep the output independent of that input.

### Following other fields

- `follows` changes `label`, `help`, `unit`, `format`, `min`, `max`, `step`, `decimals`, `currency`, `syntax`, or `default` by the value of choice or boolean inputs. It works on inputs, outputs, list items, and table columns. Cases you leave out keep the field as written.
- With several inputs, changes apply in the order written and later ones win. For combinations and ranges give a list of rules: `follows: [{ when: { kind: 'house', fuel: 'pump' }, default: 70 }]`.
- Outputs may also follow other outputs.
- `format` switches a number between `'plain'`, `'money'`, and `'percent'`. `unit: ''` removes the unit.
- A case can set `default` only when the field has one. In the form, a value still at the old default moves to the new one, except after an edit among values that convert together (see below). A link that changes the controlling input and leaves this one out takes the new default.

### Converting units

When `follows` switches between two known units of the same quantity, the form converts the number already entered, in lists and tables too. `compute` and agents are unaffected.

While every number a switch converts is still at its default or where the form opened, each takes the new case's `default`, as in a link. Once a person has changed one of them, all of them convert, including those at their default, so related numbers keep agreeing.

**Either every field converts or none does.** If one field that follows the same input changes its unit, label, or format and can't convert, all the numbers stay as entered. That covers unknown units, changed labels, money and percent fields whose label changes, text, grid, and JSON fields whose label changes, and `f.integer` fields. Declare a `unit` on every input that depends on the choice, and settle the rest with `convert`.

The build also tries each switch on your examples. If a result moves by more than about 5%, or no number result can be compared, the form keeps the numbers for that input. This catches inputs that depend on the unit without declaring it.

- `convert: true` on the choice or boolean input that switches skips the trial, for formulas whose results legitimately differ between systems, such as ones that round to stock sizes. `convert: false` there keeps every number.
- `convert: false` on a field, or in one case, keeps that number and lets the others convert.
- `convert` in a case gives your own factor, or `[factor, offset]`, from the field's own unit: `convert: 12` turns 2 into 24. Use it for prices per unit and for units the kit doesn't know. A declared factor on any field that follows an input also skips the trial for that input.
- A converted value more than 1% outside the new bounds stays outside them, and the form shows the error.
- Temperatures convert with the offset between scales. `convert: 'difference'` on the field converts them as differences. Unmistakable labels such as "Temperature rise" or "Temperature difference" are treated that way already; declare it for any other wording. On an output, put it in the case.
- Gauge pressure (`psig`, `barg`) and apparent power (`VA`, `kVA`) convert only within their own kind.

### Headline and solving

- `headline` takes a map from the value of one input or output to the output that leads. Or give the name of a text or choice output whose value names the leading output; that output is hidden on the site. Without a match, the first output present leads. `headline: false` shows every result alike. The leading result of the first example also previews the formula in lists when it is short.
- `solve: { inputs: ['a', 'b', 'c'], count: 2 }` marks optional inputs of which callers give exactly `count`. Typing into one more clears the one touched longest ago. `compute` must still refuse other counts. `count` may vary by one choice or boolean input, as in `{ mode: { simple: 1, full: 2, manual: 0 } }`, where 0 turns the group off.

Schemas for agents can't vary, so they carry the widest bounds and describe the cases in words. Give at least one example for each branch of `when` and `follows`; the checks try bounds in each.

## Steps

`steps` splits a long form into 2 to 8 named stages shown one at a time. Results stay live throughout, and people can jump between stages or show them all.

```ts
steps: [
  { title: 'Home', help: 'Tell us about the space.', inputs: ['kind', 'area'] },
  { title: 'Heating', inputs: ['fuel', 'price'], outputs: ['need'] },
],
```

Each input belongs to at most one step, and inputs in none join the last. `outputs` lists single-value results to show beside that step's inputs. Steps with nothing to ask are skipped. Agents still call the formula once.

## Composing formulas

`compose` runs another formula inside `compute`, with its defaults, bounds, and refusals. Import its `formula.ts` from any category.

```ts
import { borrow, borrowOutput, compose } from 'formulast';
import loan from '../../finance/loan-payment/formula';

inputs: { principal: borrow(loan, 'principal'), years: borrow(loan, 'years', { default: 5 }) },
outputs: { payment: borrowOutput(loan, 'payment') },
compute: ({ principal, years }) => ({
  payment: compose(loan, { principal, years, rate: 6 }, { principal: 'principal', '*': 'years' }).payment,
}),
```

- Inputs left out take their defaults. The third argument places a refusal beside one of your inputs: a single name, or a map from the other formula's inputs with `'*'` for the rest.
- `borrow` and `borrowOutput` reuse a field. Overrides replace parts, and `undefined` removes one. Drop or adapt `when` and `follows` that name inputs you don't have.
- The other formula is bundled into yours without its description, examples, and checks, and counts toward your size and work limits. You may compose up to 8 formulas and make up to 2000 calls in a run. Formulas can't compose in a circle, and `_shared/` and `view.tsx` can't import them.
- A change to the other formula changes yours, so your examples are checked with it. For a small shared helper, prefer `_shared/` or a shared library.

## Refusing input

Bounds and types are checked before `compute` runs. For combinations that make no sense:

```ts
check(end >= start, 'The end must come after the start.', 'end');
refuse('No solution exists for these values.');
```

Write messages a person can act on. The optional field name puts the message beside that input.

## What compute may use

`compute` runs in a sandbox with no clock, randomness, network, or locale.

- Not available: `Date`, `Intl`, `Math.random`, `Promise`/`async`, `URL`, `TextEncoder`, `atob`/`btoa`, `structuredClone`, `crypto`, `console`, timers, `toLocaleString`, `localeCompare`, and every package except `formulast` and `formulast/lib/*`. The full list is in `packages/kit/src/build/source.ts`.
- Available: ordinary JavaScript, including `Math`, `BigInt`, `Map`, `Set`, and typed arrays.
- `Map` and `Set` lookups are about 35 times slower when the keys are strings of small whole numbers, such as `"0"` to `"999"`. In loops over user data, prefix such keys (`'k' + key`), use numbers as keys, or keep the value on the item itself. `Object.create(null)` doesn't slow down.
- If a result depends on today, take a date input. If it needs randomness, take an `f.seed()` input and use `seeded(seed)` or `random(seed)`.
- Inputs are copies, so mutating them is harmless.

Helpers from `formulast`:

- Numbers: `round`, `clamp`, `sum`, `mean`, `median`, `quantile`, `variance`, `stdev`, `gcd`, `lcm`, `radians`, `degrees`, `steps`, `solve` (root finding, returns `null` when none), `seeded`.
- Dates: `parseDate`, `readDay`, `writeDay`, `dayNumber`, `fromDayNumber`, `addDays`, `addMonths`, `daysBetween`, `weekday` (0 is Monday), `dayOfYear`, `daysInMonth`, `isLeap`, `WEEKDAYS`, `MONTHS`.
- Clocks: `readTime`, `timeSeconds`, `writeTime`, `readDateTime`, `dateTimeSeconds`, `writeDateTime`, `addSeconds`, `secondsBetween`, `readDuration`, `writeDuration`, `MINUTE`, `HOUR`, `DAY`.
- Other: `check`, `refuse`, `plural`, `formatNumber`, `formatValue`.

## Shared libraries

Helpers useful in more than one category live in `packages/kit/src/lib`. Import them as `formulast/lib/<name>`. Only what you use is bundled. Check here before writing a helper in `_shared/`.

| Library  | Holds                                                                                                                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bytes`  | `utf8`, `fromUtf8`, `parseHex`, `toHex`, `toBase64`, `fromBase64`                                                                                                                                                                                                   |
| `csv`    | `parseCsv`, `writeCsv`, `inertCell`, `sniff`, `readCell`, `csvGrid`, `gridCsv`, `columnIndex`, `numbersIn`, `records`, `gridOf`, `matrix`                                                                                                                           |
| `clock`  | Everything on clocks in `formulast`, plus `parseTime`, `time12`, `hms`, `isoDuration`, `splitDateTime`, `joinDateTime`, `dateAt`, `shiftMonths`, `calendarSpan`, `weekdayOf`, `nthWeekday`, `addWorkdays`, `mergeSpans`, `subtractSpans`, `intersectSpans`, `ics`   |
| `zones`  | `offsetAt`, `abbrAt`, `isSummerTime`, `toUtc`, `toLocal`, `convertZone`, `transitions`, `offsetText`, `zoneName`, `zoneNames`, `TZ_SOURCE`, `TZ_YEARS`                                                                                                              |
| `random` | `random(seed)` with `next`, `uniform`, `int`, `chance`, `normal`, `lognormal`, `triangular`, `exponential`, `pick`, `shuffle`, `sample`, `weighted`                                                                                                                 |
| `stats`  | `normCdf`, `normInv`, `normPdf`, `normBetween`, `tCdf`, `tInv`, `chi2Cdf`, `chi2Inv`, `fCdf`, `fInv`, their upper tails (`…Sf`, `…Isf`), `binomPmf`, `binomTails`, `poissonPmf`, `poissonTails`, `discreteQuantile`, `lgamma`, `lchoose`, `gammaTails`, `betaTails` |
| `money`  | `payment`, `remaining`, `annuity`, `sinking`, `growth`, `impliedRate`, `npv`, `irr`, `irrs`, `allocate`, `clean`, `moneyText`, `currencyInput`, `inCurrency`                                                                                                        |
| `units`  | `convert`, `parseUnit`, `unitNamed`, `spinOf`, `spinPower`, `spinFactor`, `systemInput`, `measure`, `toMetric`, `fromMetric`, and constants such as `FOOT` and `POUND`                                                                                              |
| `geo`    | `distance`, `bearing`, `destination`, `along`, `rhumb`, `crossTrack`, `compass`, `dms`, `wrap360`, `wrap180`                                                                                                                                                        |
| `expr`   | `calc`, `parse`, `fnOf`, `budget`, `relation`, `linear`, `notepad`, `print`, `showQuantity`, `inUnit`, `unitOf`                                                                                                                                                     |
| `layout` | `squarify`, `overlap`, `unionArea`, `pack`, `cycles`, `sankey`, `treeLayout`, `networkLayout`, `waterfall`                                                                                                                                                          |

Each helper is commented in its source. Conventions:

- `random`: `int(lo, hi)` includes both ends, `triangular(lo, mode, hi)` puts the mode in the middle, and `weighted(weights)` returns an index.
- `stats`: `binomTails(k, n, p)` and `poissonTails(k, mean)` return `[P(X ≤ k), P(X > k)]`. `discreteQuantile(cdf, p, lo, hi)` searches for the smallest k.
- `money`: rates are fractions per period, as in `payment(principal, r, n)`. In `npv(r, flows)` and `irr(flows)` the first flow happens now. `allocate(total, weights)` splits to the cent.
- `geo`: points are `{ lat, lon }` in degrees and distances are meters.
- `clock`: spans are `{ start, end }` numbers, and `weekdayOf(dayNumber)` counts from Monday as 0.
- `layout`: rectangles are `{ x, y, w, h }`. `pack(items, width, height, { gap, turn })` fills sheets and returns `{ placed, left, sheets }`.
- Many helpers take a last `field` argument that places their refusal beside that input.
- `expr`, `zones`, and `units` each add roughly 12,000 to 18,000 characters to the bundled program.

To switch between metric and US units, name the input `units`. Bounds and defaults convert for you, and so do numbers people have entered:

```ts
import { fromMetric, measure, systemInput, toMetric } from 'formulast/lib/units';

inputs: { units: systemInput(), height: measure('Height', 'm', 'ft', { min: 0, max: 100, default: 10 }) },
outputs: { drop: measure('Drop', 'm', 'ft') },
compute: ({ units, height }) => ({
  drop: fromMetric(toMetric(height, units, 'm', 'ft') / 2, units, 'm', 'ft'),
}),
```

For a difference between temperatures, pass `{ convert: 'difference' }` to `measure` and as a fifth argument to `toMetric` and `fromMetric`. Labels such as "Temperature rise" imply it in `measure`, but `toMetric` and `fromMetric` always need it. `systemInput('metric', { convert: true })` and `systemInput('metric', { convert: false })` decide conversion as described under "Converting units".

### Time zones

`f.zone` holds an IANA name such as `Europe/Paris` and gives people a searchable picker. The rules come from the IANA database and cover 2025 through 2035. Other years are refused. Cite `TZ_SOURCE` in `sources`. `zoneName` accepts every IANA name, including older ones such as `US/Hawaii` and fixed offsets such as `Etc/GMT+5` (five hours behind UTC). `zoneNames` lists UTC and the zones tied to places.

```ts
import { toLocal, toUtc, TZ_SOURCE } from 'formulast/lib/zones';

const { utc, kind } = toUtc(departure, from, 'departure'); // kind: 'exact' | 'gap' | 'overlap'
const arrival = toLocal(utc + flight, to); // flight in seconds
```

Instants and offsets are in seconds, counted from 1970 UTC for instants. `transitions(zone, year)` lists `{ utc, before, after }`. A time skipped when clocks go forward moves forward, and a repeated time takes the earlier instant.

### Expressions

`formulast/lib/expr` evaluates math that people type. It never runs code and refuses mistakes with a readable message.

```ts
import { budget, calc, fnOf, parse, showQuantity } from 'formulast/lib/expr';

calc('price * (1 - off)', { price, off }, { field: 'rule' });
const g = fnOf('sin(x) / x', 'x', { field: 'curve' }); // may return NaN or Infinity
showQuantity(parse('3 ft * 20 in to m²', { units: true, variables: [] }).quantity()); // '0.46452 m^2'
```

- Supported: `+ - * / ^`, implicit multiplication (`2x`), `!` for factorials, percentages (`200 + 10%`, `15% of 80`), `%` between two values for remainders (`10 % 3`, `a % (b + 1)`, `a % -3`), comparisons (chained, so `0 < x < 2` means `0 < x and x < 2`), `and`, `or`, `not`, `c ? a : b`, `if(c, a, b)`, the constants `pi`, `e`, and `tau`, and the usual functions (`FUNCTIONS` lists them). `log` is base 10, `log(x, b)` takes a base, and `ln` is natural.
- Options: `field`, `variables` (allowed names), `functions` (your own, as `{ twice: { args: [1, 1], fn: (x) => 2 * x } }`), `units`, `degrees`, `logic: false`, and `budget`.
- With `units: true`, write `5 km in miles`, `60 mph to km/h`, `5 ft 3 in`, or `$20/h`. Mixing unlike units is refused. `evaluate` then returns SI base units and `quantity` keeps the unit. Names that look like units are read as units unless listed in `variables`.
- An amount and its units stay together: `100 km / 50 km/h` is 2 hours, `2 * 1 h 30 min` is 3 hours, `1/3 cup` is a third of a cup, and `4200 J/kg·K` divides by both kg and K. Two exceptions: `1/20 ms to Hz` divides one by 20 ms because only that fits the target, and `10 km/h·h` multiplies by hours because they match the divisor. Groups of units may take exponents, as in `10 m/(s)^2`. Write `$20` or `20 $`.
- Temperatures compare and combine on one scale, so `20 °C > 50 °F` holds and `max(20 °C, 50 °F)` is 20 °C. Subtracting two temperatures in °C or °F gives a difference, so `30 °C - 20 °C to °F` is 18 °F, and adding one to another treats the second as a difference. A temperature compared or combined with a difference counts as one too: `(30 °C - 20 °C) > 5 °C` holds. Kelvin beside °C or °F is a difference, so `20 °C - 10 K` is 10 °C, while `300 K - 10 K` stays 290 K.
- `rpm` is an angular speed of 2π/60 rad/s, so torque times rpm gives power. It converts to `Hz` at one cycle per turn, also inside compound units such as `W/Hz`. `1 / 60 rpm` is the period of one turn, and a plain rate such as `1/(1 s)` counts cycles when converted to `rpm`. `2*pi*50 Hz` is read as an angular frequency. Code that evaluates the syntax tree itself can pass `spinPower` of the unit as the third argument of `spinFactor`.
- With `degrees: true`, bare numbers are degrees and angles with units keep theirs, also when mixed: `30 deg + asin(0.5)` is 60 deg.
- `relation` splits `x^2 = 4` or `3x + y <= 10` into `{ op, left, right }`, `linear(expr)` returns `{ constant, terms }` and refuses any expression whose variables pass through anything but sums, scaling, `sum`, and `avg`. `notepad(text)` evaluates up to 500 lines with `name = …`, `prev`, `total`, and `#` comments. `parse(src).ast` exposes the tree.
- An expression is at most 2000 characters and 16 levels deep. Each parsed expression gets 50,000 evaluation steps, about half a run, and then refuses. Costlier work, such as units, `median`, and each line of a notepad, uses more steps. Share one `budget()` across several expressions and keep simulations to a few thousand samples.

## Examples

Examples are both documentation and tests.

- Take expected values from an independent source: a textbook, a standard, a published worked example, or a separate calculation. Don't paste in whatever your code printed.
- Make the first example typical and realistic, since it fills the form.
- Cover different branches and edge cases in the rest.
- Each example stands alone. An input it leaves out takes its default, whatever the first example set.
- Give each a distinct `title` of up to 48 characters.
- Name only the outputs you verified. Table rows, grids, and JSON objects may be partial, but the number of rows must match. Input rows may leave out cells that are optional or have a default.
- `tolerance` is an absolute difference. Without it, numbers must match within one part in a million, but never tighter than 1e-9. Set a `tolerance` for expected values below about 0.001.

For properties that span many inputs, add `formula.test.ts`:

```ts
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('doubles', () => expect(run(formula, { a: 1 }).b).toBe(2));
it('refuses zero', () => expect(refusal(formula, { a: 0 })).toContain('above zero'));
```

## Property checks

When several answers are equally right, as in solvers, draws, and simulations, declare what every result must satisfy:

```ts
checks: {
  'Everyone gets one gift': (o, i) => new Set(o.pairs.map((p) => p.to)).size === i.names.length,
  'Within budget': (o, i) => o.cost <= i.limit || `cost ${o.cost} is over the limit`,
},
probes: [{ names: worstCase }],
examples: [{ title: 'Team of six', inputs: { names: six }, outputs: {} }],
```

- Give up to 10 named checks. Each returns `true`, or `false` or a message when broken. They run on every example, every edge case, and every call to `run` in `formula.test.ts`. They don't run for users.
- With checks, an example may expect `{}`. Still pin down an exact answer where one exists.
- `probes` adds up to 10 extra input sets, laid over the first example, for worst cases the generated edges miss. Each must compute or be refused.

## What the checks enforce

`pnpm formulas` and `pnpm check` fail a formula when:

- its definition breaks a rule above;
- an example gives a different result, or two runs differ;
- an example needs more than half the work budget (100 of 200 ticks, a few hundred thousand simple loop iterations);
- trying each input at its bounds (and zero), all bounds together, each choice, odd text, full-length `f.bulk` and `f.code` text, dates from 1900 to 2100, distant time zones, odd JSON, empty or full lists and grids, and your `probes` crashes, returns a non-finite number, or exceeds the budget;
- a declared check fails, or an example's flow loops or its tree names a missing parent;
- the exported widget fails validation or disagrees;
- source exceeds 48 KiB, data 64 KiB, or the bundled program 100,000 characters.

A run gets 200 ticks and 16 MiB. Inputs are capped at 160,000 characters of JSON and outputs at 200,000. Keep loops bounded and avoid deep recursion.

## Custom views

Most formulas need only the standard view and a `chart`. Don't add a view just to hide empty outputs, change units, or move the headline. Add `view.tsx` when a picture explains the result better. It replaces the results area and leaves the form alone.

```tsx
import { Headline, type ViewProps } from 'formulast/ui';

export default function View({ outputs, standard }: ViewProps) {
  return (
    <>
      <Headline label="Result" value={outputs.result} />
      {standard}
    </>
  );
}
```

Pieces: `Headline`, `Figures`, `Section`, `Note`, `Table`, `GridTable`, `Code`, `Chart`, `Shares`, and `Results`. `standard` holds the default rendering, `set(name, value)` changes an input, and `update({ a, b })` changes several at once. `live` holds the inputs as they stand now, ahead of `inputs` while a run is under way. The caution is shown for you. Style with inline styles or SVG; separate CSS files aren't supported. Results sit on white, and the colors in `packages/kit/src/ui/tokens.css`, such as `var(--ink)` and `var(--brand)`, are available. Everything an agent needs must still be in the outputs.

`spec` arrives with `follows` already applied. Views sit beside the form on wide screens, so let them fit a column of about 500 pixels. Views run in an isolated frame without network, storage, clipboard, or file access. Return an `f.code` output and include `standard` to offer a download. Look at a custom view in the browser at phone width before you finish.

### Interactive diagrams

Try [handles](#handles) on a declared chart first. For anything else, draw in a `Canvas` and add `layout: 'canvas'` to the definition so the diagram leads.

```tsx
import { Canvas, Handle, PALETTE, type ViewProps } from 'formulast/ui';

export default function View({ live, standard }: ViewProps) {
  return (
    <>
      <Canvas label="Control point" x={[0, 10]} y={[0, 10]} equal grid={1}>
        {(c) => (
          <>
            <path
              d={c.path([
                [0, 0],
                [live.px, live.py],
              ])}
              stroke={PALETTE[0]}
              strokeWidth={2}
            />
            <Handle bind={{ x: 'px', y: 'py' }} label="Control point" />
          </>
        )}
      </Canvas>
      {standard}
    </>
  );
}
```

- `Canvas` fills the width and maps your `x` and `y` ranges to pixels. `y` grows upward unless `down`. `equal` keeps one scale, and `height`, `pad`, and `grid` adjust the frame. The frame, also available from `useFrame()`, has `x`, `y`, `xAt`, `yAt`, `sx`, `sy`, `path`, `width`, `height`, and `box`.
- `Handle` is a point people drag or move with the arrow keys. `bind` ties it to number inputs and respects their bounds and `step`. Otherwise give `x`, `y`, and `onMove`, with `axis`, `xRange`, `yRange`, and `step` as needed. Pass your own SVG as children, and `shape` when the whole shape is what people grab.
- `PaintGrid` lets people paint cells with one of several `brushes`. `cells` holds one value per cell, row by row, with `null` for empty.
- `PALETTE` holds the series colors and `inkOn(color)` picks readable text for one. `useLive()` gives nested components `live` and `update`.
- Draw moving parts from `live` so they keep up with the pointer. Keep every edited value in an ordinary input, so the form and agents can set it too.

## Content rules

- Write original text. Don't copy descriptions from other sites or encyclopedias.
- Use reference data that is factual or openly licensed, and cite it.
- Prefer methods that don't expire. Where rates change yearly, such as tax brackets, take them as inputs with a dated example.
- Leave out weapons and explosives, synthesis or dosing of drugs, self-harm, and pathogens.

## Categories

The site and MCP list a category once it holds a formula.

| Folder          | Category                         |
| --------------- | -------------------------------- |
| `everyday`      | Everyday math                    |
| `units`         | Unit conversion                  |
| `datetime`      | Dates and time                   |
| `finance`       | Personal finance                 |
| `investing`     | Investing                        |
| `housing`       | Housing and real estate          |
| `business`      | Business and accounting          |
| `tax`           | Tax and payroll                  |
| `math`          | Algebra and arithmetic           |
| `geometry`      | Geometry and trigonometry        |
| `stats`         | Statistics and probability       |
| `physics`       | Physics                          |
| `chemistry`     | Chemistry                        |
| `electronics`   | Electronics and electrical       |
| `engineering`   | Mechanical and civil engineering |
| `construction`  | Home and construction            |
| `computing`     | Computing and networking         |
| `ai`            | AI and machine learning          |
| `health`        | Health and fitness               |
| `cooking`       | Cooking and food                 |
| `garden`        | Garden, outdoors, and pets       |
| `travel`        | Travel and automotive            |
| `earth`         | Earth, weather, and astronomy    |
| `media`         | Photo, audio, video, and design  |
| `games`         | Games, sports, and hobbies       |
| `text`          | Text and encoding                |
| `logistics`     | Freight and logistics            |
| `retail`        | Retail and e-commerce            |
| `manufacturing` | Manufacturing and quality        |
| `projects`      | Project management               |
| `workforce`     | Workforce and safety             |
| `hospitality`   | Hospitality and events           |
| `farming`       | Farming and livestock            |
| `forestry`      | Forestry and trees               |
| `biology`       | Ecology and genetics             |
| `sewing`        | Sewing, quilting, and fiber      |
| `woodworking`   | Woodworking                      |
| `crafts`        | Studio crafts and making         |
| `publishing`    | Print and publishing             |
| `aviation`      | Aviation and spaceflight         |
| `marine`        | Boating, sailing, and diving     |
| `radio`         | Radio and RF                     |
| `music`         | Music                            |
| `acoustics`     | Acoustics and sound systems      |
| `fabrication`   | Machining and metal fabrication  |
| `economics`     | Economics                        |
| `insurance`     | Insurance and risk               |
| `society`       | Elections and demography         |
| `data`          | Data and tables                  |
| `planning`      | Scheduling and planning          |

## Reference formulas

| To see                                  | Look at                                                    |
| --------------------------------------- | ---------------------------------------------------------- |
| A simple ratio and shared helpers       | `business/current-ratio`                                   |
| Optional inputs                         | `business/return-on-equity`                                |
| Charts and schedules                    | `finance/loan-payment`, `finance/compound-interest`        |
| Dates                                   | `datetime/business-days`                                   |
| Lists                                   | `stats/descriptive-statistics`                             |
| Table input                             | `cooking/recipe-scaling`                                   |
| Parsing text                            | `computing/ipv4-subnet`, `computing/number-base-converter` |
| Custom views                            | `media/color-contrast`, `health/body-mass-index`           |
| Grids, clocks, seeds, and newer views   | `packages/kit/fixtures/kit/`                               |
| Diagrams, handles, steps, and composing | `packages/kit/fixtures/kit/`                               |
