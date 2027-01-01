import { describe, expect, it } from 'vitest';
import half from '../../fixtures/formulas/math/half/formula';
import trip from '../../fixtures/formulas/physics/trip/formula';
import plan from '../../fixtures/kit/housing/plan/formula';
import curves from '../../fixtures/kit/stats/curves/formula';
import { specProblems } from '../build/check';
import { trusted } from '../build/trials';
import {
  borrow,
  borrowOutput,
  type Change,
  chartsOf,
  check,
  compose,
  countOf,
  defineFormula,
  evaluate,
  f,
  formatValue,
  initialInputs,
  LIMITS,
  leadOf,
  meets,
  prepare,
  resolve,
  resolved,
  type Spec,
  specsOf,
  withDefaults,
} from '../core';
import { fromMetric, measure, toMetric } from '../lib/units';
import { between, moved } from './convert';
import { edit, type Form, formOf, opening, reveal } from './follow';
import { changedQuery, linkInputs, runQuery } from './query';
import { conditionText, objectSchema } from './schema';

const { spec } = plan;
const start = initialInputs(spec);
const L = { label: 'X', min: -1e9, max: 1e9 };
const meta = { title: 'Case', summary: 'A case.', about: 'A case.', tags: [] };

/** One number that switches from unit `a` to unit `b`. */
function switched(a: string, b: string, v: number, more: object = {}, change: Change<number> = {}) {
  const inputs = specsOf({
    u: f.choice({ label: 'U', options: { a: 'A', b: 'B' }, default: 'a' }),
    x: f.number({ ...L, unit: a, ...more, follows: { u: { b: { unit: b, ...change } } } }),
  });
  const form = { inputs, examples: [] };
  const there = edit(form, { u: 'a', x: v }, 'u', 'b');
  return [there.x as number, edit(form, there, 'u', 'a').x as number];
}

describe('conditions', () => {
  it('compares, excludes, and joins', () => {
    expect(meets({ n: { above: 2, atMost: 5 } }, { n: 5 })).toBe(true);
    expect(meets({ n: { atLeast: 2, below: 5 } }, { n: 5 })).toBe(false);
    expect(meets({ n: { above: 2 } }, { n: null })).toBe(false);
    expect(meets({ d: { atLeast: '2027-01-01' } }, { d: '2027-03-01' })).toBe(true);
    expect(meets({ k: { not: ['a', 'b'] } }, { k: 'c' })).toBe(true);
    expect(meets({ k: { not: null } }, { k: null })).toBe(false);
    expect(meets([{ a: 1 }, { b: 2 }], { a: 0, b: 2 })).toBe(true);
    expect(conditionText([{ a: 1, b: { above: 3 } }, { c: { not: null } }])).toBe(
      '(a is 1 and b is above 3) or c is given',
    );
  });
  it('requires an input only while it applies', () => {
    expect(prepare(spec.inputs, { area: 50, floors: 3 })).toMatchObject({
      ok: true,
      inputs: { floors: null },
    });
    expect(prepare(spec.inputs, { area: 50, kind: 'house' })).toMatchObject({
      ok: false,
      field: 'floors',
    });
    const list = specsOf({
      on: f.boolean({ label: 'On', default: false }),
      xs: f.list({ label: 'Xs', of: f.text({ label: 'X' }), min: 1, when: { on: true } }),
    });
    expect(prepare(list, {})).toEqual({ ok: true, inputs: { on: false, xs: [] } });
    const s: any = objectSchema(spec.inputs, true);
    expect(s.required).toEqual(['area']);
    expect(s.properties.floors.description).toContain('Required when kind is house');
  });
  it('fills a revealed input from an example', () => {
    expect(edit(spec, start, 'kind', 'house')).toMatchObject({ floors: 2, rooms: ['Attic'] });
  });
  it('hides table columns', () => {
    const r = prepare(spec.inputs, { area: 50, loads: [{ what: 'A', kwh: 1, cop: 99 }] });
    expect(r).toMatchObject({ ok: true, inputs: { loads: [{ cop: 3 }] } });
    expect(formOf(spec.inputs, start).specs.loads.columns!.cop.off).toBe(true);
  });
  it('settles inputs that depend on an output', () => {
    const seen: number[] = [];
    const c = defineFormula({
      ...meta,
      inputs: {
        n: f.number({ ...L, default: 1 }),
        extra: f.number({ ...L, default: 0, when: { big: true } }),
      },
      outputs: { big: f.boolean({ label: 'Big' }), total: f.number({ label: 'T' }) },
      compute: ({ n, extra }) => {
        seen.push(extra);
        return { big: n > 5, total: n + extra };
      },
      examples: [],
    });
    expect(evaluate(c, { n: 1, extra: 10 })).toEqual({
      ok: true,
      outputs: { big: false, total: 1 },
    });
    expect(seen).toEqual([10, 0]);
    expect(evaluate(c, { n: 6, extra: 10 })).toMatchObject({ outputs: { total: 16 } });
    expect(formOf(c.spec.inputs, start, { big: false }).keys).toEqual(['n']);
    const form = { ...c.spec, computed: { big: true } };
    expect(reveal(form, { n: 6, extra: 0 }, { big: false })).toEqual({ n: 6, extra: 0 });
  });
});

describe('follows', () => {
  it('applies several inputs and rules in order', () => {
    const s = f.number({
      ...L,
      unit: 'm',
      follows: { a: { true: { unit: 'ft', label: 'A' } }, b: { true: { label: 'B' } } },
    }).spec;
    expect(resolve(s, { a: true, b: true })).toMatchObject({ unit: 'ft', label: 'B' });
    expect(withDefaults(spec.inputs, { kind: 'house', fuel: 'pump' }).power).toBe(70);
  });
  it('switches format and drops units', () => {
    const s = f.number({
      ...L,
      unit: 'kg',
      follows: { a: { p: { format: 'percent' }, n: { unit: '' } } },
    }).spec;
    expect(formatValue(resolve(s, { a: 'p' }), 5)).toBe('5%');
    expect(formatValue(resolve(s, { a: 'n' }), 5)).toBe('5');
  });
  it('lets outputs follow outputs', () => {
    const outputs = specsOf({
      k: f.boolean({ label: 'K' }),
      v: f.number({ label: 'V', follows: { k: { true: { unit: 'm' } } } }),
    });
    expect(resolved({ inputs: {}, outputs }, {}, { k: true }).outputs.v.unit).toBe('m');
  });
  it('formats prefixes and money rates', () => {
    expect(formatValue(f.number({ label: 'R', unit: 'Ω', si: true }).spec, 4700)).toBe('4.7 kΩ');
    expect(formatValue(f.number({ label: 'C', unit: 'F', si: true }).spec, 2.2e-6)).toBe('2.2 µF');
    expect(formatValue(f.money({ label: 'P', unit: '/kWh' }).spec, 0.12)).toBe('$0.12/kWh');
  });
  it('varies the solve count and drops the headline', () => {
    const form = {
      ...trip.spec,
      solve: { inputs: ['speed', 'distance', 'hours'], count: { stops: { false: 2, true: 1 } } },
    };
    const v = { ...initialInputs(trip.spec), speed: 10, distance: 20, hours: null };
    expect(countOf(form, v)).toBe(2);
    expect(edit(form, v, 'stops', true, ['speed'])).toMatchObject({ speed: 10, distance: null });
    const off = { ...form, solve: { ...form.solve, count: { stops: { false: 0, true: 2 } } } };
    expect(edit(off, v, 'hours', 2)).toMatchObject({ speed: 10, distance: 20, hours: 2 });
    expect(leadOf(curves.spec, {}, { people: 3 })).toBeUndefined();
    expect(chartsOf(curves.spec)).toHaveLength(4);
  });
});

describe('unit conversion', () => {
  it('converts known units both ways', () => {
    const [there, back] = switched('km', 'mi', 100);
    expect(there).toBeCloseTo(62.1371, 3);
    expect(back).toBeCloseTo(100, 3);
    expect(switched('°C', '°F', 20)[0]).toBe(68);
    expect(switched('sq ft', 'm²', 100)[0]).toBeCloseTo(9.2903, 3);
    expect(switched('W', 'dBm', 1)[0]).toBe(30);
    expect(switched('L/100 km', 'mpg', 10)[0]).toBeCloseTo(23.52, 1);
    expect(switched('plants/m²', 'plants/ft²', 10)[0]).toBeCloseTo(0.929, 3);
  });
  it('treats temperature differences without the offset', () => {
    expect(switched('°C', '°F', 10, { convert: 'difference' })[0]).toBe(18);
    expect(switched('°C', '°F', 10, { label: 'Temperature rise' })[0]).toBe(18);
  });
  it('keeps numbers that do not convert', () => {
    expect(switched('kg', 'm', 7)[0]).toBe(7);
    expect(switched('apples', 'pears', 7)[0]).toBe(7);
    expect(switched('m', 'ft', 7, { convert: false })[0]).toBe(7);
    expect(switched('m', 'ft', 7, {}, { convert: false })[0]).toBe(7);
    expect(switched('m', 'ft', 7, {}, { label: 'Other' })[0]).toBe(7);
    const u = (unit: string): Spec => ({ kind: 'number', label: 'X', unit });
    expect(between(u('rad'), u('ratio'))).toBeNull();
  });
  it('uses a declared factor', () => {
    expect(switched('a', 'b', 10, {}, { convert: 2.5 })).toEqual([25, 10]);
    expect(switched('a', 'b', 10, {}, { convert: [2, 5] })).toEqual([25, 10]);
  });
  it('converts lists and table columns', () => {
    const len = f.number({ ...L, unit: 'm', follows: { cm: { true: { unit: 'cm' } } } });
    const inputs = specsOf({
      cm: f.boolean({ label: 'cm', default: false }),
      xs: f.list({ label: 'Xs', of: len }),
      t: f.table({ label: 'T', columns: { len } }),
    });
    const v = { cm: false, xs: [1, 2], t: [{ len: 3 }] };
    expect(edit({ inputs, examples: [] }, v, 'cm', true)).toEqual({
      cm: true,
      xs: [100, 200],
      t: [{ len: 300 }],
    });
  });
});

describe('converting all or nothing', () => {
  const u = (unit: string): Spec => ({ kind: 'number', label: 'X', unit });
  const sw = (more: object = {}) =>
    f.choice({ label: 'U', options: { a: 'A', b: 'B' }, default: 'a', ...more });
  const len = f.number({ ...L, unit: 'km', follows: { u: { b: { unit: 'mi' } } } });
  const after = (other: any, v: any = 5) => {
    const inputs = specsOf({ u: sw(), x: len, y: other });
    return edit({ inputs, examples: [] }, { u: 'a', x: 10, y: v }, 'u', 'b');
  };
  const price = (change: Change<number>) => f.money({ ...L, follows: { u: { b: change } } });

  it('keeps every number when one of them cannot convert', () => {
    expect(after(price({ label: 'Per mile' }))).toEqual({ u: 'b', x: 10, y: 5 });
    expect(after(f.number({ ...L, unit: 'RSI', follows: { u: { b: { unit: 'R' } } } })).x).toBe(10);
    expect(
      after(f.text({ label: 'Pace', follows: { u: { b: { label: 'Pace/mi' } } } }), '5:00').x,
    ).toBe(10);
    const t = f.table({ label: 'T', columns: { p: price({ label: 'Per mile' }) } });
    expect(after(t, [{ p: 5 }]).x).toBe(10);
  });
  it('converts once the author settles the odd one out', () => {
    expect(after(price({ label: 'Per mile', convert: 1.6 }))).toEqual({ u: 'b', x: 6.21371, y: 8 });
    expect(after(price({ label: 'Per mile', convert: false }))).toEqual({
      u: 'b',
      x: 6.21371,
      y: 5,
    });
    expect(after(price({ help: 'Other help' })).x).toBe(6.21371);
  });
  describe('values at their default', () => {
    const door = f.number({
      ...L,
      unit: 'm',
      default: 0.8,
      follows: { u: { b: { unit: 'ft', default: 2.67 } } },
    });
    const wall = f.number({ ...L, unit: 'm', follows: { u: { b: { unit: 'ft' } } } });
    const make = (more: object = {}, first: Record<string, any> = {}): Form => ({
      inputs: specsOf({
        u: sw(more),
        x: door,
        y: door,
        w: wall,
        n: f.number({ ...L, default: 1 }),
        t: f.table({ label: 'T', columns: { d: door, e: wall } }),
      }),
      examples: [{ inputs: { w: 4, t: [{ d: 0.8, e: 2 }], ...first } }],
    });
    const form = make();
    const start = initialInputs(form);
    const declared = { u: 'b', x: 2.67, y: 2.67, w: 13.1234, n: 1, t: [{ d: 2.67, e: 6.56168 }] };

    it('move to the new defaults while nothing is changed, as links do', () => {
      const now = edit(form, start, 'u', 'b');
      expect(now).toEqual(declared);
      expect(opening(form, linkInputs(form, 'u=b'))).toEqual(declared);
      expect(opening(form, linkInputs(form, changedQuery(form, now)))).toEqual(declared);
      const back = edit(form, now, 'u', 'a');
      expect(back).toMatchObject({ x: 0.8, y: 0.8, t: [{ d: 0.8 }] });
      // Rounding left over from the round trip is no change either.
      expect(edit(form, back, 'u', 'b').x).toBe(2.67);
      // A field the switch doesn't touch, and a value put back, change nothing.
      expect(edit(form, { ...start, n: 7 }, 'u', 'b').x).toBe(2.67);
      expect(edit(form, edit(form, { ...start, y: 1 }, 'y', 0.8), 'u', 'b').x).toBe(2.67);
    });
    it('count the opening example as untouched', () => {
      const other = make({}, { y: 1 });
      const now = edit(other, initialInputs(other), 'u', 'b');
      expect([now.x, now.y]).toEqual([2.67, 3.28084]);
    });
    it('convert together once one of them is changed', () => {
      const now = edit(form, { ...start, y: 1 }, 'u', 'b');
      expect(now).toEqual({ ...declared, x: 2.62467, y: 3.28084, t: [{ d: 2.62467, e: 6.56168 }] });
      const again = opening(form, linkInputs(form, changedQuery(form, now)));
      expect(again).toEqual(now);
      const back = edit(form, again, 'u', 'a');
      expect(back.x).toBeCloseTo(0.8, 4);
      expect(back.y).toBe(1);
      expect(edit(form, { ...start, w: 5 }, 'u', 'b').x).toBe(2.62467);
      expect(edit(form, { ...start, t: [{ d: 0.8, e: 3 }] }, 'u', 'b')).toMatchObject({
        x: 2.62467,
        t: [{ d: 2.62467, e: 9.84252 }],
      });
      const off = make({ convert: false });
      expect(edit(off, { ...start, y: 1 }, 'u', 'b')).toMatchObject({ x: 2.67, y: 1 });
    });
  });
  it('fills cells that given rows leave out', () => {
    const form: Form = {
      inputs: specsOf({
        u: sw(),
        t: f.table({
          label: 'T',
          columns: {
            n: f.number({ ...L, default: 1, follows: { u: { b: { default: 5 } } } }),
            o: f.optional(f.number(L)),
          },
        }),
      }),
      examples: [{ inputs: { t: [{ n: 2 }] } }],
    };
    const q = `t=${encodeURIComponent('[{}]')}`;
    expect(opening(form, linkInputs(form, q)).t).toEqual([{ n: 1, o: null }]);
    expect(opening(form, linkInputs(form, `u=b&${q}`)).t).toEqual([{ n: 5, o: null }]);
    expect(edit(form, initialInputs(form), 't', [{}]).t).toEqual([{ n: 1, o: null }]);
  });
  it('obeys the input that switches', () => {
    const inputs = specsOf({ u: sw({ convert: false }), x: len });
    expect(edit({ inputs, examples: [] }, { u: 'a', x: 10 }, 'u', 'b').x).toBe(10);
  });
  it('turns conversion off when results would change', async () => {
    const make = (hidden: boolean, more: object = {}) =>
      defineFormula({
        ...meta,
        inputs: {
          u: sw(more),
          x: len,
          rate: f.optional(f.money({ label: 'Rate per unit', min: 0, max: 100 })),
        },
        outputs: {
          cost: f.money({ label: 'Cost' }),
          far: f.number({ label: 'Far', unit: 'km', follows: { u: { b: { unit: 'mi' } } } }),
        },
        compute: ({ u, x, rate }) => {
          const km = u === 'b' ? x * 1.609344 : x;
          return { cost: (hidden ? x : km) * (rate ?? 0), far: x };
        },
        examples: [{ title: 'One', inputs: { x: 10 }, outputs: {} }],
      });
    const judge = (c: ReturnType<typeof make>) =>
      trusted(c.spec, async (v) => {
        const r = evaluate(c, v);
        return r.ok ? r.outputs : null;
      });
    expect((await judge(make(false))).u.convert).toBeUndefined();
    expect((await judge(make(true))).u.convert).toBe(false);
    expect((await judge(make(true, { convert: true }))).u.convert).toBe(true);
    expect(
      (await trusted(spec, async (v) => (evaluate(plan, v) as any).outputs ?? null)).units.convert,
    ).toBeUndefined();
  });
  it('converts rpm as an angular speed', () => {
    expect(switched('rpm', 'rad/s', 600)[0]).toBeCloseTo(62.8319, 3);
    expect(switched('rpm', 'rev/s', 600)[0]).toBe(10);
  });
  it('leaves a far miss outside the bounds', () => {
    const b: Spec = { kind: 'number', label: 'X', min: 0.001, max: 1e9 };
    expect(moved(50, (x) => x / 1e6, b)).toBe(0.00005);
    expect(moved(0.00096, (x) => x, b)).toBe(0.00096);
    expect(moved(110.5, (x) => x, { ...b, max: 110 })).toBe(110);
    expect(moved(9.95, (x) => x, { ...b, min: 10 })).toBe(10);
  });
  it('keeps whole-number counts', () => {
    expect(switched('weeks', 'days', 2, { integer: true })).toEqual([2, 2]);
  });
  it('guesses temperature differences only from clear labels', () => {
    expect(switched('°C', '°F', 20, { label: 'Temperature at the top of the range' })[0]).toBe(68);
    expect(switched('°C', '°F', 20, { label: 'Temperature after heat loss' })[0]).toBe(68);
    expect(switched('°C', '°F', 50, { max: 100 }, { max: 180 })[0]).toBe(122);
    expect(switched('°C', '°F', 10, { label: 'Leaf minus air temperature' })[0]).toBe(18);
  });
  it('measures temperature differences consistently', () => {
    const gap = { convert: 'difference' } as const;
    for (const m of [
      measure('Temperature rise', '°C', '°F', { min: 0, max: 50, default: 10 }),
      measure('Warming', '°C', '°F', { min: 0, max: 50, default: 10, ...gap }),
    ]) {
      expect(resolve(m.spec, { units: 'us' })).toMatchObject({ min: 0, max: 90, default: 18 });
      const inputs = specsOf({
        units: f.choice({ label: 'U', options: { metric: 'M', us: 'U' }, default: 'metric' }),
        x: m,
      });
      expect(edit({ inputs, examples: [] }, { units: 'metric', x: 20 }, 'units', 'us').x).toBe(36);
    }
    expect(fromMetric(10, 'us', '°C', '°F', gap)).toBeCloseTo(18);
    expect(toMetric(18, 'us', '°C', '°F', gap)).toBeCloseTo(10);
  });
  it('keeps gauge pressure and apparent power apart', () => {
    expect(between(u('psig'), u('psia'))).toBeNull();
    expect(between(u('kVA'), u('kW'))).toBeNull();
    expect(between(u('bar g'), u('psig'))!(1)).toBeCloseTo(14.5038, 3);
    expect(between(u('kVA'), u('VA'))!(2)).toBe(2000);
    expect(between(u('bar'), u('psia'))!(1)).toBeCloseTo(14.5038, 3);
  });
});

describe('revealed inputs', () => {
  const form = (field: any): Form => ({
    inputs: specsOf({
      u: f.choice({ label: 'U', options: { a: 'A', b: 'B' }, default: 'a' }),
      on: f.boolean({ label: 'On', default: false }),
      x: field,
    }),
    examples: [{ inputs: {} }, { inputs: { u: 'b', on: true, x: 100 } }],
  });
  const o = { ...L, unit: 'm', when: { on: true }, follows: { u: { b: { unit: 'cm' } } } };
  const maybe = form(f.optional(f.number(o)));
  const must = form(f.number(o));
  it('borrows from another unit only for a required input', () => {
    expect(edit(maybe, initialInputs(maybe), 'on', true).x).toBeNull();
    expect(edit(must, initialInputs(must), 'on', true).x).toBe(1);
  });
  it('keeps an optional input blank when the form opens with it blank', () => {
    const blank = form(f.optional(f.number(o)));
    blank.examples = [{ inputs: { on: true } }, { inputs: { on: true, x: 7 } }];
    const away = edit(blank, initialInputs(blank), 'on', false);
    expect(edit(blank, away, 'on', true).x).toBeNull();
    blank.examples.unshift({ inputs: {} });
    expect(edit(blank, initialInputs(blank), 'on', true).x).toBe(7);
  });
  it('leaves optional inputs blank in links', () => {
    expect(linkInputs(maybe, 'u=b&on=true')).toEqual({ u: 'b', on: true });
    expect(linkInputs(must, 'u=b&on=true')).toEqual({ u: 'b', on: true, x: 100 });
    const now = { u: 'b', on: true, x: null };
    expect({ ...initialInputs(maybe), ...linkInputs(maybe, changedQuery(maybe, now)) }).toEqual(
      now,
    );
  });
  it('retries without an input that does not apply', () => {
    const c = defineFormula({
      ...meta,
      inputs: {
        lim: f.number({ label: 'Limit', min: 0, max: 1000, default: 50 }),
        late: f.number({ label: 'Late', min: 0, max: 1000, default: 5, when: { big: true } }),
      },
      outputs: { big: f.boolean({ label: 'Big' }), late: f.number({ label: 'Late' }) },
      compute: ({ lim, late }) => {
        check(lim <= 40 || late <= lim, 'Late must be at most Limit.', 'late');
        check(lim > 40 || late === 5, 'Late must be at most Limit.', 'late');
        return { big: lim > 40, late };
      },
      examples: [],
    });
    expect(evaluate(c, { lim: 30, late: 45 })).toEqual({
      ok: true,
      outputs: { big: false, late: 5 },
    });
    expect(evaluate(c, { lim: 3, late: 45 })).toEqual({
      ok: true,
      outputs: { big: false, late: 5 },
    });
    expect(evaluate(c, { lim: 50, late: 60 })).toMatchObject({ ok: false, field: 'late' });
    expect(evaluate(c, { lim: 50, late: 2000 })).toMatchObject({ ok: false, field: 'late' });
    expect(evaluate(c, { lim: 50, late: 45 })).toMatchObject({ outputs: { late: 45 } });
  });
});

describe('links', () => {
  const inputs = specsOf({
    lye: f.choice({ label: 'Lye', options: { naoh: 'NaOH', koh: 'KOH' }, default: 'naoh' }),
    purity: f.percent({
      label: 'Purity',
      min: 50,
      max: 100,
      default: 100,
      follows: { lye: { koh: { default: 90 } } },
    }),
  });
  const open = (s: Form, q: string) => ({ ...initialInputs(s), ...linkInputs(s, q) });
  const form = { inputs, examples: [{ inputs: { purity: 99 } }] };
  it('applies dependent defaults when a link changes the controlling input', () => {
    expect(linkInputs(form, 'lye=koh')).toEqual({ lye: 'koh', purity: 90 });
    expect(linkInputs(form, 'lye=naoh')).toEqual({ lye: 'naoh' });
    expect(linkInputs(form, 'lye=koh&purity=95')).toEqual({ lye: 'koh', purity: 95 });
    expect(linkInputs(form, '')).toEqual({});
  });
  it('converts units and fills revealed inputs', () => {
    expect(linkInputs(spec, 'units=us&kind=house')).toMatchObject({
      area: 538.196,
      floors: 2,
      power: 80,
    });
  });
  it('round-trips values that equal the opening ones', () => {
    const now = { lye: 'koh', purity: 99 };
    expect(open(form, changedQuery(form, now))).toEqual(now);
    expect(open(form, runQuery(form, { lye: 'koh' }))).toEqual({ lye: 'koh', purity: 90 });
    for (const e of spec.examples) {
      const want = withDefaults(spec.inputs, e.inputs);
      expect(withDefaults(spec.inputs, open(spec, changedQuery(spec, want)))).toEqual(want);
      expect(withDefaults(spec.inputs, open(spec, runQuery(spec, e.inputs as any)))).toEqual(want);
    }
  });
});

describe('compose', () => {
  const caller = (body: () => number) =>
    defineFormula({
      ...meta,
      inputs: { n: f.number({ ...L, default: 1 }) },
      outputs: { out: f.number({ label: 'Out' }) },
      compute: () => ({ out: body() }),
      examples: [],
    });
  it('runs another formula and places its refusals', () => {
    expect(compose(half, { value: 8 }).result).toBe(4);
    expect(
      evaluate(
        caller(() => compose(half, { value: 13 }, 'n').result),
        {},
      ),
    ).toEqual({
      ok: false,
      error: 'Thirteen is unlucky.',
      field: 'n',
    });
    expect(
      evaluate(
        caller(() => compose(half, { value: 5000 }, { value: 'n' }).result),
        {},
      ),
    ).toMatchObject({ ok: false, field: 'n' });
    expect(
      evaluate(
        caller(() => compose(half, { value: 13 }).result),
        {},
      ),
    ).toEqual({
      ok: false,
      error: 'Thirteen is unlucky.',
    });
  });
  it('bounds calls in one run', () => {
    const many = (k: number) =>
      caller(() => {
        for (let i = 0; i < k; i++) compose(half, { value: 1 });
        return 1;
      });
    expect(evaluate(many(LIMITS.calls), {}).ok).toBe(true);
    expect(evaluate(many(LIMITS.calls + 1), {})).toMatchObject({ ok: false, fault: true });
    expect(evaluate(many(1), {}).ok).toBe(true);
  });
  it('borrows fields without changing the original', () => {
    expect(borrow(half, 'value', { label: 'Amount', default: 2 }).spec).toMatchObject({
      label: 'Amount',
      max: 1000,
      default: 2,
    });
    expect(half.spec.inputs.value.label).toBe('Value');
    expect(borrowOutput(half, 'result').spec.label).toBe('Result');
  });
});

describe('checks', () => {
  const bad = (change: object, base = spec) =>
    specProblems({ ...base, ...change } as any).join('\n');
  const input = (k: string, change: object) =>
    bad({ inputs: { ...spec.inputs, [k]: { ...spec.inputs[k], ...change } } });
  it('validates dependencies and steps', () => {
    expect(bad({})).toBe('');
    expect(input('grant', { default: undefined })).toContain('depends on an output');
    expect(input('power', { follows: { eligible: { true: { max: 400 } } } })).toContain('follows');
    expect(input('floors', { when: { kind: { above: 1 } } })).toContain('above needs');
    expect(input('area', { follows: [{ when: { kind: 'house' }, convert: 0 }] })).toContain(
      'convert is',
    );
    expect(input('units', { convert: true })).toBe('');
    expect(input('units', { convert: 'difference' })).toContain('true or false');
    expect(input('area', { convert: true })).toContain('convert is');
    expect(bad({ steps: [spec.steps![0]] })).toContain('steps');
    expect(bad({ steps: [spec.steps![0], spec.steps![0]] })).toContain('in two steps');
    expect(bad({ layout: 'wide' })).toContain('layout');
    expect(
      bad(
        { solve: { inputs: ['speed', 'distance', 'hours'], count: { stops: { true: 1 } } } },
        trip.spec,
      ),
    ).toContain('solve.count for stops false');
  });
  it('validates views', () => {
    const chart = (c: object) => bad({ chart: c, moreCharts: undefined }, curves.spec);
    expect(chart({ type: 'venn', table: 'regions', sets: ['a'], value: 'n' })).toContain('2 to 4');
    expect(chart({ type: 'line', table: 'series', x: 'a', y: ['b'] })).toContain('takes no x');
    expect(
      chart({ type: 'line', table: 'curve', x: 't', y: ['s', 'seen'], group: 'arm' }),
    ).toContain('one y');
    expect(
      chart({ type: 'line', table: 'curve', x: 't', y: ['s'], handles: [{ x: 'view' }] }),
    ).toContain('handle view');
    expect(chart({ type: 'bar', table: 'curve', x: 't', y: ['s'], curve: 'step' })).toContain(
      'has no curve',
    );
    expect(chart({ type: 'tree', table: 'curve', label: 'arm', parent: 'nope' })).toContain(
      'parent nope',
    );
    expect(bad({ moreCharts: Array(4).fill(curves.spec.chart) }, curves.spec)).toContain(
      '1 to 4 charts',
    );
  });
});
