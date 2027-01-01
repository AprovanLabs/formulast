# Formulast

A catalog of formulas. One definition per formula drives the widget, the MCP tool, and the exported module. `README.md` explains how to run it and `docs/architecture.md` how it fits together.

## Commands

Node 24 and pnpm 9 (`corepack enable`).

- `pnpm check`: lint, types, unit tests, formula checks, and build. Works offline. Run before every push.
- `pnpm formulas <filter>`: check only matching formulas. `pnpm formulas new <category>/<slug>` starts one.
- `pnpm format`: fix formatting.
- `pnpm e2e`: Playwright against `dist/`, after `pnpm build`. `E2E_ONLY=a,b` narrows the per-formula tests.
- `pnpm dev`: site on 5173.

## Layout

- `formulas/<category>/<slug>/formula.ts`: one formula. Found automatically, so adding one needs no edits elsewhere.
- `packages/kit/src/core`: what formulas import from `formulast`.
- `packages/kit/src/ui`: the widget and pieces for custom views (`formulast/ui`).
- `packages/kit/src/runtime`: catalog, search, schemas, and running, shared by browser and server.
- `packages/kit/src/build`: discovery, compiling, checks, and export.
- `apps/server`: static site, frames, and MCP. `apps/web`: the site.
- `vendor/`: pinned tarballs of packages that aren't on npm.

## Rules

- Follow `docs/authoring.md` when writing formulas. A formula change touches only its own folder, or its category's `_shared/`.
- One implementation of each idea. Extend a shared primitive before adding a second path. Delete replaced code in the same change.
- Run formula code only through `runFormula`. Assemble frames only in `formulaFrame` and mount them only in `FormulaFrame`.
- Never weaken a check in `packages/kit/src/build/check.ts` to get one formula through.
- Tests outside `e2e/` must not assume which formulas exist or how many. Use `packages/kit/fixtures`.
- Limits live in `LIMITS`, `RUN_LIMITS`, `SIZE`, and `BUDGET`. Bound every cache, queue, and body.
- The interface uses the colors and type in `packages/kit/src/ui/tokens.css`. No color-fade gradients, glows, or two-tone headlines, and no names of underlying libraries in the interface.
- Hand-picked formulas for the site live in `packages/kit/src/runtime/curation.ts`. Every category belongs to a subject in `categories.ts`.
- Record lasting decisions in `docs/decisions/YYYY-MM-DD-<slug>.md`. To change course, add a record that supersedes the old one.
- When vendored code changes, update `THIRD_PARTY_NOTICES.md`.
- This repository is public. Keep secrets and private code out.
