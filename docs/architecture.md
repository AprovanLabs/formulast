# Architecture

## One definition

A formula is a typed `defineFormula({...})` call in `formulas/<category>/<slug>/formula.ts`. Its field descriptions (`f.number`, `f.table`, …) drive the form, input validation, output checks, the JSON Schema agents read, and the exported widget.

## Build

`pnpm build` runs `packages/kit/src/build` over every formula:

1. **Discover** each folder. There is no index file to edit.
2. **Bundle** the formula with the parts of `formulast` it uses into one program. Imports outside the folder and its category's `_shared/` are refused, and code that can't run deterministically is rejected.
3. **Describe** it by reading its definition inside the sandbox.
4. **Export** a standalone widget module (`export const widget`, `export function compute`).
5. **Compile** frame code for formulas with `view.tsx`. All others share one frame.
6. **Check** the definition, examples, determinism, exported widget, and edge inputs.
7. **Write** `dist/catalog/`: `index.json`, `kit.json` (the runtime and styles every frame shares), and one file per formula.

## Running

`runFormula` in `packages/kit/src/runtime/run.ts` is the only way a formula runs. It uses `@aprovan/rules-sandbox`, a QuickJS engine with a fixed work budget and no clock, randomness, or I/O.

- In the browser, the sandbox runs in a Web Worker, so using a calculator costs the server nothing.
- On the server, a small pool of supervised workers answers MCP calls.

## Frames

Each widget is shown in an isolated frame built by `@aprovan/patchwork`. `formulaFrame` assembles frames and `FormulaFrame` mounts them. Frames come from a separate origin, have no network or storage, and may call two operations: `formula.run` and `formula.copy`. `bridgeFor` answers them.

Formulas without a custom view share a single frame, and `FormulaFrame` passes the definition in with the inputs. Browsers fetch that frame once and reuse it across formulas.

## Browsing

`SUBJECTS` in `runtime/categories.ts` groups categories. `runtime/curation.ts` holds the formulas featured on the home page and fills any gaps from the catalog itself. It also derives topic filters from the tags formulas in a category share, and the `preview` each index entry may carry: the leading result of the first example. The home page shows a widget in compact mode, which trims the inputs and results shown and uses the same frame.

## Server

`apps/server` is a plain `node:http` process with no database and no accounts.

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

Search runs over the index in memory, in the browser and on the server. Formulas load from disk on demand into a bounded cache.

## Limits

| Where                                   | Holds                                    |
| --------------------------------------- | ---------------------------------------- |
| `LIMITS` in `core/fields.ts`            | Counts of fields, items, and examples    |
| `RUN_LIMITS` in `runtime/run.ts`        | Work, memory, and sizes per run          |
| `SIZE` in `build/compile.ts`            | Source and data per formula              |
| `BRIDGE_LIMITS` in `runtime/bridge.ts`  | Messages between frame and host          |
| `BUDGET` in `apps/server/src/config.ts` | Server caches, queues, bodies, and rates |
