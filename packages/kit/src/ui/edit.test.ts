import { describe, expect, it } from 'vitest';
import trip from '../../fixtures/formulas/physics/trip/formula';
import {
  evaluate,
  f,
  formatValue,
  initialInputs,
  leadOf,
  prepare,
  resolved,
  specsOf,
  withDefaults,
} from '../core';
import { createSearch, entryOf, fromQuery, objectSchema, runQuery } from '../runtime';
import { edit, formOf } from '../runtime/follow';
import { readNumber, readNumbers } from './edit';

const { spec } = trip;
const start = initialInputs(spec);

describe('reading numbers', () => {
  it('accepts everyday spellings', () => {
    expect(readNumber(' $1,200.50 ')).toBe(1200.5);
    expect(readNumber('6%')).toBe(6);
    expect(readNumber('abc')).toBeNaN();
  });
  it('tells separators from thousands', () => {
    expect(readNumbers('1,2,3')).toEqual([1, 2, 3]);
    expect(readNumbers('100,200,300')).toEqual([100, 200, 300]);
    expect(readNumbers('1, 2, 3,')).toEqual([1, 2, 3]);
    expect(readNumbers('1,200; 3,400')).toEqual([1200, 3400]);
    expect(readNumbers('1,200, 3,400.5, 80')).toEqual([1200, 3400.5, 80]);
    expect(readNumbers('$1,200\n$2,500')).toEqual([1200, 2500]);
    expect(readNumbers('1,2 3,4')).toEqual([1, 2, 3, 4]);
    expect(readNumbers('')).toEqual([]);
  });
});

describe('formatting', () => {
  const pct = f.percent({ label: 'P' }).spec;
  it('keeps small and near-full percentages apart', () => {
    expect(formatValue(pct, 0.00123)).toBe('0.0012%');
    expect(formatValue(pct, 0.05)).toBe('0.05%');
    expect(formatValue(pct, 0)).toBe('0%');
    expect(formatValue(pct, 99.999)).toBe('99.999%');
    expect(formatValue(pct, 99.99999999999999)).toBe('100%');
    expect(formatValue(pct, 100)).toBe('100%');
  });
  it('leaves separators out of years and codes', () => {
    expect(formatValue(f.integer({ label: 'Year' }).spec, 2027)).toBe('2027');
    expect(formatValue(f.integer({ label: 'Year' }).spec, 30)).toBe('30');
    expect(formatValue(f.integer({ label: 'Years' }).spec, 2027)).toBe('2,027');
    expect(formatValue(f.integer({ label: 'Stamp', grouping: false }).spec, 1700000000)).toBe(
      '1700000000',
    );
  });
});

describe('dependent fields', () => {
  it('ignores inputs that do not apply', () => {
    const r = prepare(spec.inputs, { speed: 10, hours: 1, rest: 999 });
    expect(r).toMatchObject({ ok: true, inputs: { rest: 10 } });
    expect(r.ok && Object.keys(r.inputs)).toEqual(Object.keys(spec.inputs));
  });
  it('applies bounds and defaults of the chosen case', () => {
    expect(prepare(spec.inputs, { units: 'us', speed: 250, hours: 1 })).toMatchObject({
      ok: false,
      field: 'speed',
    });
    expect(evaluate(trip, { units: 'us', speed: 10, hours: 1, stops: true })).toMatchObject({
      outputs: { restTotal: 90 },
    });
    expect(withDefaults(spec.inputs, { units: 'us' }).rest).toBe(90);
    expect(resolved(spec, { units: 'us' }).outputs.path.columns!.gone.unit).toBe('mi');
  });
  it('fills table cells left out', () => {
    expect(start.legs).toEqual([{ share: 1, name: null }]);
    expect(prepare(spec.inputs, { legs: [{}] })).toMatchObject({
      inputs: { legs: [{ share: 0.5, name: null }] },
    });
  });
  it('picks the headline', () => {
    const out = { solved: 'outSpeed', outDistance: 1, outSpeed: 2, outHours: 3 };
    expect(leadOf(spec, start, out)).toBe('outSpeed');
    const map = { ...spec, headline: { units: { us: 'outHours' } } };
    expect(leadOf(map, { units: 'us' }, out)).toBe('outHours');
    expect(leadOf(map, start, out)).toBe('solved');
    const plain = { outputs: { a: spec.outputs.outHours, b: spec.outputs.outSpeed } };
    expect(leadOf(plain, {}, { a: null, b: 1 })).toBe('b');
    expect(leadOf({ outputs: { path: spec.outputs.path } }, {}, { path: [] })).toBeUndefined();
  });
  it('describes every case in one schema', () => {
    const s = objectSchema(spec.inputs);
    expect(s.properties.rest).toMatchObject({ minimum: 0, maximum: 120 });
    expect(s.properties.rest.default).toBeUndefined();
    expect(s.required).toEqual([]);
    expect(s.properties.rest.description).toContain('When units is us: from 0 to 120, default 90.');
    expect(s.properties.legs.items.required).toEqual([]);
  });
  it('reads links against the chosen case', () => {
    const given = { units: 'us', speed: 10, hours: 1, stops: true };
    const q = runQuery(spec, given);
    expect({ ...start, ...fromQuery(spec.inputs, q, start) }).toEqual(
      withDefaults(spec.inputs, given),
    );
    expect(fromQuery(spec.inputs, 'rest=100')).toEqual({});
  });
  it('finds formulas by option labels', () => {
    const search = createSearch([entryOf('trip', 'physics', spec)]);
    expect(search.find('imperial')).toHaveLength(1);
  });
});

describe('editing', () => {
  it('clears the oldest of a solve group', () => {
    const a = edit(spec, start, 'distance', 50);
    expect(a).toMatchObject({ speed: 250, hours: null, distance: 50 });
    const b = edit(spec, a, 'hours', 1, ['speed', 'distance']);
    expect(b).toMatchObject({ speed: null, hours: 1, distance: 50 });
    expect(edit(spec, b, 'hours', 2)).toMatchObject({ hours: 2, distance: 50 });
  });
  it('moves untouched values to the new default', () => {
    const on = edit(spec, start, 'stops', true);
    expect(edit(spec, on, 'units', 'us').rest).toBe(90);
    expect(edit(spec, { ...on, rest: 20 }, 'units', 'us').rest).toBe(20);
    expect(edit(spec, { ...on, units: 'us', rest: 100 }, 'units', 'metric').rest).toBe(10);
  });
  it('fills a revealed field from an example and follows chains', () => {
    const form = {
      inputs: specsOf({
        mode: f.choice({ label: 'Mode', options: { a: 'A', b: 'B' }, default: 'a' }),
        extra: f.boolean({ label: 'Extra', default: false, when: { mode: 'b' } }),
        size: f.optional(f.number({ label: 'Size', min: 0, max: 9, when: { extra: true } })),
      }),
      examples: [{ inputs: {} }, { inputs: { mode: 'b', extra: true, size: 4 } }],
    };
    const open = edit(form, edit(form, initialInputs(form), 'mode', 'b'), 'extra', true);
    expect(open.size).toBe(4);
    expect(formOf(form.inputs, open).keys).toEqual(['mode', 'extra', 'size']);
    expect(formOf(form.inputs, edit(form, open, 'mode', 'a')).keys).toEqual(['mode']);
  });
});
