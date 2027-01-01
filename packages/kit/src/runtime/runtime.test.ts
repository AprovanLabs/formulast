import { describe, expect, it } from 'vitest';
import { f, initialInputs, prepare, specsOf, withDefaults } from '../core';
import {
  bridgeFor,
  createSearch,
  type Entry,
  fitting,
  fromQuery,
  objectSchema,
  runQuery,
  toolName,
  toQuery,
} from './index';

const e = (id: string, category: string, title: string, tags: string[], summary = ''): Entry => ({
  id,
  category,
  title,
  tags,
  summary,
  terms: '',
});
const search = createSearch([
  e('loan-payment', 'finance', 'Loan payment', ['amortization'], 'Monthly payment on a loan.'),
  e('compound-interest', 'finance', 'Compound interest', ['savings'], 'How savings grow.'),
  e('body-mass-index', 'health', 'Body mass index', ['bmi']),
  e('tip', 'everyday', 'Tip split', ['restaurant'], 'Split a bill.'),
]);
const ids = (q: string, c?: string) => search.find(q, c).map((x) => x.id);

describe('search', () => {
  it('ranks and filters', () => {
    expect(ids('loan')[0]).toBe('loan-payment');
    expect(ids('how do I calculate my monthly mortgage payment')[0]).toBe('loan-payment');
    expect(ids('bmi')).toEqual(['body-mass-index']);
    expect(ids('compund')[0]).toBe('compound-interest');
    expect(ids('int')[0]).toBe('compound-interest');
    expect(ids('', 'finance')).toHaveLength(2);
    expect(ids('zzzz')).toEqual([]);
    expect(search.related('loan-payment').map((x) => x.id)).toEqual(['compound-interest']);
  });
  it('answers questions with a short list', () => {
    const many = createSearch([
      e('retirement', 'finance', 'Retirement savings', ['retire early']),
      e('rent-or-buy', 'housing', 'Rent or buy', ['renting vs buying']),
      e('paint', 'construction', 'Paint needed', ['walls'], 'How much paint a room needs.'),
      ...Array.from({ length: 40 }, (_, i) =>
        e(`other-${i}`, 'math', `Other thing ${i}`, ['misc'], 'Works out a number for a room.'),
      ),
    ]);
    const top = (q: string) => many.find(q).map((x) => x.id);
    expect(top('when can I retire')).toEqual(['retirement']);
    expect(top('should I rent or buy')[0]).toBe('rent-or-buy');
    expect(top('how much paint for a 120 by 140 room')).toEqual(['paint']);
  });
});

describe('schemas and links', () => {
  const specs = specsOf({
    rate: f.percent({ label: 'Rate', min: 0, max: 100 }),
    on: f.boolean({ label: 'On', default: false }),
    xs: f.list({ label: 'Xs', of: f.number({ label: 'X' }), default: [] }),
    o: f.optional(f.choice({ label: 'O', options: { a: 'A', b: 'B' } })),
  });
  it('describes inputs', () => {
    const s = objectSchema(specs);
    expect(s.required).toEqual(['rate']);
    expect(s.properties.rate).toMatchObject({ type: 'number', minimum: 0, maximum: 100 });
    expect(s.properties.rate.description).toContain('6 means 6%');
    expect(s.properties.o.enum).toContain(null);
    expect(objectSchema(specs, false).properties.rate.maximum).toBeUndefined();
  });
  it('round-trips a query', () => {
    const v = { rate: 5.5, on: true, xs: [1, 2], o: null };
    expect(fromQuery(specs, toQuery(specs, v))).toEqual(v);
    expect(fromQuery(specs, 'rate=500&xs=nope&other=1')).toEqual({});
  });
  it('fills what a later example or a call leaves out from the defaults', () => {
    const later = { rate: 3 };
    const spec = {
      inputs: specs,
      examples: [{ inputs: { rate: 5, on: true, xs: [1], o: 'a' } }, { inputs: later }],
    };
    const want = { rate: 3, on: false, xs: [], o: null };
    expect(prepare(specs, later)).toEqual({ ok: true, inputs: want });
    expect(withDefaults(specs, later)).toEqual(want);
    expect({ ...initialInputs(spec), ...fromQuery(specs, runQuery(spec, later)) }).toEqual(want);
  });
  it('names tools', () => expect(toolName('finance', 'loan-payment')).toBe('finance.loanPayment'));
});

it('answers only known bridge calls', async () => {
  const call = bridgeFor({ run: async () => ({ ok: true, outputs: {} }) });
  await expect(call('formula', 'run', { inputs: {} })).resolves.toEqual({ ok: true, outputs: {} });
  await expect(call('other', 'run', { inputs: {} })).rejects.toThrow();
  await expect(call('formula', 'run', { inputs: [] })).rejects.toThrow();
  await expect(call('formula', 'copy', { text: 'x' })).rejects.toThrow();
});

it('keeps only inputs of a fitting outline and size', () => {
  const n = f.number({ label: 'N', min: 0, max: 9 });
  const specs = specsOf({
    n,
    xs: f.list({ label: 'Xs', of: n, max: 3, default: [] }),
    t: f.table({ label: 'T', columns: { n }, max: 3, default: [] }),
    g: f.grid({ label: 'G', max: 3 }),
    j: f.json({ label: 'J', maxLength: 50 }),
  });
  const good = { n: 99, xs: [1, 'x'], t: [{ n: 1 }], g: { columns: ['a'], rows: [[1]] }, j: [1] };
  expect(fitting(specs, good as any)).toEqual(good);
  const long = Array(1000).fill({});
  const bad = {
    n: { toString: 1 },
    xs: long,
    t: long,
    g: { columns: ['a'], rows: long },
    j: long,
    other: 1,
  };
  expect(fitting(specs, bad as any)).toEqual({});
  expect(runQuery({ inputs: specs, examples: [] }, bad as any)).toBe('');

  const key = 'k'.repeat(10_000);
  for (const given of [{ t: [{ [key]: 1 }] }, { g: { columns: [], rows: [], [key]: 1 } }]) {
    const r = prepare(specs, { n: 1, g: good.g, j: 1, ...given });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.length).toBeLessThan(200);
  }
});
