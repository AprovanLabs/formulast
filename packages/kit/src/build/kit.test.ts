import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Executor } from '@aprovan/rules-sandbox/host';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { f, formatValue, initialInputs, leadOf, prepare, problem, specsOf } from '../core';
import {
  bridgeFor,
  downloadKind,
  type FileOut,
  fileOf,
  fromQuery,
  objectSchema,
  runFormula,
  toQuery,
} from '../runtime';
import {
  cellFrom,
  fitting,
  gridFromText,
  nowFor,
  pasted,
  pasteGrid,
  pasteTable,
  readFor,
  writeFor,
} from '../ui/edit';
import {
  buildFormulas,
  type Compiled,
  checkFormula,
  compileFormula,
  discover,
  type Kit,
  openSandbox,
  specProblems,
  widgetDef,
} from './index';
import { run } from './testing';

const fixtures = resolve('packages/kit/fixtures/kit');
const tmp = mkdtempSync(join(tmpdir(), 'formulast-kit-'));
let kit: Kit;
let exec: Executor;
const built: Record<string, Compiled> = {};
const source = (p: string) => readFileSync(join(fixtures, p, 'formula.ts'), 'utf8');

beforeAll(async () => {
  const r = await buildFormulas(fixtures, resolve('packages/kit/src'));
  expect(r.problems).toEqual([]);
  kit = r.kit;
  for (const c of r.compiled) built[c.found.id] = c;
  exec = await openSandbox();
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

let n = 0;
async function attempt(src: string) {
  const root = join(tmp, String(n++));
  mkdirSync(join(root, 'data', 'case'), { recursive: true });
  writeFileSync(join(root, 'data', 'case', 'formula.ts'), src);
  try {
    const c = await compileFormula(discover(root).found[0], kit, exec);
    return (await checkFormula(c, exec)).problems.join('\n');
  } catch (e) {
    return (e as Error).message;
  }
}

describe('build', () => {
  const fan = source('finance/fan');
  const sheet = source('data/sheet');
  it('runs declared checks on examples and edges', async () => {
    expect(await attempt(fan.replace('o.path.every', 'false && o.path.every'))).toContain(
      'check "Bands are ordered" failed: bands cross',
    );
    expect(
      await attempt(fan.replace('o.path.every', 'o.path.length < 30 && o.path.every')),
    ).toContain('"years":30');
  });
  it('tries probes and full-length text', async () => {
    expect(await attempt(sheet.replace("'((((total))))'", "'(('"))).toBe('');
    expect(await attempt(sheet.replace("{ rule: '((((total))))' }", '{ nope: 1 }'))).toContain(
      'probe 1',
    );
    expect(
      await attempt(
        sheet.replace('const totals', 'if (notes.length > 40000) (null as any).x;\nconst totals'),
      ),
    ).toContain('compute threw');
  });
  it('imports only real libraries', async () => {
    expect(await attempt(`import 'formulast/lib/nope';\n${fan}`)).toContain('may import only');
  });
  it('rejects unknown zones inside the sandbox', async () => {
    const c = built.agenda;
    const r = await runFormula(exec, c.program, { ...initialInputs(c.spec), to: 'Mars/Base' });
    expect(r).toMatchObject({ ok: false, kind: 'invalid', field: 'to' });
  });
  it('accepts long inputs', async () => {
    const c = built.sheet;
    const big = {
      ...initialInputs(c.spec),
      notes: 'x\n'.repeat(25000),
      extra: { a: 'y'.repeat(40000) },
    };
    expect(await runFormula(exec, c.program, big)).toMatchObject({ ok: true });
  });
  it('validates charts and fields', () => {
    const bad = (id: string, change: object) =>
      specProblems({ ...built[id].spec, ...change } as any).join('\n');
    const chart = (id: string, change: object) =>
      bad(id, { chart: { ...built[id].spec.chart, ...change } });
    expect(chart('points', { x: 'dish' })).toContain('not a number column');
    expect(chart('points', { lines: [{ y: 'nope' }] })).toContain('nope');
    expect(chart('points', { lines: [{ x: 1, y: 2 }] })).toContain('either x or y');
    expect(chart('fan', { bands: [] })).toContain('bands');
    expect(chart('fan', { group: 'year' })).toContain('has no group');
    expect(chart('agenda', { end: 'topic' })).toContain('end topic');
    expect(chart('cash', { date: 'balance' })).toContain('date balance');
    expect(bad('fan', { checks: undefined })).toContain('expects no outputs');
    expect(
      bad('cash', {
        outputs: specsOf({ a: f.hidden(f.number({ label: 'A' })) }),
        chart: undefined,
      }),
    ).toContain('at least one output visible');
    expect(bad('cash', { outputs: specsOf({ a: f.seed() }) })).toContain('f.seed');
  });
  it('exports the new fields and charts', () => {
    const w: any = widgetDef(built.sheet.spec);
    expect(w.inputs.sheet.type).toBe('object');
    expect(w.inputs.extra.type).toBe('object');
    expect(w.outputs.trace).toBeDefined();
    expect((widgetDef(built.fan.spec) as any).fallback.props.kind).toBe('line');
    expect((widgetDef(built.agenda.spec) as any).fallback.name).toBe('Table');
  });
  it('runs checks in unit tests', async () => {
    const { default: formula } = await import('../../fixtures/kit/finance/fan/formula');
    expect(run(formula, {}).path).toHaveLength(16);
    const broken = { ...formula, checks: { never: () => false } };
    expect(() => run(broken, {})).toThrow('never');
  });
});

describe('composed formulas and views', () => {
  const half = readFileSync(resolve('packages/kit/fixtures/formulas/math/half/formula.ts'), 'utf8');
  const caller = (from: string) =>
    `import other from '${from}';\n${half
      .replace('import { check,', 'import { compose, check,')
      .replace('result: value / 2', 'result: compose(other, { value }).result')}`;
  async function together(files: Record<string, string>, id = 'case') {
    const root = join(tmp, String(n++));
    for (const [p, src] of Object.entries(files)) {
      mkdirSync(join(root, p, '..'), { recursive: true });
      writeFileSync(join(root, p), src);
    }
    try {
      const found = discover(root).found.find((x) => x.id === id)!;
      const c = await compileFormula(found, kit, exec);
      return { c, problems: (await checkFormula(c, exec)).problems.join('\n') };
    } catch (e) {
      return { problems: (e as Error).message };
    }
  }
  it('inlines another formula without its examples', async () => {
    const { c, problems } = await together({
      'math/case/formula.ts': caller('../../physics/other/formula'),
      'physics/other/formula.ts': `import { k } from '../_shared/k';\n${half
        .replace('value / 2', 'value / k')
        .replace("title: 'Three'", "title: 'Marker'")}`,
      'physics/_shared/k.ts': 'export const k = 2;',
    });
    expect(problems).toBe('');
    expect(c!.program).not.toContain('Marker');
    expect(await runFormula(exec, c!.program, { value: 13 })).toMatchObject({
      ok: false,
      kind: 'invalid',
    });
  });
  it('refuses circles and other files', async () => {
    const loop = await together({
      'math/case/formula.ts': caller('../other/formula'),
      'math/other/formula.ts': caller('../case/formula'),
    });
    expect(loop.problems).toContain('circle');
    const file = await together({
      'math/case/formula.ts': caller('../other/helper'),
      'math/other/formula.ts': half,
      'math/other/helper.ts': half,
    });
    expect(file.problems).toContain('import its formula.ts');
  });
  it('refuses flows that loop and trees with lost parents', async () => {
    const budget = source('finance/budget');
    expect(await attempt(budget.replace("from: 'Salary'", "from: 'Budget'"))).toContain(
      'closes a loop',
    );
    const tree = budget.replace(
      /type: 'treemap'[^}]*/,
      "type: 'tree', table: 'shares', label: 'item', parent: 'kind' ",
    );
    expect(await attempt(tree)).toContain('no node is named Home');
  });
  it('exports new views and conditional inputs', () => {
    expect((widgetDef(built.budget.spec) as any).fallback.name).toBe('Table');
    expect((widgetDef(built.shapes.spec) as any).fallback).toBeUndefined();
    expect((widgetDef(built.plan.spec) as any).inputs.floors.required).toBeUndefined();
  });
});

describe('fields', () => {
  const L = { label: 'X' };
  it('validates', () => {
    expect(problem(f.time(L).spec, '24:00')).toContain('HH:MM');
    expect(problem(f.datetime(L).spec, '2027-02-30T10:00')).toContain('YYYY-MM-DDTHH:MM');
    expect(problem(f.duration({ ...L, min: 60, max: 7200 }).spec, 9000)).toBe(
      'must be at most 2 h',
    );
    expect(problem(f.bulk(L).spec, 'x'.repeat(50000))).toBeNull();
    const g = f.grid({ ...L, square: true, of: f.number({ ...L, min: 0, max: 9 }) }).spec;
    expect(problem(g, { columns: ['a'], rows: [[1]] })).toBeNull();
    expect(problem(g, { columns: ['a', 'b'], rows: [[1, 2]] })).toContain('as many rows');
    expect(problem(g, { columns: ['a'], rows: [[10]] })).toContain('row 1, column 1');
    expect(problem(f.grid(L).spec, { columns: ['a'], rows: [[{}]] })).toContain('must be a number');
    const j = f.json(L).spec;
    expect(problem(j, JSON.parse('{"__proto__": 1}'))).toContain('__proto__');
    expect(problem(j, JSON.parse(`${'['.repeat(20)}${']'.repeat(20)}`))).toContain('nest');
    expect(problem(f.json({ ...L, shape: 'array' }).spec, {})).toContain('array');
  });
  it('takes null as a JSON value', () => {
    const specs = specsOf({ j: f.json(L) });
    expect(prepare(specs, { j: null })).toEqual({ ok: true, inputs: { j: null } });
    expect(prepare(specs, {})).toMatchObject({ ok: false, field: 'j' });
    expect(problem(f.json({ ...L, shape: 'object' }).spec, null)).toBe('needs a value');
    expect(formatValue(specs.j, null)).toBe('null');
    expect(fromQuery(specs, toQuery(specs, { j: null }))).toEqual({ j: null });
    expect((objectSchema(specs, true) as any).properties.j.type).toContain('null');
    const spec = { id: 'x', inputs: {}, outputs: specs };
    expect(fileOf(spec, {}, { j: null }, 'j')?.text).toBe('null\n');
  });
  it('formats', () => {
    expect(formatValue(f.percent(L).spec, 1e-13)).toBe('1e-13%');
    expect(formatValue(f.number(L).spec, 1.25e-13)).toBe('1.25e-13');
    expect(formatValue(f.number(L).spec, 1e20)).toBe('1e+20');
    expect(formatValue(f.money({ ...L, currency: 'JPY' }).spec, 1500)).toBe('¥1,500');
    expect(formatValue(f.money({ ...L, currency: 'THB' }).spec, -2)).toBe('-THB 2.00');
    expect(formatValue(f.datetime(L).spec, '2027-03-01T09:05')).toBe('Mar 1, 2027, 09:05');
  });
  it('skips hidden and block outputs for the headline', () => {
    const outputs = specsOf({ a: f.hidden(f.number(L)), b: f.number(L), c: f.code(L) });
    expect(leadOf({ outputs }, {}, { a: 1, b: 2, c: 'x' })).toBe('b');
  });
  it('carries values through links and schemas', () => {
    const specs = specsOf({
      g: f.grid(L),
      j: f.json(L),
      t: f.time(L),
      d: f.datetime(L),
      z: f.zone(L),
    });
    const v = {
      g: { columns: ['a'], rows: [[1]] },
      j: 'text',
      t: '10:00',
      d: '2027-01-01T10:00',
      z: 'Europe/Paris',
    };
    expect(fromQuery(specs, toQuery(specs, v))).toEqual(v);
    expect(prepare(specs, v).ok).toBe(true);
    const s: any = objectSchema(specs, true);
    expect(s.properties.g.required).toEqual(['columns', 'rows']);
    expect(s.properties.t.pattern).toBeDefined();
  });
});

describe('files', () => {
  it('builds downloads from the host result and opens only for file inputs', async () => {
    const saved: FileOut[] = [];
    const spec = {
      id: 'demo',
      inputs: specsOf({ body: f.bulk({ label: 'Body', maxLength: 10 }), n: f.seed() }),
      outputs: specsOf({
        rows: f.table({
          label: 'Rows',
          columns: { a: f.text({ label: 'A' }), b: f.number({ label: 'B' }) },
        }),
        bigText: f.code({ label: 'T', syntax: 'ics' }),
        secret: f.hidden(f.code({ label: 'S' })),
      }),
    };
    const call = bridgeFor({
      run: async () => ({
        ok: true,
        outputs: { rows: [{ a: '=1+1', b: -2 }], bigText: 'hi', secret: 's' },
      }),
      files: {
        spec,
        save: (x) => void saved.push(x),
        open: async () => ({ text: 'x'.repeat(11) }),
      },
    });
    await expect(call('formula', 'save', { field: 'rows' })).rejects.toThrow();
    await call('formula', 'run', { inputs: {} });
    await call('formula', 'save', { field: 'rows', text: 'forged', name: 'evil.exe' });
    await call('formula', 'save', { field: 'bigText' });
    expect(saved.map((x) => [x.name, x.text])).toEqual([
      ['demo-rows.csv', "A,B\r\n'=1+1,-2\r\n"],
      ['demo-big-text.ics', 'hi'],
    ]);
    for (const field of ['secret', '__proto__', 'nope'])
      await expect(call('formula', 'save', { field })).rejects.toThrow();
    await expect(call('formula', 'open', { field: 'n' })).rejects.toThrow();
    expect(await call('formula', 'open', { field: 'body' })).toHaveProperty('error');
    const off = bridgeFor({ run: async () => ({ ok: true, outputs: {} }) });
    await expect(off('formula', 'open', { field: 'body' })).rejects.toThrow();
  });
});

describe('editing', () => {
  const L = { label: 'X' };
  it('reads durations and currencies', () => {
    const d = f.duration({ ...L, unit: 'h' }).spec;
    expect(readFor(d, '1.5')).toBe(5400);
    expect(readFor(d, writeFor(d, 90.5))).toBe(90.5);
    expect(readFor(f.money({ ...L, currency: 'EUR' }).spec, '€1,200')).toBe(1200);
    expect(nowFor(f.datetime(L).spec, new Date(2027, 0, 2, 3, 4, 5))).toBe('2027-01-02T03:04');
  });
  it('pastes into tables', () => {
    const t = f.table({
      ...L,
      max: 3,
      columns: {
        who: f.text({ label: 'Who' }),
        day: f.date({ label: 'Day' }),
        kind: f.choice({ label: 'Kind', options: { a: 'Alpha', b: 'Beta' } }),
      },
    }).spec;
    const rows = pasteTable(
      t,
      [],
      pasted('Who\tDay\tKind\nAnn\t3/4/2027\tbeta\nBo\t2027-01-01\ta\n'),
      0,
      0,
    );
    expect(rows[0]).toEqual({ who: 'Ann', day: '2027-03-04', kind: 'b' });
    expect(rows).toHaveLength(2);
    expect(cellFrom(f.time(L).spec, '9am')).toBe('09:00');
  });
  it('edits grids', () => {
    const free = f.grid(L).spec;
    const empty = { columns: [], rows: [] };
    expect(gridFromText(free, 'a,b\n1,x', empty)).toEqual({
      columns: ['a', 'b'],
      rows: [[1, 'x']],
    });
    const m = f.grid({ ...L, of: f.number(L), square: true, labels: true }).spec;
    const g = gridFromText(m, '1\t2\n3\t4', empty)!;
    expect(g).toEqual({
      columns: ['1', '2'],
      labels: ['1', '2'],
      rows: [
        [1, 2],
        [3, 4],
      ],
    });
    expect(pasteGrid(m, g, [['5']], 2, 0).columns).toHaveLength(3);
    expect(gridFromText(m, ',A,B\nA,1,2\nB,3,4', empty)!.labels).toEqual(['A', 'B']);
  });
});

describe('limits and guards', () => {
  const L = { label: 'X' };
  const empty = { columns: [], rows: [] };
  it('refuses inside the sandbox before the run budget ends', async () => {
    const root = join(tmp, 'work');
    mkdirSync(join(root, 'data', 'work'), { recursive: true });
    writeFileSync(
      join(root, 'data', 'work', 'formula.ts'),
      `import { defineFormula, f } from 'formulast';
import { csvGrid } from 'formulast/lib/csv';
import { linear, notepad, parse } from 'formulast/lib/expr';
export default defineFormula({
  title: 'Work', summary: 'Works.', about: 'Works hard.', tags: ['work'],
  inputs: { s: f.text({ label: 'S', default: 'x' }) },
  outputs: { r: f.number({ label: 'R' }) },
  compute: ({ s }) => {
    if (s === 'notes') notepad(Array.from({ length: 1000 }, (_, i) => 'a' + i + '=1').join('\\n'));
    if (s === 'full') return { r: notepad(Array.from({ length: 500 }, (_, i) => 'a' + i + '=1').join('\\n')).filter((l) => l.result).length };
    if (s === 'csv') csvGrid(Array.from({ length: 2000 }, (_, i) => 'c' + i).join(',') + '\\n' + '1\\n'.repeat(5000));
    if (s === 'lin') return { r: linear(parse('3x')).terms.x };
    const e = parse(s, { units: s.includes('km') });
    for (let i = 0; i < 1e6; i++) e.evaluate({ x: i });
    return { r: 0 };
  },
  examples: [],
});`,
    );
    const c = await compileFormula(discover(root).found[0], kit, exec);
    for (const [s, want] of [
      ['x * 3 km / 2 h', /too much work/],
      ['fact(170)+x', /too much work/],
      ['notes', /500 lines/],
      ['csv', /cells/],
    ]) {
      const r = await runFormula(exec, c.program, { s });
      expect(r).toMatchObject({ ok: false, kind: 'invalid', error: expect.stringMatching(want) });
    }
    expect(await runFormula(exec, c.program, { s: 'lin' })).toMatchObject({ ok: true });
    expect(await runFormula(exec, c.program, { s: 'full' })).toMatchObject({ outputs: { r: 500 } });
    const agenda = built.agenda;
    const r = await runFormula(exec, agenda.program, initialInputs(agenda.spec));
    expect(r.ok && r.outputs.calendar).toContain('BEGIN:VTIMEZONE');
  });

  it('says when pasted cells do not fit', () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => `${i},1`).join('\n');
    const free = f.grid(L).spec;
    const load = (t: string, s = free) =>
      fitting(t, (over) => gridFromText(s, t, empty, false, over));
    expect(load(`a,b\n${rows(200)}`).error).toBeUndefined();
    expect(load(`a,b\n${rows(300)}`).error).toBe('That needs 300 rows, and there is room for 200.');
    expect(load(`a,b\n${rows(2)}`, f.grid({ ...L, maxColumns: 1 }).spec).error).toMatch(
      /2 columns/,
    );
    expect(load('x'.repeat(100_001)).error).toMatch(/100,000 characters/);
    const t = f.table({ ...L, max: 100, columns: { a: f.number(L), b: f.number(L) } }).spec;
    const cells = pasted(rows(150).replace(/,/g, '\t'));
    expect(fitting('', (over) => pasteTable(t, [], cells, 0, 0, over)).error).toMatch(/150 rows/);
    const g = { columns: ['a'], rows: [[1]] };
    expect(fitting('', (over) => pasteGrid(free, g, cells, 100, 0, over)).error).toMatch(
      /250 rows/,
    );
    expect(fitting('', (over) => pasteGrid(free, g, cells, 0, 0, over)).error).toBeUndefined();
  });

  it('guards authored CSV and offers only downloads the host makes', () => {
    const spec = {
      id: 'demo',
      inputs: {},
      outputs: specsOf({
        c: f.code({ ...L, syntax: 'csv' }),
        t: f.code({ ...L, syntax: 'tsv' }),
        hid: f.hidden(f.code({ ...L, syntax: 'csv' })),
      }),
    };
    const text = (k: string, v: string) => fileOf(spec, {}, { [k]: v }, k)?.text;
    expect(text('c', 'a,b\n"=HYPERLINK(""http://example.com"")",-2')).toBe(
      'a,b\n"\'=HYPERLINK(""http://example.com"")",-2',
    );
    expect(text('c', '"a",-2\r\n')).toBe('"a",-2\r\n');
    expect(text('c', 'a;b\n1;=2\r\n')).toBe("a;b\r\n1;'=2\r\n");
    expect(text('c', '"open,=2')).toBe("open,'=2");
    expect(text('t', 'a\t@x')).toBe("a\t'@x");
    expect(downloadKind(spec, {}, { c: 'x' }, 'c')).toBe('csv');
    expect(downloadKind(spec, {}, { hid: 'x' }, 'hid')).toBeUndefined();
    expect(downloadKind(spec, {}, { made: 'x' }, 'made')).toBeUndefined();
  });
});
