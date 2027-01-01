# Formulast

A catalog of reusable formula widgets and deterministic tools for common and niche questions.

Each formula is written once in TypeScript. From that one definition Formulast builds:

- an interactive calculator on a searchable site,
- a widget any web page can embed,
- a tool agents call over MCP,
- a standalone widget module in the [Aprovan Docs](https://github.com/AprovanLabs/aprovan/blob/0fd49f73cf6d8b913d8342c227448f42bc96e119/packages/docs/spec/widgets.md) format.

Every run happens in the same sandbox, in the browser and on the server, so the same inputs always give the same answer.

## Run it

You need Node 24 and pnpm 9 (`corepack enable`).

```sh
pnpm install
pnpm dev          # http://localhost:5173, rebuilds formulas as you edit
```

Or run the production build:

```sh
pnpm build
pnpm start        # http://127.0.0.1:3800, MCP at /mcp
```

## Add a formula

```sh
pnpm formulas new finance/savings-goal
pnpm formulas savings-goal
```

```ts
import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Current ratio',
  summary: 'Compares what a business owns short term with what it owes within a year.',
  about: 'Lenders use the current ratio to judge whether a business can cover its near-term bills.',
  tags: ['liquidity', 'accounting'],
  inputs: {
    assets: f.money({ label: 'Current assets', min: 0, max: 1e13 }),
    liabilities: f.money({ label: 'Current liabilities', min: 0.01, max: 1e13 }),
  },
  outputs: { ratio: f.number({ label: 'Current ratio', decimals: 2 }) },
  compute: ({ assets, liabilities }) => ({ ratio: assets / liabilities }),
  examples: [
    { title: 'Healthy', inputs: { assets: 200, liabilities: 100 }, outputs: { ratio: 2 } },
    { title: 'Tight', inputs: { assets: 80, liabilities: 100 }, outputs: { ratio: 0.8 } },
  ],
});
```

Read the [authoring guide](docs/authoring.md) before writing one.

## Use it from an agent

Point any MCP client at `http://127.0.0.1:3800/mcp`, or run `node dist/mcp.mjs` over stdio. Four tools cover the whole catalog: `search_tools`, `tool_info`, `call_tool`, and `list_tools`. See [docs/mcp.md](docs/mcp.md).

## Embed a formula

```html
<div data-formulast="loan-payment" data-inputs="principal=250000&rate=5.5"></div>
<script src="https://YOUR-HOST/embed.js" async></script>
```

See [docs/embedding.md](docs/embedding.md).

## Commands

| Command                             | Does                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                        | Lint, types, unit tests, every formula check, and the build. Works offline.                                   |
| `pnpm formulas [filter]`            | Checks formulas whose path contains the filter.                                                               |
| `pnpm formulas run <slug> '<json>'` | Runs one formula in the sandbox.                                                                              |
| `pnpm format`                       | Fixes formatting.                                                                                             |
| `pnpm e2e`                          | Browser and MCP tests against `dist/`. Install the browser once with `pnpm exec playwright install chromium`. |

## Deploy

`pnpm build` writes a self-contained `dist/`. `deploy/Dockerfile` packages it for Vercel or any container host. See [docs/deploy.md](docs/deploy.md).

## More

- [Architecture](docs/architecture.md)
- [Decisions](docs/decisions/)
- [Contributing notes](AGENTS.md)

## License

[MIT](LICENSE). Third-party code keeps its own license; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
