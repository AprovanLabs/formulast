// pnpm formulas [check] [filter...]   Check formulas whose path contains a filter.
// pnpm formulas new <category>/<slug>  Start a formula from a template.
// pnpm formulas run <slug> '<json>'    Run one in the sandbox.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFormulas, describeProblems, openSandbox } from 'formulast/build';
import { CATEGORIES, categoryOf, runFormula } from 'formulast/runtime';

const KIT = 'packages/kit/src';
const [cmd = 'check', ...args] = process.argv.slice(2);
const die = (m: string): never => {
  console.error(m);
  process.exit(1);
};

if (cmd === 'new') {
  const [category, slug] = (args[0] ?? '').split('/');
  if (!categoryOf(category) || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(slug ?? ''))
    die(
      `Usage: pnpm formulas new <category>/<slug>\nCategories: ${CATEGORIES.map((c) => c.id).join(', ')}`,
    );
  const dir = join('formulas', category, slug);
  if (existsSync(dir)) die(`${dir} already exists`);
  mkdirSync(dir, { recursive: true });
  const title = slug[0].toUpperCase() + slug.slice(1).replace(/-/g, ' ');
  writeFileSync(
    join(dir, 'formula.ts'),
    `import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: '${title}',
  summary: 'TODO: say in one sentence what this works out.',
  about: 'TODO: explain when to use it, what it assumes, and where it stops being reliable.',
  tags: ['todo', 'template'],
  equation: 'result = value × 2',
  inputs: {
    value: f.number({ label: 'Value', min: 0, max: 1e9 }),
  },
  outputs: {
    result: f.number({ label: 'Result' }),
  },
  compute: ({ value }) => ({ result: value * 2 }),
  examples: [
    { title: 'First case', inputs: { value: 2 }, outputs: { result: 4 } },
    { title: 'Second case', inputs: { value: 5 }, outputs: { result: 10 } },
  ],
});
`,
  );
  console.log(`Wrote ${dir}/formula.ts. See docs/authoring.md.`);
} else if (cmd === 'run') {
  const r = await buildFormulas('formulas', KIT, { only: (f) => f.id === args[0], check: false });
  const c = r.compiled[0] ?? die(describeProblems(r) || `No formula named ${args[0]}`);
  const inputs = args[1] ? JSON.parse(args[1]) : c.spec.examples[0].inputs;
  console.log(JSON.stringify(await runFormula(await openSandbox(), c.program, inputs), null, 2));
} else {
  const filters = cmd === 'check' ? args : [cmd, ...args];
  const r = await buildFormulas('formulas', KIT, {
    only: (f) =>
      !filters.length || filters.some((x) => `formulas/${f.category}/${f.id}/`.includes(x)),
  });
  if (r.problems.length)
    die(`${describeProblems(r)}\n\n${r.problems.length} failed, ${r.compiled.length} passed.`);
  if (!r.compiled.length) die('No formulas matched.');
  console.log(`${r.compiled.length} formula${r.compiled.length === 1 ? '' : 's'} passed.`);
}
process.exit(0);
