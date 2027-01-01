import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

describe('chart from data', () => {
  it('handles constant columns', () => {
    const flatX = run(formula, { data: 'x,y\n2,1\n2,5\n2,9', kind: 'scatter' });
    expect([flatX.slope, flatX.correlation]).toEqual([null, null]);
    const flatY = run(formula, { data: 'x,y\n1,0.1\n2,0.1\n3,0.1', kind: 'scatter' });
    expect(flatY.slope).toBe(0);
    expect(flatY.correlation).toBeNull();
    for (const kind of ['bar', 'line', 'area'])
      expect(run(formula, { data: 'a,0\nb,0\nc,0', kind }).highest).toBe(0);
  });

  it('reads a single column and tab-separated data', () => {
    expect(run(formula, { data: '3\n5\n9', kind: 'line' }).slope).toBeCloseTo(3);
    const o = run(formula, { data: 'k\tv\na\t1,500\nb\t500' });
    expect(o.total).toBe(2000);
  });

  it('sorts dates and leaves gaps', () => {
    const o = run(formula, {
      data: 'd,v,w\n2027-01-11,30,1\n2027-01-01,10,1\n2027-01-05,,2',
      kind: 'line',
    });
    expect(o.plotted.rows[0][0]).toBe('2027-01-01');
    expect(o.plotted.rows[1][1]).toBeNull();
    expect(o.slope).toBeCloseTo(2);
  });

  it.each([1e-8, 1, 1e10])('fits at scale %d', (k) => {
    const data = [1, 2, 3, 4].map((x) => `${x * k},${(3 * x + 2) * k}`).join('\n');
    const o = run(formula, { data, kind: 'scatter' });
    expect(o.slope).toBeCloseTo(3, 9);
    expect(o.trends[0].intercept / (2 * k)).toBeCloseTo(1, 9);
  });

  it('chooses columns and renames duplicates', () => {
    const o = run(formula, { data: 'k,v,v,note\na,1,2,hi\nb,3,4,yo', yColumns: 'v (2)' });
    expect(o.total).toBe(6);
    expect(run(formula, { data: 'k,v,note\na,1,hi\nb,3,yo' }).notes).toContain('note');
    expect(run(formula, { data: '1,10\n2,20', xColumn: '2', yColumns: '1' }).total).toBe(3);
  });

  it('stacks negative bars and sorts them', () => {
    const o = run(formula, { data: 'k,a,b\nx,-5,1\ny,4,4', stacked: true, order: 'high' });
    expect(o.plotted.rows[0][0]).toBe('y');
    expect(o.total).toBe(4);
  });

  it('escapes text and accepts odd names', () => {
    const o = run(formula, {
      data: '__proto__,<constructor>\n<b>&,1\nconstructor,2',
      title: '<t>',
    });
    expect(o.series[0].name).toBe('<constructor>');
    expect(o.svg).toContain('&lt;b&gt;&amp;');
    expect(o.svg).not.toMatch(/<(b|t|constructor)>/);
  });

  it('refuses unusable input', () => {
    expect(refusal(formula, { data: 'k,v\na,1', kind: 'line' })).toContain('two rows');
    expect(refusal(formula, { data: '1\n2\n3', kind: 'scatter' })).toContain('two columns');
    expect(refusal(formula, { data: 'k,v\na,1\nb,x', yColumns: 'v' })).toContain('row 2');
    expect(refusal(formula, { data: 'x,y\n0,1\n1,2', kind: 'scatter', logX: true })).toContain(
      'above zero',
    );
    const big = Array.from({ length: 900 }, (_, i) => `${i},${i}`).join('\n');
    expect(refusal(formula, { data: big })).toContain('800');
  });
});
