import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const go = (lines: string[], o: Record<string, unknown> = {}) =>
  run(formula, { text: `${lines.join('\n')}\n`, ...o });

describe('line tools', () => {
  it('splits lines', () => {
    expect(run(formula, { text: '' }).lineCount).toBe(0);
    expect(run(formula, { text: 'a\r\nb\rc\n' }).items).toEqual(['a', 'b', 'c']);
    expect(run(formula, { text: 'a\n\n' }).items).toEqual(['a', '']);
  });

  it('sorts naturally', () => {
    expect(go(['img12', 'img10', 'img2', 'img1', 'img'], { sort: 'natural' }).items).toEqual([
      'img',
      'img1',
      'img2',
      'img10',
      'img12',
    ]);
    expect(go(['v1.10', 'v1.9', 'v1.9.1'], { sort: 'natural' }).items).toEqual([
      'v1.9',
      'v1.9.1',
      'v1.10',
    ]);
    expect(go(['x02', 'x2', 'x1'], { sort: 'natural' }).items).toEqual(['x1', 'x02', 'x2']);
    expect(go(['x02', 'x2', 'x3'], { sort: 'natural', descending: true }).items).toEqual([
      'x3',
      'x02',
      'x2',
    ]);
    expect(go(['b', ' a', '7'], { sort: 'natural' }).items).toEqual(['7', ' a', 'b']);
    expect(
      go(['99999999999999999999', '100000000000000000000'], { sort: 'natural' }).items[1],
    ).toBe('100000000000000000000');
  });

  it('sorts alphabetically by code point', () => {
    expect(go(['b', 'B', 'a', '10', '9'], { sort: 'alpha' }).items).toEqual([
      '10',
      '9',
      'B',
      'a',
      'b',
    ]);
    expect(go(['b', 'C', 'a'], { sort: 'alpha', ignoreCase: true }).items).toEqual(['a', 'b', 'C']);
    expect(go(['😀', 'ｚ'], { sort: 'alpha' }).items).toEqual(['ｚ', '😀']);
  });

  it('sorts numerically and exactly', () => {
    const o = go(
      ['10', 'x', '-2.5', '.5', '-10', '+3', '0', '-0.0', '9007199254740993', '9007199254740992'],
      {
        sort: 'numeric',
      },
    );
    expect(o.items).toEqual([
      '-10',
      '-2.5',
      '0',
      '-0.0',
      '.5',
      '+3',
      '10',
      '9007199254740992',
      '9007199254740993',
      'x',
    ]);
    expect(o.note).toContain('1 line');
    expect(go(['x', '1', '2'], { sort: 'numeric', descending: true }).items).toEqual([
      '2',
      '1',
      'x',
    ]);
  });

  it('deduplicates with counts', () => {
    const l = ['a', 'b', 'a', '__proto__', 'constructor', '__proto__', 'a'];
    const o = go(l, { dedupe: 'unique', sort: 'count' });
    expect(o.counts).toEqual([
      { line: 'a', count: 3, first: 1 },
      { line: '__proto__', count: 2, first: 4 },
      { line: 'b', count: 1, first: 2 },
      { line: 'constructor', count: 1, first: 5 },
    ]);
    expect(go(l, { dedupe: 'repeated' }).items).toEqual(['a', '__proto__']);
    expect(go(l, { dedupe: 'once' }).items).toEqual(['b', 'constructor']);
    expect(go(['b', 'a', 'b'], { sort: 'count', reverse: true }).counts).toEqual([
      { line: 'a', count: 1, first: 2 },
      { line: 'b', count: 2, first: 1 },
    ]);
    expect(go(['A', 'a'], { dedupe: 'unique', ignoreCase: true }).items).toEqual(['A']);
  });

  it('trims, filters, wraps, numbers, and joins', () => {
    expect(go([' a ', '  ', 'b'], { trim: true, removeBlank: true }).items).toEqual(['a', 'b']);
    const l = ['cat', 'concat', 'dog'];
    expect(go(l, { filter: 'contains', match: 'cat' }).items).toEqual(['cat', 'concat']);
    expect(go(l, { filter: 'excludes', match: 'cat' }).items).toEqual(['dog']);
    expect(go(l, { filter: 'starts', match: 'CAT', ignoreCase: true }).items).toEqual(['cat']);
    expect(go(l, { filter: 'notStarts', match: 'c' }).items).toEqual(['dog']);
    expect(
      go(['a', 'b'], {
        prefix: '<',
        suffix: '>',
        numbering: true,
        start: 0,
        numberAfter: ':',
        separator: '\\t\\\\',
      }).result,
    ).toBe('0:<a>\t\\1:<b>');
    expect(go(['a', 'b'], { separator: '' }).result).toBe('ab');
  });

  it('enforces limits', () => {
    expect(refusal(formula, { text: 'a\n'.repeat(2001) })).toContain('2,000');
    expect(refusal(formula, { text: 'a\n'.repeat(1000), prefix: 'x'.repeat(50) })).toContain(
      '40,000',
    );
    const many = Array.from({ length: 600 }, (_, i) => `l${i}`);
    const o = go(many, { dedupe: 'unique' });
    expect(o.counts).toHaveLength(500);
    expect(o.note).toContain('600');
  });
});

it('ranks many small integer lines by frequency', () => {
  const ids = Array.from({ length: 1200 }, (_, i) => String(i + 1));
  const o = go(ids, { sort: 'count' });
  expect(o.items).toEqual(ids);
  expect(o.counts[0]).toEqual({ line: '1', count: 1, first: 1 });
  const mixed = go(['2', '1', '1', 'B', 'b', '2', '3'], {
    sort: 'count',
    ignoreCase: true,
    reverse: true,
  });
  expect(mixed.items).toEqual(['3', 'b', 'B', '1', '1', '2', '2']);
  expect(mixed.counts).toEqual([
    { line: '3', count: 1, first: 7 },
    { line: 'b', count: 2, first: 4 },
    { line: '1', count: 2, first: 2 },
    { line: '2', count: 2, first: 1 },
  ]);
});
