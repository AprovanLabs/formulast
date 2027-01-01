import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const left = 'k,a\n1,x\n1,y\n2,z\n,w';
const right = 'k,b\n1,p\n1,q\n3,r\n,s';
const go = (o: object) => run(formula, { left, right, keys: 'k', ...o });

it('counts rows for each join type', () => {
  const n = (how: string) => go({ how }).rowCount;
  expect([n('inner'), n('left'), n('right'), n('full'), n('anti'), n('rightAnti')]).toEqual([
    4, 6, 6, 8, 2, 2,
  ]);
});
it('never matches empty keys', () => {
  expect(go({ how: 'anti' }).result.rows).toEqual([
    [2, 'z'],
    [null, 'w'],
  ]);
  expect(go({}).unmatchedRight.rows).toEqual([
    [3, 'r'],
    [null, 's'],
  ]);
});
it('handles repeated keys', () => {
  expect(go({ duplicates: 'first' }).rowCount).toBe(2);
  expect(go({ duplicates: 'first', how: 'right' }).rowCount).toBe(4);
  expect(refusal(formula, { left, right, keys: 'k', duplicates: 'refuse' })).toContain('repeats');
});
it('renames colliding columns', () => {
  const o = run(formula, { left: 'k,v,v_left\n1,2,3', right: 'K,V\n1,4', keys: 'k' });
  expect(o.result.columns).toEqual(['k', 'v_left', 'v_left_2', 'V_right']);
});
it('matches across formats and with loose keys', () => {
  const o = run(formula, { left: 'k\n007\n123', right: '[{"k":123}]', keys: 'k' });
  expect(o.rowCount).toBe(1);
  expect(run(formula, { left: 'k\nAb ', right: 'k\nab', keys: 'k', loose: true }).rowCount).toBe(1);
});
it('keeps composite keys apart', () => {
  expect(run(formula, { left: 'a,b\nx|y,z', right: 'a,b\nx,y|z', keys: 'a,b' }).rowCount).toBe(0);
});
it('refuses oversized results and bad keys', () => {
  const many = `k\n${'1\n'.repeat(100)}`;
  expect(refusal(formula, { left: many, right: many, keys: 'k' })).toContain('10000 rows');
  expect(refusal(formula, { left, right, keys: 'k,a', rightKeys: 'k' })).toContain('same number');
  expect(refusal(formula, { left, right, keys: '' })).toContain('at least one');
  expect(refusal(formula, { left, right: '', keys: 'k' })).toContain('Right table');
});

// Long integer IDs in every written form, and the same without the plus sign JSON forbids.
const IDS = [
  '12345678901234567890',
  '12345678901234567891.0',
  '+12345678901234567892',
  '-12345678901234567893',
  '1.2345678901234567894e19',
  '123456789012345678950E-1',
  '9007199254740993',
];
const JSON_IDS = IDS.filter((s) => s[0] !== '+');

it('reads full-precision decimals as numbers', () => {
  const o = go({
    left: 'k,a\n4.0000000000000000,0.3333333333333333',
    right: '[{"k":4,"b":1}]',
  });
  expect(o.result.rows).toEqual([[4, 1 / 3, 1]]);
});
it('keeps long integer IDs unchanged', () => {
  const table = `k\n${IDS.join('\n')}`;
  expect(go({ left: table, right: table }).result.rows).toEqual(IDS.map((s) => [s]));
  const json = `[${JSON_IDS.map((s) => `{"k":${s}}`).join(',')}]`;
  expect(go({ left: json, right: table }).result.rows).toEqual(JSON_IDS.map((s) => [s]));
  expect(go({ left: 'k\n9007199254740993', right: 'k\n9007199254740992' }).rowCount).toBe(0);
});
