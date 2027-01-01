# Architecture

## One definition

A formula is a typed `defineFormula({...})` call in `formulas/<category>/<slug>/formula.ts`. Its field descriptions (`f.number`, `f.table`, …) drive the form, input validation, output checks, the JSON Schema agents read, and the exported widget.

## Build

`pnpm build` runs `packages/kit/src/build` over every formula:

1. **Discover** each folder. There is no index file to edit.
2. **Bundle** the formula with the parts of `formulast` it uses into one program. Imports outside the folder, its category's `_shared/`, the shared libraries in `packages/kit/src/lib`, and other formulas' `formula.ts` are refused, and code that can't run deterministically is rejected. A formula that composes another carries a copy of it without its description, examples, and checks.
3. **Describe** it by reading its definition inside the sandbox.
4. **Export** a standalone widget module (`export const widget`, `export function compute`).
5. **Compile** frame code for formulas with `view.tsx`. All others share one frame.
6. **Check** the definition, examples, determinism, exported widget, edge inputs, and any declared `checks`. Checks compile into a separate program that only the build runs.
7. **Write** `dist/catalog/`: `index.json`, `kit.json` (the runtime and styles every frame shares), and one file per formula.

## Running

`runFormula` in `packages/kit/src/runtime/run.ts` is the only way a formula runs. It uses `@aprovan/rules-sandbox`, a QuickJS engine with a fixed work budget and no clock, randomness, or I/O.

- In the browser, the sandbox runs in a Web Worker, so using a calculator costs the server nothing.
- On the server, a small pool of supervised workers answers MCP calls.

`runtime/follow.ts` decides how dependent inputs move when one they depend on changes, including unit conversion in `runtime/convert.ts`, which converts every field a switch touches or none. `build/trials.ts` tries those conversions on the examples and marks inputs whose results would change. The form, links (`linkInputs` in `runtime/query.ts`), and what-if analysis on the page share it. `compute` and MCP calls take inputs as given.

## What-if analysis

`whatIf` in `packages/kit/src/runtime/whatif/` (`formulast/whatif`) runs one formula many times to compare scenarios, sweep inputs, seek a goal, or run a batch. It works from the field descriptions alone, so every formula gets it without changes. Each run goes through `runFormula`.

`meter.ts` holds one budget for the whole request. The sandbox doesn't report what a run used, so runs get a rising allowance and are charged all of it. That keeps where a request stops the same everywhere. `scale.ts` puts numbers, dates, and times on a number line, and `seek.ts` searches it. `measure.ts` tells whether two results are measured alike and can be subtracted.

The formula page shows the analysis in `apps/web/src/whatif/`, below the frame and loaded on first use. It reuses the widget's inputs and chart inside a shadow root and runs on the page's worker. `apps/server/src/whatif.ts` offers the same analysis as `what_if` on `call_tool`. The page lets inputs that depend on a varied one move as they do in the form, conversion included (`whatif/follow.ts`), and doesn't offer two axes where one changes the other's unit or meaning. The server keeps shared inputs as given. Both judge conditions and units that read outputs by each run's outputs.

## Frames

Each widget is shown in an isolated frame built by `@aprovan/patchwork`. `formulaFrame` assembles frames and `FormulaFrame` mounts them. Frames come from a separate origin, have no network or storage, and may call four operations: `formula.run`, `formula.copy`, `formula.save`, and `formula.open`. `bridgeFor` answers them.

For `save` and `open` the frame sends only a field name. The host builds the download from the last result it computed, with the name and media type fixed by the declared field (`runtime/files.ts`), or opens a file picker and returns text within that field's limit. `apps/web/src/files.ts` acts only right after a click inside that frame and strips SVG down to plain drawing elements. Embedded and compact widgets have neither operation.

Formulas without a custom view share a single frame, and `FormulaFrame` passes the definition in with the inputs. Browsers fetch that frame once and reuse it across formulas.

## Browsing

`SUBJECTS` in `runtime/categories.ts` groups categories. Categories without formulas stay out of the site and MCP. `runtime/curation.ts` holds the formulas featured on the home page and fills any gaps from the catalog itself. It also derives topic filters from the tags formulas in a category share, and the `preview` each index entry may carry: the leading result of the first example. The home page shows a widget in compact mode, which trims the inputs and results shown and uses the same frame.

## Server

`apps/server` is a plain `node:http` process with no database and no accounts. It knows no host: settings in `config.ts` cover each one, and files for hosts live in `deploy/`. See [deploying](deploy.md).

| Route                                                        | Serves                               |
| ------------------------------------------------------------ | ------------------------------------ |
| `/`, `/formulas`, `/c/:category`, `/formulas/:id`, `/agents` | The site                             |
| `/embed/:id`                                                 | A widget alone, for other sites      |
| `/api/catalog`                                               | The search index                     |
| `/api/formulas/:id`                                          | One formula's definition and program |
| `/api/formulas/:id/widget`                                   | The exported widget module           |
| `/mcp`                                                       | MCP over streamable HTTP             |
| `/health`                                                    | Liveness                             |
| `/f/:hash`                                                   | Frames, on the frame origin only     |

`limit.ts` charges each MCP request by the time it worked and the bytes it moved, against a limit per client and one budget for all clients, and lets each client run a few requests at once. `pool.ts` queues calls itself and gives each worker one at a time, so it can report how long each ran. `http.ts` refuses batched messages and reads each answer whole, so the cost is known and the answer can be compressed.

`validate.ts` holds the one JSON Schema validator, which stops at the first problem, and bounds error messages and the part of a message outside a tool's arguments. `fitting` in `runtime/query.ts` leaves out inputs of the wrong outline or size wherever inputs are kept outside a run, such as in links and what-if results.

`MOVED` in `runtime/curation.ts` maps former formula addresses to their replacements, and the server redirects them. With `CDN_MAX_AGE` set, pages and catalog data carry `s-maxage` so a CDN can keep them.

Search runs over the index in memory, in the browser and on the server. Formulas load from disk on demand into a bounded cache.

## Limits

| Where                                   | Holds                                                                                                      |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `LIMITS` in `core/fields.ts`            | Counts of fields, items, examples, views, and composed calls, and work in expressions and what-if requests |
| `RUN_LIMITS` in `runtime/run.ts`        | Work, memory, and sizes per run                                                                            |
| `SIZE` in `build/compile.ts`            | Source and data per formula                                                                                |
| `BRIDGE_LIMITS` in `runtime/bridge.ts`  | Messages between frame and host                                                                            |
| `BUDGET` in `apps/server/src/config.ts` | Server caches, queues, bodies, and rates                                                                   |
