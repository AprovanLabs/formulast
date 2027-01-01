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
