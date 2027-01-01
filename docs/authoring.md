# Writing formulas

## Start

```sh
pnpm formulas new <category>/<slug>   # creates formulas/<category>/<slug>/formula.ts
pnpm formulas <slug>                  # runs every check on it
pnpm formulas run <slug> '{"a": 1}'   # tries your own inputs
pnpm dev                              # see it in the browser
```

Search `formulas/` first. If a formula already answers the question, improve that one.

The slug is the formula's permanent address (`/formulas/<slug>`) and, with the category, its tool name (`finance.loanPayment`). It must be unique across the catalog. Use the name people search for, in lowercase words joined by dashes, starting with a letter. Leave out "calculator".

## Folder contents

| File              | Purpose                                          |
| ----------------- | ------------------------------------------------ |
| `formula.ts`      | Required. `export default defineFormula({...})`. |
| `view.tsx`        | Optional custom results view.                    |
| `*.ts`            | Helpers for this formula.                        |
| `*.json`, `*.txt` | Reference data, imported directly.               |
| `*.test.ts`       | Optional unit tests.                             |
| `*.md`            | Optional notes, such as where data came from.    |

Code shared within a category goes in `formulas/<category>/_shared/`. A formula can't import from another formula or another category.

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
| `chart`             | Optional `{ type: 'line' \| 'bar', table, x, y: [...], title?, scale? }` over a table output, with 1 to 4 number columns in `y`. Line charts take `scale: 'fit'` to leave out zero or `scale: 'log'`.               |
| `headline`          | Optional. Which output leads when that varies. See [Fields that depend on others](#fields-that-depend-on-others).                                                                                                   |
| `solve`             | Optional `{ inputs: [...], count }` for "fill in any two" formulas.                                                                                                                                                 |
| `inputs`, `outputs` | Up to 32 and 16 fields. A single value in the first output becomes the headline. Outputs that are `null` or empty are hidden.                                                                                       |
| `compute`           | A pure, synchronous function from inputs to outputs.                                                                                                                                                                |
| `examples`          | 2 to 10 cases with expected outputs. The widget opens with the first.                                                                                                                                               |
| `refusals`          | Optional cases that must be refused: `{ inputs, message? }`.                                                                                                                                                        |

## Fields

Names are camelCase. An output can't reuse an input's name, and `id`, `of`, `class`, `key`, `ref`, and `children`, `constructor`, and `prototype` are reserved.

| Field               | Value            | Notes                                                                                                     |
| ------------------- | ---------------- | --------------------------------------------------------------------------------------------------------- |
| `f.number`          | number           | `unit`, `min`, `max`, `step`, `decimals`, `grouping`                                                      |
| `f.integer`         | number           | Whole numbers.                                                                                            |
| `f.money`           | number           | Shown as dollars with two decimals. For other currencies use `f.number` with a `unit`.                    |
| `f.percent`         | number           | **In points: 6 means 6%.** Passing 0.06 means 0.06%.                                                      |
| `f.text`            | string           | `maxLength` (default 2000, at most 10,000), `multiline`                                                   |
| `f.boolean`         | boolean          |                                                                                                           |
| `f.choice`          | string           | 2 to 60 `options`, such as `{ metric: 'Metric', imperial: 'Imperial' }`                                   |
| `f.date`            | string           | `YYYY-MM-DD`                                                                                              |
| `f.list`            | array            | `of` is a number, text, or date field. `min`/`max` bound the length.                                      |
| `f.table`           | array of records | `columns` holds up to 12 single-value fields. Three or more columns in an input table get the full width. |
| `f.optional(field)` | value or `null`  | For single values that may be absent.                                                                     |

Every field takes `label` (up to 48 characters) and `help` (up to 200). Inputs and their table columns take `default`. Top-level inputs also take `advanced` and `when`.

- **Every number input needs `min` and `max`**, including list items and table columns. Choose bounds that cover real use and keep the computation finite and fast. Number outputs take no bounds.
- An input without `default` is required. Give defaults to settings most people leave alone. Don't default the main quantity, or an agent that forgets it gets a plausible wrong answer.
- `advanced: true` folds an input under "More options" and needs a `default` or `f.optional`.
- `decimals` affects display only. Return full precision unless rounding is part of the method. It takes 0 to 12. Small percentages keep two significant digits.
- `grouping: false` drops thousands separators for codes and timestamps. Four-digit values in a field labelled "Year" already go without.
- Put units in `unit` (up to 16 characters). Use `f.percent` and `f.money` for `%` and `$`. Prefer SI, and offer a unit choice where many users expect imperial.
- Lists and tables, outputs included, hold at most 200 items unless `max` says otherwise (limit 1000). Set a lower `max` when work grows with length.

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

- `when` shows an input only while every named input has the given value. A list accepts any of its values and `null` means left out. The input needs a `default` or `f.optional`, and `compute` receives that whenever the condition fails, whatever the caller sent.
- `follows` changes `label`, `help`, `unit`, `min`, `max`, `step`, `decimals`, or `default` by the value of one choice or boolean input. It works on inputs, outputs, list items, and table columns. Cases you leave out keep the field as written. A case can set `default` only when the field has one. In the form, a value still at the old default moves to the new one.
- `headline` takes a map from the value of one input or output to the output that leads. Or give the name of a text or choice output whose value names the leading output; that output is hidden on the site. Without a match, the first output present leads. The leading result of the first example also previews the formula in lists when it is short.
- `solve: { inputs: ['a', 'b', 'c'], count: 2 }` marks optional inputs of which callers give exactly `count`. Typing into one more clears the one touched longest ago. `compute` must still refuse other counts.

Schemas for agents can't vary, so they carry the widest bounds and describe the cases in words. Give at least one example for each branch of `when` and `follows`; the checks try bounds in each.

## Refusing input

Bounds and types are checked before `compute` runs. For combinations that make no sense:

```ts
check(end >= start, 'The end must come after the start.', 'end');
refuse('No solution exists for these values.');
```

Write messages a person can act on. The optional field name puts the message beside that input.

## What compute may use

`compute` runs in a sandbox with no clock, randomness, network, or locale.

- Not available: `Date`, `Intl`, `Math.random`, `Promise`/`async`, `URL`, `TextEncoder`, `atob`/`btoa`, `structuredClone`, `crypto`, `console`, timers, `toLocaleString`, `localeCompare`, and every package except `formulast`. The full list is in `packages/kit/src/build/source.ts`.
- Available: ordinary JavaScript, including `Math`, `BigInt`, `Map`, `Set`, and typed arrays.
- If a result depends on today, take a date input. If it needs randomness, take a `seed` input and use `seeded(seed)`.
- Inputs are copies, so mutating them is harmless.

Helpers from `formulast`:

- Numbers: `round`, `clamp`, `sum`, `mean`, `median`, `quantile`, `variance`, `stdev`, `gcd`, `lcm`, `radians`, `degrees`, `steps`, `solve` (root finding, returns `null` when none), `seeded`.
- Dates: `parseDate`, `readDay`, `writeDay`, `dayNumber`, `fromDayNumber`, `addDays`, `addMonths`, `daysBetween`, `weekday` (0 is Monday), `dayOfYear`, `daysInMonth`, `isLeap`, `WEEKDAYS`, `MONTHS`.
- Other: `check`, `refuse`, `plural`, `formatNumber`, `formatValue`.

## Examples

Examples are both documentation and tests.

- Take expected values from an independent source: a textbook, a standard, a published worked example, or a separate calculation. Don't paste in whatever your code printed.
- Make the first example typical and realistic, since it fills the form.
- Cover different branches and edge cases in the rest.
- Each example stands alone. An input it leaves out takes its default, whatever the first example set.
- Give each a distinct `title` of up to 48 characters.
- Name only the outputs you verified. Table rows may be partial, but the number of rows must match. Input rows may leave out cells that are optional or have a default.
- `tolerance` is an absolute difference. Without it, numbers must match within one part in a million, but never tighter than 1e-9. Set a `tolerance` for expected values below about 0.001.

For properties that span many inputs, add `formula.test.ts`:

```ts
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('doubles', () => expect(run(formula, { a: 1 }).b).toBe(2));
it('refuses zero', () => expect(refusal(formula, { a: 0 })).toContain('above zero'));
```

## What the checks enforce

`pnpm formulas` and `pnpm check` fail a formula when:

- its definition breaks a rule above;
- an example gives a different result, or two runs differ;
- an example needs more than half the work budget (100 of 200 ticks, a few hundred thousand simple loop iterations);
- trying each input at its bounds (and zero), all bounds together, each choice, odd text, dates from 1900 to 2100, and empty or full lists crashes, returns a non-finite number, or exceeds the budget;
- the exported widget fails validation or disagrees;
- source exceeds 48 KiB, data 64 KiB, or the bundled program 100,000 characters.

A run gets 200 ticks and 16 MiB. Inputs are capped at 60,000 characters of JSON and outputs at 200,000. Keep loops bounded and avoid deep recursion.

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

Pieces: `Headline`, `Figures`, `Section`, `Note`, `Table`, `Chart`, `Shares`, and `Results`. `standard` holds the default rendering and `set(name, value)` changes an input. The caution is shown for you. Style with inline styles or SVG; separate CSS files aren't supported. Results sit on white, and the colors in `packages/kit/src/ui/tokens.css`, such as `var(--ink)` and `var(--brand)`, are available. Everything an agent needs must still be in the outputs.

`spec` arrives with `follows` already applied. Views sit beside the form on wide screens, so let them fit a column of about 500 pixels. Views run in an isolated frame without network, storage, or clipboard access. Look at a custom view in the browser at phone width before you finish.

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

| To see                            | Look at                                                    |
| --------------------------------- | ---------------------------------------------------------- |
| A simple ratio and shared helpers | `business/current-ratio`                                   |
| Optional inputs                   | `business/return-on-equity`                                |
| Charts and schedules              | `finance/loan-payment`, `finance/compound-interest`        |
| Dates                             | `datetime/business-days`                                   |
| Lists                             | `stats/descriptive-statistics`                             |
| Table input                       | `cooking/recipe-scaling`                                   |
| Parsing text                      | `computing/ipv4-subnet`, `computing/number-base-converter` |
| Custom views                      | `media/color-contrast`, `health/body-mass-index`           |
