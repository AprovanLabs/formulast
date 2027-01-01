import { type Executor, SandboxError } from '@aprovan/rules-sandbox/host';
import { describe, expect, it } from 'vitest';
import growth from '../../../fixtures/formulas/finance/growth/formula';
import half from '../../../fixtures/formulas/math/half/formula';
import trip from '../../../fixtures/formulas/physics/trip/formula';
import plan from '../../../fixtures/kit/housing/plan/formula';
import {
  addDays,
  check,
  daysBetween,
  defineFormula,
  evaluate,
  type Formula,
  f,
  initialInputs,
  LIMITS,
  type Values,
  withDefaults,
} from '../../core';
import { timeSeconds, writeTime } from '../../core/clock';
import { RUN_LIMITS } from '../run';
import { adjustable, carried, pairable, rangeFor, sweepable, whatIf } from './index';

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

  it('keeps shared inputs unless asked to move those that follow', async () => {
    const base = { speed: 50, hours: 2, stops: true, rest: 10 };
    const q = { type: 'sweep', vary: [{ input: 'units' }], outputs: ['restTotal'] };
    const rest = (r: any) => r.rows.map((x: any) => x.outputs.restTotal);
    expect(rest(await ok(trip, base, q))).toEqual([10, 10]);
    const b = await ok(trip, base, { type: 'batch', rows: [{ units: 'us' }] });
    expect(b.rows[0].outputs.restTotal).toBe(10);
    const r: any = await whatIf(fake(trip).exec, { ...trip.spec, program: '' }, base, q, {
      follow: true,
    });
    expect(rest(r.result)).toEqual([10, 90]);
    expect(r.used[1].rest).toBe(90);
  });

  it('keeps a current value near a bound inside the default range', async () => {
    for (const [min, max, now] of [
      [50, 99.999, 99.9],
      [0.001, 100, 0.002],
      [1, 100, 99.5],
      [-10, 37, 36.9],
    ])
      for (const count of [4, 5, 10, 11]) {
        const s = { kind: 'number' as const, label: 'N', min, max };
        const r = rangeFor(growth.spec, 'balance', s, now, count);
        expect(r.from).toBeLessThanOrEqual(now);
        expect(r.to).toBeGreaterThanOrEqual(now);
        expect(r.from).toBeGreaterThanOrEqual(min);
        expect(r.to).toBeLessThanOrEqual(max);
      }
    const g = curve((x) => x, { min: 50, max: 99.999 });
    const r = await ok(g, { x: 99.9 }, { type: 'sweep', vary: [{ input: 'x' }] });
    const v = r.vary[0].values;
    expect(v[0]).toBeLessThanOrEqual(99.9);
    expect(v[v.length - 1]).toBeGreaterThanOrEqual(99.9);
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
    const year = { kind: 'number' as const, label: 'Year', min: 1000, max: 9999, integer: true };
    const y = rangeFor(
      { ...spec, examples: [{ title: 'E', inputs: { year: 2027 }, outputs: {} }] },
      'year',
      year,
      null,
      11,
    );
    expect(y.from).toBeLessThan(2027);
    expect(y.to).toBeGreaterThan(2027);
    expect(y.to - y.from).toBeLessThan(100);
    expect((2027 - y.from) % y.step).toBe(0);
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
    expect(calls.slice(0, 4)).toEqual([10, 50, 100, RUN_LIMITS.ticks]);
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
    const r: any = await ask(big, {}, { type: 'batch', rows: rows.slice(0, 20) });
    expect(r.result.stopped.reason).toBe('size');
    expect(r.used).toHaveLength(r.result.rows.length);
  });

  it('charges the full allowance for running out of memory', async () => {
    const exec: Executor = {
      fold: () => Promise.reject(new Error()),
      run: () => Promise.reject(new SandboxError('memory', 'no')),
    };
    const q = { type: 'batch', rows: [{ x: 1 }] };
    const r: any = await whatIf(exec, { ...id.spec, program: '' }, {}, q);
    expect(r.work).toBe(r.runs * (LIMITS.repeatOverhead + RUN_LIMITS.ticks!));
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

describe('measures and defaults', () => {
  const units = { m: 'Meters', km: 'Kilometers' };
  const convert = defineFormula({
    ...meta,
    inputs: {
      x: f.number({ label: 'X', default: 2 }),
      to: f.choice({ label: 'To', options: units, default: 'm' }),
    },
    outputs: {
      result: f.number({ label: 'Result' }),
      unit: f.text({ label: 'Target unit' }),
      fixed: f.number({ label: 'Fixed', unit: 'kg' }),
    },
    compute: ({ x, to }) => ({ result: to === 'm' ? x : x / 1000, unit: to, fixed: x }),
  });
  const pair = (formula: Formula, a: object, b: object) =>
    ok(formula, a, { type: 'compare', scenarios: [{ arguments: {} }, { arguments: b }] }).then(
      (r) => r.scenarios[1],
    );

  it('does not subtract results measured differently', async () => {
    const b = await pair(convert, {}, { to: 'km' });
    expect(b.change).toEqual({ fixed: 0 });
    expect(b.unlike).toEqual(['result']);
    expect((await pair(convert, {}, { x: 5 })).change.result).toBe(3);
    const r: any = await ask(convert, {}, { type: 'sweep', vary: [{ input: 'to' }] });
    expect(r.mixed).toEqual(['result']);

    const bare = defineFormula({
      ...meta,
      inputs: {
        from: f.choice({ label: 'From', options: units, default: 'm' }),
        to: f.choice({ label: 'To', options: units, default: 'm' }),
      },
      outputs: { result: f.number({ label: 'Result' }) },
      compute: ({ to }) => ({ result: to === 'm' ? 1000 : 1 }),
    });
    expect((await pair(bare, {}, { to: 'km' })).unlike).toEqual(['result']);
    expect((await pair(bare, {}, { from: 'km' })).change).toEqual({ result: 0 });

    const priced = defineFormula({
      ...meta,
      inputs: { area: f.choice({ label: 'Area', options: { ft: 'Feet', m: 'Meters' } }) },
      outputs: {
        price: f.money({
          label: 'Price per square foot',
          follows: { area: { m: { label: 'Price per square meter' } } },
        }),
        total: f.money({
          label: 'Total',
          follows: { area: { m: { label: 'Grand total' } } },
        }),
      },
      compute: ({ area }) => ({ price: area === 'm' ? 10 : 1, total: 5 }),
    });
    const c = await pair(priced, { area: 'ft' }, { area: 'm' });
    expect(c.unlike).toEqual(['price']);
    expect(c.change).toEqual({ total: 0 });
  });

  it('chooses a default output that has a value', async () => {
    const g = defineFormula({
      ...meta,
      inputs: { x: f.number({ label: 'X', min: 0, max: 100 }) },
      outputs: { empty: f.optional(f.number({ label: 'Empty' })), y: f.number({ label: 'Y' }) },
      compute: ({ x }) => ({ empty: null, y: x * 2 }),
    });
    const r: any = await ask(
      g,
      { x: 10 },
      { type: 'sweep', vary: [{ input: 'x', values: [1, 2] }] },
    );
    expect(r.result.rows[1].outputs).toEqual({ y: 4 });
    expect(r.runs).toBe(2);
    expect(await seek(g, 10, 50)).toMatchObject({ status: 'found', output: 'y', value: 25 });
    const t = await ok(
      trip,
      { distance: 100, hours: 2 },
      { type: 'sweep', vary: [{ input: 'hours' }] },
    );
    expect(Object.keys(t.rows[0].outputs)).toEqual(['outSpeed']);
  });
});

describe('seek over hard ranges', () => {
  const huge = { min: 0, max: 1e12 };

  it('never calls a far-off value found', async () => {
    const cases: [(x: number) => number, number, number, object][] = [
      [(x) => 60684.23 - x, 50000, 0, { from: 0 }],
      [(x) => x ** 64, 2, 1000, {}],
      [(x) => (x * x) / 0.648, 54, 4950, { from: 0, to: 1e6 }],
      [(x) => x / 1.609344, 5, 10, { from: 0 }],
      [(x) => x / 1.609344, 5, 10, { to: 1e12 }],
      [(x) => (x - 7.77) * 1e9, 5, 0, { from: 0, to: 1e12 }],
      [(x) => Math.exp(-x), 5, 1e-40, { from: 0 }],
    ];
    for (const [g, x, target, more] of cases) {
      const r = await seek(curve(g, huge), x, target, more);
      expect(r.status, r.message).toBe('found');
      const room = target ? 1.0001e-7 * Math.abs(target) : 1e-7 * Math.abs(g(x));
      expect(Math.abs(g(r.value) - target)).toBeLessThanOrEqual(room);
      expect(r.result).toBe(g(r.value));
      expect(r.others).toBeUndefined();
    }
    // Rounding can keep a smooth curve from a target far below its scale.
    const noisy = await seek(
      curve((x) => (x - 7.77) * 1e9, huge),
      5,
      1e-3,
    );
    expect(noisy).toMatchObject({ status: 'none', reason: 'between' });
    expect(noisy.closest.value).toBeCloseTo(7.77, 6);
    // A tiny target on whole numbers still needs its own answer.
    const tail = (x: number) => 0.5 ** x;
    const r = await seek(curve(tail, { integer: true, min: 0, max: 1000 }), 8, tail(130));
    expect(r).toMatchObject({ status: 'found', value: 130 });
  });

  it('finds answers inside wide and one-sided ranges', async () => {
    const pay = curve((x) => {
      check(x <= 400000, 'Too much.');
      return 3300 - x * 0.007;
    }, huge);
    const log = curve(Math.log10, { min: 1e-9, max: 1e15 });
    const ranges = [{ from: 0 }, { to: 1e12 }, { from: 0, to: 1e12 }];
    for (const more of ranges) {
      const r = await seek(pay, 40000, 2900, more);
      expect(r.status, r.message).toBe('found');
      expect(r.value).toBeCloseTo(400 / 0.007, 0);
    }
    for (const more of [{ from: 1 }, { to: 1e15 }, { from: 1e-9, to: 1e15 }]) {
      const r = await seek(log, 500, 3, more);
      expect(r.status, r.message).toBe('found');
      expect(r.value).toBeCloseTo(1000, 2);
    }
    const far = await seek(log, 500, 9, { from: 1e6, to: 1e15 });
    expect(far.status, far.message).toBe('found');
  });

  it('looks past a reset for a real answer', async () => {
    const days = defineFormula({
      ...meta,
      inputs: { d: f.date({ label: 'Day' }) },
      outputs: { n: f.integer({ label: 'N' }) },
      compute: ({ d }) => ({ n: daysBetween(`${d.slice(0, 4)}-01-01`, d) + 1 }),
    });
    const q = { type: 'seek', input: 'd' };
    expect((await ok(days, { d: '2027-12-25' }, { ...q, target: 100 })).value).toBe('2028-04-09');
    const mid = await ok(days, { d: '2027-06-10' }, { ...q, target: 300 });
    expect(mid.value).toBe('2027-10-27');
    for (const o of mid.others ?? []) expect(o.from.slice(0, 4)).toBe(o.to.slice(0, 4));

    const clock = defineFormula({
      ...meta,
      inputs: { t: f.time({ label: 'Start' }) },
      outputs: { end: f.time({ label: 'End' }) },
      compute: ({ t }) => ({ end: writeTime((timeSeconds(t) + 3600) % 86400) }),
    });
    const c = await ok(clock, { t: '22:00' }, { type: 'seek', input: 't', target: '00:30' });
    expect(c).toMatchObject({ status: 'found', value: '23:30' });

    const moon = await seek(
      curve((x) => x % 29.53, { min: 0, max: 1e5 }),
      2900 + 25,
      17.3,
    );
    expect(moon.status, moon.message).toBe('found');
    expect(Math.abs((moon.value % 29.53) - 17.3)).toBeLessThan(1e-4);

    // A step nearby and a smooth crossing further off.
    const odd = curve((x) => (x >= 36 ? 2000 : x >= 20 ? 100 * x - 1300 : 700), {
      integer: true,
      min: 1,
      max: 120,
    });
    expect((await seek(odd, 34, 1200)).value).toBe(25);
  });

  it('searches inputs accepted only at fixed intervals', async () => {
    const price = (x: number) => 1000 - 7 * x + 0.01 * x * x;
    for (const every of [0.5, 0.25, 1 / 12]) {
      const g = curve(
        (x) => {
          check(Math.abs(x / every - Math.round(x / every)) < 1e-8, 'Whole periods only.');
          return price(x);
        },
        { min: 0.25, max: 100 },
      );
      const r = await seek(g, 10, price(13), { tolerance: 0.01 });
      expect(r.status, r.message).toBe('found');
      expect(r.value).toBeCloseTo(13, 6);
      const miss = await seek(g, 10, price(13) - 3.3 * every);
      expect(miss.status, miss.message).toBe('jump');
    }
    const hole = curve(
      (x) => {
        check(x < 10 || x > 20, 'Not between 10 and 20.');
        return x;
      },
      { min: 0, max: 100 },
    );
    const h = await seek(hole, 5, 15);
    expect(h).toMatchObject({ status: 'none', reason: 'between' });
    expect(h.message).not.toContain('only reaches');
  });

  it('refuses a zero tolerance for continuous values', async () => {
    const g = curve((x) => x / 3);
    const e = await bad(g, { x: 5 }, { type: 'seek', input: 'x', target: 1.1, tolerance: 0 });
    expect(e.error).toContain('tolerance must be above 0');
    const whole = curve((x) => x * 2, { integer: true });
    expect((await seek(whole, 5, 20, { tolerance: 0 })).value).toBe(10);
    const fine = await seek(g, 5, 1.1, { tolerance: 1e-30 });
    expect(fine.status).not.toBe('jump');
  });
});

describe('seek edge cases', () => {
  const pay = (r: number) => (300000 * (r / 1200)) / (1 - (1 + r / 1200) ** -360);

  it('does not list the answer as another crossing', async () => {
    const g = curve(pay, { min: 0.01, max: 100 });
    for (const target of [1500, 1600, 1700, 2000, 2157, 2500, 3333])
      for (const more of [{}, { from: 1, to: 20 }]) {
        const r = await seek(g, 6, target, more);
        expect(r.status).toBe('found');
        expect(r.others).toBeUndefined();
      }
  });

  it('accepts rounding noise at a target of zero', async () => {
    // Differences of large sums carry noise.
    const g = curve((x) => 3e9 + 1.0467 * (456347.0852 - x) - 3e9, { min: 1, max: 1e10 });
    const r = await seek(g, 450000, 0);
    expect(r.status, r.message).toBe('found');
    expect(r.value).toBeCloseTo(456347.0852, 3);
    const h = curve((x) => 5000 * (350.7 / (350.7 + x) - 0.5), { min: 0.1, max: 1e9 });
    const w = await seek(h, 350, 0);
    expect(w.status, w.message).toBe('found');
    expect(w.value).toBeCloseTo(350.7, 6);
  });

  it('reaches answers near a distant limit of validity', async () => {
    const g = curve(
      (x) => {
        check(x < 242.75, 'Too much.');
        return 242.75 - x;
      },
      { min: 0, max: 1e9 },
    );
    for (const target of [100, 20, 1]) {
      const r = await seek(g, 0.3, target);
      expect(r.status, r.message).toBe('found');
      expect(r.value).toBeCloseTo(242.75 - target, 4);
    }
  });

  it('keeps searching past a pole', async () => {
    const g = curve((x) => (10 * x) / (x - 10), { min: 0.01, max: 1e6 });
    const r = await seek(g, 30, 11);
    expect(r.status, r.message).toBe('found');
    expect(r.value).toBeCloseTo(110, 4);
    const none = await seek(g, 30, 5);
    expect(none.status).toBe('jump');
    expect(none.closest.result).toBeCloseTo(10, 2);
    expect(none.message).toContain('The closest is 10');
  });
});

describe('telling units from other text', () => {
  const second = (formula: Formula, a: object, b: object) =>
    ok(formula, a, { type: 'compare', scenarios: [{ arguments: {} }, { arguments: b }] }).then(
      (r) => r.scenarios[1],
    );

  it('ignores text that only mentions units or scale', async () => {
    for (const label of [
      'In other units',
      'Unit normal',
      'Returns to scale',
      'Rating (IIW scale)',
    ]) {
      const g = defineFormula({
        ...meta,
        inputs: { x: f.number({ label: 'X' }) },
        outputs: { y: f.number({ label: 'Y' }), note: f.text({ label }) },
        compute: ({ x }) => ({ y: x, note: `about ${x}` }),
      });
      expect((await second(g, { x: 1 }, { x: 2 })).change).toEqual({ y: 1 });
    }
  });

  it('applies a named unit only to its own output', async () => {
    const g = defineFormula({
      ...meta,
      inputs: { x: f.number({ label: 'X' }) },
      outputs: {
        left: f.number({ label: 'Left' }),
        rate: f.number({ label: 'Rate constant k' }),
        kUnit: f.text({ label: 'Unit of k' }),
      },
      compute: ({ x }) => ({ left: x, rate: x, kUnit: `u${x}` }),
    });
    const b = await second(g, { x: 1 }, { x: 2 });
    expect(b.change).toEqual({ left: 1 });
    expect(b.unlike).toEqual(['rate']);
  });

  it('trusts a declared unit that stays the same', async () => {
    const kinds = { a: 'A', b: 'B' };
    const g = defineFormula({
      ...meta,
      inputs: {
        units: f.choice({ label: 'Units', options: kinds, default: 'a' }),
        from: f.choice({ label: 'Kind in the recipe', options: kinds, default: 'a' }),
        to: f.choice({ label: 'Kind you have', options: kinds, default: 'a' }),
      },
      outputs: {
        water: f.number({
          label: 'Water in the tank',
          unit: 'L',
          follows: { units: { b: { label: 'Water in liters' } } },
        }),
        packets: f.number({ label: 'In packets' }),
        grade: f.number({
          label: 'Grade',
          follows: { to: { b: { label: 'Grade (combined density)' } } },
        }),
      },
      compute: () => ({ water: 5, packets: 2, grade: 3 }),
    });
    const b = await second(g, {}, { units: 'b', to: 'b' });
    expect(b.change).toEqual({ water: 0, packets: 0, grade: 0 });
    expect(b.unlike).toBeUndefined();
  });
});

describe('dependent fields', () => {
  const page = async (formula: Formula, inputs: object, q: object) => {
    const r = await whatIf(fake(formula).exec, { ...formula.spec, program: '' }, inputs, q, {
      follow: true,
    });
    if (!r.ok) throw new Error(r.error);
    return r as typeof r & { result: any };
  };
  const flat = initialInputs(plan.spec);
  const house = withDefaults(plan.spec.inputs, plan.spec.examples[1].inputs);

  it('converts units and fills revealed inputs as the form does', async () => {
    const s = await page(plan, flat, { type: 'sweep', vary: [{ input: 'units' }] });
    expect(s.used[1].area).toBeCloseTo(538.2, 0);

    const b = await page(plan, flat, {
      type: 'batch',
      rows: [{ units: 'us' }, { units: 'us', area: 900 }, { kind: 'house' }, { units: 7 }],
    });
    expect(b.used[0].area).toBeCloseTo(538.2, 0);
    expect(b.used[1].area).toBe(900);
    expect(b.used[2]).toMatchObject({ floors: 2, power: 80 });
    expect(b.result.succeeded).toBe(3);

    const c = await page(plan, flat, {
      type: 'compare',
      scenarios: [{ arguments: {} }, { arguments: { units: 'us' } }],
    });
    expect(c.result.scenarios[1].inputs.area).toBeCloseTo(538.2, 0);
    expect(carried(plan.spec, 'area', 100, flat, { ...flat, units: 'us' })).toBeCloseTo(1076.4, 0);
    expect(carried(plan.spec, 'power', 100, flat, { ...flat, units: 'us' })).toBeNull();

    // Without `follow`, shared inputs stay as given.
    const raw: any = await ask(plan, flat, { type: 'batch', rows: [{ units: 'us', area: 200 }] });
    expect(raw.used[0].area).toBe(200);
  });

  it('keeps an input off the same sweep as the one that sets its unit or meaning', async () => {
    const both = (g: Formula, a: string, b: string, now: Values) => {
      const r = pairable(g.spec, a, b, now);
      expect(pairable(g.spec, b, a, now)).toBe(r);
      return r;
    };
    expect(both(plan, 'area', 'units', flat)).toBe(false);
    expect(both(plan, 'area', 'units', { ...flat, units: 'us', area: 500 })).toBe(false);
    expect(both(plan, 'area', 'power', flat)).toBe(true);
    // A new default alone leaves the meaning as it was.
    expect(both(plan, 'price', 'fuel', flat)).toBe(true);
    expect(both(plan, 'power', 'kind', house)).toBe(true);

    const opts = { a: 'A', b: 'B' };
    const g = defineFormula({
      ...meta,
      inputs: {
        mode: f.choice({ label: 'Mode', options: opts, default: 'a' }),
        sub: f.choice({
          label: 'Sub',
          options: opts,
          default: 'a',
          follows: { mode: { b: { default: 'b' } } },
        }),
        n: f.number({ label: 'N', min: 0, max: 100, default: 5 }),
        named: f.number({ label: 'P', default: 1, follows: { mode: { b: { label: 'Q' } } } }),
        share: f.number({
          label: 'S',
          default: 1,
          follows: { mode: { b: { format: 'percent' } } },
        }),
        times: f.number({ label: 'T', default: 1, follows: { sub: { b: { convert: 10 } } } }),
        far: f.number({
          label: 'F',
          unit: 'm',
          default: 1,
          follows: [{ when: { n: { above: 50 } }, unit: 'km' }],
        }),
        kept: f.number({
          label: 'K',
          unit: 'm',
          default: 1,
          follows: { mode: { b: { unit: 'm', max: 9, help: 'Help.' } } },
        }),
      },
      outputs: { y: f.number({ label: 'Y' }) },
      compute: ({ n }) => ({ y: n }),
    });
    const now = withDefaults(g.spec.inputs, {});
    for (const k of ['named', 'share', 'times']) expect(both(g, k, 'mode', now)).toBe(false);
    expect(both(g, 'far', 'n', now)).toBe(false);
    expect(both(g, 'kept', 'mode', now)).toBe(true);

    // Without `follow`, the same pair still runs.
    const r = await ok(plan, flat, {
      type: 'sweep',
      vary: [{ input: 'area', values: [200, 300] }, { input: 'units' }],
    });
    expect(r.rows).toHaveLength(4);
  });

  it('judges conditions on outputs in every mode', async () => {
    expect(sweepable(plan.spec, house, { eligible: true })).toContain('grant');
    expect(adjustable(plan.spec, house, { eligible: true })).toContain('grant');
    expect(sweepable(plan.spec, flat, { eligible: false })).not.toContain('grant');

    const sweep = { type: 'sweep', vary: [{ input: 'grant', values: [0, 1200] }] };
    const s = await ok(plan, house, sweep);
    expect(s.rows[0].outputs.cost - s.rows[1].outputs.cost).toBeCloseTo(100);
    expect((await bad(plan, flat, sweep)).error).toContain("doesn't apply");
    const two = await ok(plan, house, {
      type: 'sweep',
      vary: [
        { input: 'grant', values: [0, 100] },
        { input: 'fuel', values: ['gas', 'pump'] },
      ],
    });
    expect(two.rows).toHaveLength(4);
    const opened = await ok(
      plan,
      { ...house, fuel: 'gas' },
      {
        type: 'sweep',
        vary: [
          { input: 'grant', values: [0, 100] },
          { input: 'fuel', values: ['gas', 'pump'] },
        ],
      },
    );
    expect(opened.vary[0].input).toBe('grant');

    const g = await ok(plan, house, {
      type: 'seek',
      input: 'grant',
      target: s.rows[1].outputs.cost,
    });
    expect(g.status).toBe('found');
    expect(g.value).toBeCloseTo(1200, 0);
    expect((await bad(plan, flat, { type: 'seek', input: 'grant', target: 5 })).error).toContain(
      "doesn't apply",
    );

    const c = await ok(plan, flat, {
      type: 'compare',
      scenarios: [{ arguments: {} }, { arguments: { grant: 500 } }],
    });
    expect(c.differs).toEqual([]);
    const b: any = await ask(plan, flat, { type: 'batch', rows: [{ grant: -5 }] });
    expect(b.result.succeeded).toBe(1);
    expect(b.used[0].grant).toBe(0);
  });

  const scaled = defineFormula({
    ...meta,
    inputs: {
      x: f.number({ label: 'X', min: 0, max: 100, default: 5 }),
      mode: f.choice({ label: 'Mode', options: { a: 'A', b: 'B' }, default: 'a' }),
      y: f.number({ label: 'Y', min: 0, max: 10, when: { mode: 'b' } }),
      z: f.number({
        label: 'Z',
        min: 0,
        max: 10,
        default: 1,
        follows: [{ when: { x: { above: 10 } }, max: 50, default: 20 }],
      }),
    },
    outputs: {
      big: f.boolean({ label: 'Big' }),
      len: f.number({
        label: 'Length',
        unit: 'm',
        follows: { big: { true: { unit: 'km' } } },
      }),
      share: f.number({
        label: 'Share',
        follows: { mode: { b: { format: 'percent' } } },
      }),
    },
    compute: ({ x, y, z }) => ({
      big: x > 10,
      len: x > 10 ? x / 10 + (y ?? 0) : x + (y ?? 0) + z * 0,
      share: x,
    }),
    examples: [{ title: 'B', inputs: { mode: 'b', y: 3 }, outputs: { big: false } }],
  });

  it('follows units and formats that depend on outputs or inputs', async () => {
    const c: any = await ask(
      scaled,
      {},
      {
        type: 'compare',
        scenarios: [{ arguments: {} }, { arguments: { x: 20, mode: 'b', y: 1 } }],
        outputs: ['len', 'share'],
      },
    );
    expect(c.result.scenarios[1].unlike).toEqual(['len', 'share']);
    expect(c.reads).toEqual([{ big: false }, { big: true }]);

    const g: any = await ask(
      scaled,
      { x: 5 },
      { type: 'seek', input: 'x', output: 'len', target: 8 },
    );
    expect(g.result).toMatchObject({ status: 'found', value: 8 });
    // 3 km is no answer for a target in meters.
    const far: any = await ask(
      scaled,
      { x: 20 },
      {
        type: 'seek',
        input: 'x',
        output: 'len',
        target: 5,
        from: 0,
        to: 30,
      },
    );
    expect(far.result.status).toBe('none');
    expect(far.reads[0]).toEqual({ big: true });
  });

  it('moves dependents during a seek and across two axes', async () => {
    const g = await page(scaled, withDefaults(scaled.spec.inputs, {}), {
      type: 'seek',
      input: 'x',
      output: 'share',
      target: 30,
    });
    expect(g.used[0].z).toBe(20);

    const two = await ok(
      scaled,
      {},
      {
        type: 'sweep',
        vary: [
          { input: 'y', values: [1, 2] },
          { input: 'mode', values: ['a', 'b'] },
        ],
      },
    );
    expect(two.rows).toHaveLength(4);
    const wide = await ok(
      scaled,
      {},
      {
        type: 'sweep',
        vary: [
          { input: 'x', values: [20, 30] },
          { input: 'z', values: [15, 40] },
        ],
      },
    );
    expect(wide.rows.every((r: any) => r.outputs)).toBe(true);
  });
});
