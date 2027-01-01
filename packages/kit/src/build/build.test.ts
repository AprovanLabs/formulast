import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Executor } from '@aprovan/rules-sandbox/host';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { formulaFrame } from '../runtime/frame';
import {
  buildFormulas,
  type Compiled,
  checkFormula,
  compileFormula,
  discover,
  type Kit,
  mismatch,
  openSandbox,
  sourceProblems,
} from './index';

const fixtures = resolve('packages/kit/fixtures/formulas');
const kitSrc = resolve('packages/kit/src');
const good = readFileSync(join(fixtures, 'math/half/formula.ts'), 'utf8');
let kit: Kit;
let exec: Executor;
let half: Compiled;
const tmp = mkdtempSync(join(tmpdir(), 'formulast-'));

beforeAll(async () => {
  const r = await buildFormulas(fixtures, kitSrc);
  expect(r.problems).toEqual([]);
  kit = r.kit;
  half = r.compiled.find((c) => c.found.id === 'half')!;
  exec = await openSandbox();
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

let n = 0;
async function attempt(source: string, extra: Record<string, string> = {}) {
  const root = join(tmp, String(n++));
  const dir = join(root, 'math', 'case');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'formula.ts'), source);
  for (const [k, v] of Object.entries(extra)) writeFileSync(join(dir, k), v);
  try {
    const c = await compileFormula(discover(root).found[0], kit, exec);
    return (await checkFormula(c, exec)).problems.join('\n');
  } catch (e) {
    return (e as Error).message;
  }
}

describe('checks', () => {
  it('assembles the same frame twice', () => {
    expect(formulaFrame('half', half.code, kit.frame).hash).toBe(half.frame);
    expect(half.widget).toContain('export function compute(inputs)');
  });
  it('accepts the fixture', async () => expect(await attempt(good)).toBe(''));
  it.each([
    ['wrong result', good.replace('result: 5', 'result: 6'), 'expected 6, got 5'],
    ['one example', good.replace(/\{ title: 'Three'.*\n/, ''), 'give 2 to 10 examples'],
    ['no bounds', good.replace(', max: 1000', ''), 'min and a max'],
    [
      'crash at an edge',
      good.replace('value / 2', 'value === 1000 ? (null as any).x : value / 2'),
      'compute threw',
    ],
    ['infinite result', good.replace('value / 2', '2 / value'), 'output result'],
    [
      'slow code',
      good.replace(
        'value / 2',
        '(() => { let s = 0; for (let i = 0; i < 5e7; i++) s += i; return value / 2 + s * 0; })()',
      ),
      'budget',
    ],
    ['clock', good.replace('value / 2', 'value / 2 + Date.now() * 0'), 'Date is unavailable'],
    ['random', good.replace('value / 2', 'value / 2 + Math.random()'), 'Math.random'],
    ['outside import', `import 'node:fs';\n${good}`, 'may import only'],
    ['escape', `import '../../../x';\n${good}`, ''],
    ['same name', good.replaceAll('result', 'value'), 'both an input and an output'],
    ['no default export', 'export const x = 1;', ''],
  ])('rejects %s', async (_, src, want) => {
    const got = await attempt(src);
    expect(got).not.toBe('');
    expect(got).toContain(want);
  });
  it('compiles a custom view', async () => {
    const view =
      "import { Headline, type ViewProps } from 'formulast/ui';\nexport default ({ outputs }: ViewProps) => <Headline label='x' value={outputs.result} />;";
    expect(await attempt(good, { 'view.tsx': view })).toBe('');
  });
  it('rejects duplicate names across categories', () => {
    const root = join(tmp, 'dup');
    cpSync(fixtures, root, { recursive: true });
    cpSync(join(root, 'math/half'), join(root, 'stats/half'), { recursive: true });
    mkdirSync(join(root, 'nope'));
    expect(discover(root).problems).toHaveLength(2);
  });
});

it('compares with tolerance', () => {
  expect(mismatch({ a: [1, { b: 2 }] }, { a: [1, { b: 2.001, c: 3 }] }, 0.01)).toBeNull();
  expect(mismatch([1], [1, 2])).toContain('expected 1 items');
});

it('ignores banned names used as properties', () => {
  expect(
    sourceProblems(
      'const o = { process: 1, Date: 2 }; o.process; type T = Date; const document = 1; document;',
    ),
  ).toEqual([]);
});
