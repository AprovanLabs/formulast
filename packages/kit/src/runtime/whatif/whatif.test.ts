import { type Executor, SandboxError } from '@aprovan/rules-sandbox/host';
import { describe, expect, it } from 'vitest';
import growth from '../../../fixtures/formulas/finance/growth/formula';
import half from '../../../fixtures/formulas/math/half/formula';
import trip from '../../../fixtures/formulas/physics/trip/formula';
import {
  addDays,
  check,
  daysBetween,
  defineFormula,
  evaluate,
  type Formula,
  f,
  LIMITS,
  type Values,
} from '../../core';
import { RUN_LIMITS } from '../run';
import { rangeFor, whatIf } from './index';

/** An executor that runs a definition directly and needs `needs` ticks. */
function fake(formula: Formula, needs: (i: Values) => number = () => 1) {
  const calls: number[] = [];
  const exec: Executor = {
    fold: () => Promise.reject(new Error('unused')),
    run: async (_p, args, limits) => {
      calls.push(limits!.ticks!);
      if (needs(args[0] as Values) > limits!.ticks!) throw new SandboxError('budget', 'over');
      return evaluate(formula, args[0]);
    },
  };
  return { exec, calls };
}

const ask = (formula: Formula, inputs: object, q: object, needs?: (i: Values) => number) =>
  whatIf(fake(formula, needs).exec, { ...formula.spec, program: '' }, inputs, q);
async function ok(formula: Formula, inputs: object, q: object, needs?: (i: Values) => number) {
  const r = await ask(formula, inputs, q, needs);
  if (!r.ok) throw new Error(r.error);
  return r.result as any;
}
async function bad(formula: Formula, inputs: object, q: object) {
  const r = await ask(formula, inputs, q);
  if (r.ok) throw new Error('expected a refusal');
  return r;
}

const meta = { title: 'T', summary: 'T', about: 'T', tags: [], examples: [] };
const curve = (
  g: (x: number) => number,
  o: { min?: number; max?: number; integer?: boolean } = {},
) =>
  defineFormula({
    ...meta,
    inputs: {
      x: (o.integer ? f.integer : f.number)({
        label: 'X',
        min: o.min ?? -1000,
        max: o.max ?? 1000,
      }),
    },
    outputs: { y: f.number({ label: 'Y' }) },
    compute: ({ x }) => ({ y: g(x) }),
  });
const seek = (formula: Formula, x: number, target: number, more: object = {}) =>
  ok(formula, { x }, { type: 'seek', input: 'x', target, ...more });

describe('compare', () => {
  it('reports differences from the first scenario', async () => {
    const r = await ok(
      growth,
      { balance: 100 },
      {
        type: 'compare',
        scenarios: [{ name: 'Now', arguments: {} }, { arguments: { years: 1 } }],
      },
    );
    expect(r.differs).toEqual(['years']);
    expect(r.scenarios[0]).toMatchObject({ name: 'Now', inputs: { years: 2 } });
    expect(r.scenarios[0].change).toBeUndefined();
    const b = r.scenarios[1];
    expect(b.name).toBe('Scenario 2');
    expect(b.change.total).toBeCloseTo(-11);
    expect(b.percent.total).toBeCloseTo(-100 / 11);
    expect(b.changed).toEqual(['total', 'path']);
  });

  it('skips differences between units and keeps going past a refusal', async () => {
    const r = await ok(
      trip,
      { speed: 50, hours: 2 },
      { type: 'compare', scenarios: [{ arguments: {} }, { arguments: { units: 'us' } }] },
    );
    expect(r.scenarios[1].change).toEqual({ outHours: 0 });
    const h = await ok(
      half,
      {},
      {
        type: 'compare',
        scenarios: [{ arguments: { value: 13 } }, { arguments: { value: 4 } }],
      },
    );
    expect(h.scenarios[0]).toMatchObject({ error: 'Thirteen is unlucky.', field: 'value' });
    expect(h.scenarios[1].outputs).toEqual({ result: 2 });
  });
});

describe('sweep', () => {
  it('varies one input over a range', async () => {
    const r = await ok(
      growth,
      { balance: 100, years: 1 },
      { type: 'sweep', vary: [{ input: 'rate', from: 0, to: 10, steps: 3 }] },
    );
    expect(r.vary).toEqual([{ input: 'rate', values: [0, 5, 10] }]);
    expect(r.rows[2].inputs).toEqual({ rate: 10 });
    expect(Object.keys(r.rows[2].outputs)).toEqual(['total']);
    expect(r.rows[2].outputs.total).toBeCloseTo(110);
  });

  it('varies two inputs and picks defaults', async () => {
    const r = await ok(
      growth,
      { balance: 100 },
      {
        type: 'sweep',
        vary: [
          { input: 'years', from: 1, to: 3, step: 1 },
          { input: 'rate', values: [0, 50] },
        ],
        outputs: ['total'],
      },
    );
    expect(r.rows).toHaveLength(6);
    expect(r.rows[1]).toEqual({ inputs: { years: 1, rate: 50 }, outputs: { total: 150 } });
    const d = await ok(growth, { balance: 100 }, { type: 'sweep', vary: [{ input: 'rate' }] });
    expect(d.vary[0].values).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    const free = await ok(half, {}, { type: 'sweep', vary: [{ input: 'value', values: [2, 13] }] });
    expect(free.rows[1]).toMatchObject({ error: 'Thirteen is unlucky.' });
  });

  it('moves inputs that follow a varied one', async () => {
    const r = await ok(
      trip,
      { speed: 50, hours: 2, stops: true, rest: 10 },
      { type: 'sweep', vary: [{ input: 'units' }], outputs: ['restTotal'] },
    );
    expect(r.rows.map((x: any) => x.outputs.restTotal)).toEqual([10, 90]);
  });

  it('refuses too many runs and bad ranges', async () => {
    const two = { from: 1, to: 40, steps: 20 };
    const e = await bad(
      growth,
      { balance: 1 },
      {
        type: 'sweep',
        vary: [
          { input: 'rate', ...two },
          { input: 'years', ...two },
        ],
      },
    );
    expect(e.error).toContain('400 runs');
    const one = (a: object) => bad(growth, { balance: 1 }, { type: 'sweep', vary: [a] });
    expect((await one({ input: 'years', from: 0, to: 5 })).field).toBe('years');
    expect((await one({ input: 'nope' })).error).toContain('Unknown input');
    expect((await one({ input: 'rate', from: 0, to: 100, step: 0.001 })).error).toContain(
      'more than',
    );
    expect((await one({ input: 'rate', values: [1], from: 0 })).error).toContain('not both');
  });

  it('finds a usable default range everywhere', () => {
    const spec = growth.spec;
    for (const now of [0, 0.003, 7, 1e9, 250000]) {
      const s = { kind: 'number' as const, label: 'N', min: 0, max: 1e9 };
      const r = rangeFor(spec, 'balance', s, now, 11);
      expect(r.from).toBeGreaterThanOrEqual(0);
      expect(r.to).toBeLessThanOrEqual(1e9);
      expect(r.to).toBeGreaterThan(r.from);
    }
    const t = rangeFor(spec, 't', { kind: 'time', label: 'T' }, '22:00', 11);
    expect(t.to).toBeLessThan(86400);
    expect(t.to).toBeGreaterThan(t.from);
  });
});

describe('batch', () => {
  it('runs each row on its own', async () => {
    const r = await ok(
      half,
      { value: 8 },
      {
        type: 'batch',
        rows: [{}, { value: 13 }, { value: -1 }, { other: 1 }],
      },
    );
    expect(r).toMatchObject({ succeeded: 1, failed: 3 });
    expect(r.rows[0]).toEqual({ outputs: { result: 4 } });
    expect(r.rows[2].field).toBe('value');
  });

  it('refuses unknown keys and oversized batches', async () => {
    expect((await bad(half, {}, { type: 'guess' })).error).toContain('compare, sweep, seek, batch');
    expect((await bad(half, {}, { type: 'batch', rows: [{}], target: 1 })).error).toContain(
      'target',
    );
    expect((await bad(half, { zzz: 1 }, { type: 'batch', rows: [{}] })).error).toContain('zzz');
    const rows = Array.from({ length: LIMITS.repeatRuns + 1 }, () => ({}));
    expect((await bad(half, {}, { type: 'batch', rows })).kind).toBe('invalid');
  });
});

describe('budget', () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ x: i }));
  const id = curve((x) => x);

  it('fits a full batch of light runs', async () => {
    const r = await ask(id, {}, { type: 'batch', rows });
    expect(r).toMatchObject({ ok: true, runs: 100 });
    expect((r as any).result.stopped).toBeUndefined();
  });

  it('stops heavy runs at the same place every time', async () => {
    const { exec, calls } = fake(id, () => 150);
    const q = { type: 'batch', rows };
    const r: any = await whatIf(exec, { ...id.spec, program: '' }, {}, q);
    expect(calls.slice(0, 4)).toEqual([10, 50, RUN_LIMITS.ticks, RUN_LIMITS.ticks]);
    expect(r.work).toBeLessThanOrEqual(LIMITS.repeatWork);
    expect(r.result.stopped).toMatchObject({
      of: 100,
      reason: 'work',
      after: r.result.rows.length,
    });
    expect(await ask(id, {}, q, () => 150)).toEqual(r);
  });

  it('reports a run over the full allowance on its row', async () => {
    const r = await ok(id, {}, { type: 'batch', rows: [{ x: 1 }, { x: 2 }] }, (i) =>
      i.x === 1 ? 999 : 1,
    );
    expect(r.rows[0].error).toContain('too much work');
    expect(r.rows[1].outputs).toEqual({ y: 2 });
  });

  it('caps the size of the result', async () => {
    const big = defineFormula({
      ...meta,
      inputs: { x: f.number({ label: 'X' }) },
      outputs: { t: f.code({ label: 'T', maxLength: 50_000 }) },
      compute: () => ({ t: 'a'.repeat(50_000) }),
    });
    const r = await ok(big, {}, { type: 'batch', rows: rows.slice(0, 20) });
    expect(r.stopped.reason).toBe('size');
  });

  it('fails whole when the engine is unavailable', async () => {
    for (const kind of ['busy', 'engine'] as const) {
      const exec: Executor = {
        fold: () => Promise.reject(new Error()),
        run: () => Promise.reject(new SandboxError(kind, 'no')),
      };
      const r = await whatIf(exec, { ...id.spec, program: '' }, {}, { type: 'batch', rows });
      expect(r).toMatchObject({ ok: false, kind: 'busy' });
    }
  });
});

describe('seek', () => {
  it('finds the input for a target', async () => {
    const r = await ok(growth, { balance: 100 }, { type: 'seek', input: 'balance', target: 242 });
    expect(r).toMatchObject({ status: 'found', output: 'total', value: 200 });
    expect(r.outputs.total).toBeCloseTo(242);
  });

  it('handles steep, falling, and far-off curves', async () => {
    const cases: [(x: number) => number, number, number][] = [
      [(x) => x ** 3, 2, 5000],
      [(x) => 1000 / (x + 1), 2, 0.01],
      [(x) => Math.exp(x / 10), 1, 1e6],
      [(x) => 500 - x, 10, 100],
      [(x) => x - 3.3, 1, 0],
      [(x) => x * 2, 0, 77],
    ];
    for (const [g, x, target] of cases) {
      const r = await seek(curve(g, { min: 0, max: 1e9 }), x, target);
      expect(r.status, r.message).toBe('found');
      expect(Math.abs(g(r.value) - target)).toBeLessThanOrEqual(
        1e-6 * Math.max(1, Math.abs(target)),
      );
    }
  });

  it('prefers the nearest answer and mentions others', async () => {
    const r = await seek(
      curve((x) => x * x),
      5,
      49,
    );
    expect(r.value).toBeCloseTo(7, 4);
    const both = await seek(
      curve((x) => x * x),
      5,
      49,
      { from: -20, to: 20 },
    );
    expect(both.value).toBeCloseTo(7, 4);
    expect(both.others).toHaveLength(1);
  });

  it('says when there is no answer', async () => {
    const r = await seek(
      curve((x) => x, { min: 0, max: 10 }),
      5,
      50,
    );
    expect(r).toMatchObject({
      status: 'none',
      reason: 'out_of_reach',
      reached: { low: 0, high: 10 },
      closest: { value: 10, result: 10 },
    });
    expect(r.message).toContain('No answer found');
    expect(
      await seek(
        curve(() => 3),
        5,
        4,
      ),
    ).toMatchObject({ status: 'none', reason: 'flat' });
    const never = curve((x) => {
      check(x > 5000, 'Too small.');
      return x;
    });
    const n = await seek(never, 5, 4);
    expect(n).toMatchObject({ status: 'none', reason: 'no_result' });
    expect(n.message).toContain('Too small.');
  });

  it('says when the output jumps over the target', async () => {
    const step = await seek(
      curve((x) => (x < 12.3 ? 10 : 20)),
      5,
      15,
    );
    expect(step.status).toBe('jump');
    expect(step.jump.before.result).toBe(10);
    expect(step.jump.after.result).toBe(20);
    expect(step.message).toContain('jumps from 10 to 20');
    const cents = await seek(
      curve((x) => Math.round(x * 100) / 100),
      5,
      7.125,
    );
    expect(cents.status).toBe('jump');
    const whole = await seek(
      curve((x) => x * 10, { integer: true, min: 0, max: 100 }),
      5,
      75,
    );
    expect(whole).toMatchObject({
      status: 'jump',
      jump: { before: { value: 7, result: 70 }, after: { value: 8, result: 80 } },
    });
    expect(
      (
        await seek(
          curve((x) => 1 / (x - 3.21)),
          1,
          0,
        )
      ).status,
    ).toBe('jump');
    const loose = await seek(
      curve((x) => x * 10, { integer: true }),
      5,
      75,
      { tolerance: 5 },
    );
    expect(loose.status).toBe('found');
  });

  it('searches whole numbers and dates', async () => {
    const r = await seek(
      curve((x) => x * 10, { integer: true, min: 0, max: 1000 }),
      5,
      640,
    );
    expect(r.value).toBe(64);
    const days = defineFormula({
      ...meta,
      inputs: { d: f.date({ label: 'Day' }) },
      outputs: { n: f.integer({ label: 'N' }), later: f.date({ label: 'Later' }) },
      compute: ({ d }) => ({ n: daysBetween('2027-01-01', d), later: addDays(d, 10) }),
    });
    const a = await ok(days, { d: '2027-01-01' }, { type: 'seek', input: 'd', target: 100 });
    expect(a.value).toBe(addDays('2027-01-01', 100));
    const b = await ok(
      days,
      { d: '2027-01-01' },
      { type: 'seek', input: 'd', output: 'later', target: '2027-03-01' },
    );
    expect(b.value).toBe('2027-02-19');
  });

  it('finds an answer just inside the valid range', async () => {
    const g = curve((x) => {
      check(x <= 11.5, 'Too big.');
      return x;
    });
    expect((await seek(g, 10, 11.4)).value).toBeCloseTo(11.4, 4);
  });

  it('reports running out of work', async () => {
    const r = await ok(
      curve((x) => x ** 3 + Math.sin(x)),
      { x: 1 },
      { type: 'seek', input: 'x', target: 123456.789 },
      () => 150,
    );
    expect(r.status).toBe('limit');
    expect(r.closest).toBeDefined();
  });

  it('refuses what it cannot search', async () => {
    const q = { type: 'seek', input: 'hours', target: 1 };
    const base = { speed: 5, hours: 2 };
    expect((await bad(trip, base, { ...q, input: 'units' })).error).toContain('Sweep it');
    expect((await bad(trip, base, { ...q, output: 'solved' })).error).toContain('aims at');
    expect((await bad(trip, base, { ...q, input: 'rest' })).error).toContain("doesn't apply");
    expect((await bad(trip, base, { ...q, from: 5, to: 1 })).error).toContain('less than');
  });
});
