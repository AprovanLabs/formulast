import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

// [edges, directed, distances from node 0, spanning tree cost, max flow to the last node]
// computed with networkx.
const CASES: [[number, number, number][], boolean, number[], number, number | null][] = [
  [
    [
      [0, 1, 12],
      [0, 2, 17],
      [0, 3, 2],
      [1, 4, 5],
      [1, 5, 17],
      [3, 5, 13],
      [1, 3, 3],
      [5, 0, 9],
    ],
    false,
    [0, 5, 17, 2, 10, 9],
    36.0,
    23,
  ],
  [
    [
      [0, 1, 20],
      [0, 2, 4],
      [0, 3, 7],
      [3, 4, 3],
      [1, 5, 17],
      [1, 6, 17],
      [0, 7, 20],
      [2, 6, 19],
      [7, 5, 19],
      [7, 2, 18],
      [5, 6, 14],
      [2, 1, 20],
      [1, 4, 11],
      [5, 7, 16],
      [3, 2, 5],
      [5, 4, 10],
    ],
    true,
    [0, 20, 4, 7, 10, 37, 23, 20],
    81.0,
    36,
  ],
  [
    [
      [0, 1, 8],
      [0, 2, 8],
      [1, 3, 10],
      [2, 4, 8],
      [3, 5, 2],
      [3, 6, 9],
      [6, 7, 10],
      [2, 8, 14],
      [6, 1, 19],
      [0, 3, 6],
      [4, 1, 1],
      [6, 5, 6],
      [2, 6, 19],
      [1, 8, 17],
      [8, 5, 5],
    ],
    false,
    [0, 8, 8, 6, 9, 8, 14, 24, 13],
    46.0,
    22,
  ],
  [
    [
      [0, 1, 16],
      [0, 2, 20],
      [0, 3, 7],
      [2, 4, 5],
      [4, 5, 13],
      [5, 6, 4],
      [2, 7, 10],
      [5, 8, 11],
      [0, 7, 4],
      [0, 8, 19],
      [2, 8, 11],
      [6, 7, 4],
      [1, 3, 20],
      [3, 7, 16],
      [2, 6, 4],
      [1, 7, 5],
      [7, 1, 16],
      [6, 5, 15],
      [3, 0, 7],
    ],
    true,
    [0, 16, 20, 7, 25, 38, 24, 4, 19],
    80.0,
    39,
  ],
  [
    [
      [0, 1, 7],
      [0, 2, 20],
      [1, 3, 12],
      [0, 4, 17],
      [4, 1, 17],
      [1, 2, 17],
      [2, 3, 8],
      [4, 3, 12],
    ],
    false,
    [0, 7, 20, 19, 17],
    39.0,
    44,
  ],
  [
    [
      [0, 1, 17],
      [1, 2, 12],
      [0, 3, 4],
      [2, 4, 16],
      [4, 5, 13],
      [1, 6, 10],
      [2, 3, 20],
      [3, 5, 17],
      [5, 6, 12],
      [6, 5, 20],
      [4, 2, 14],
      [1, 3, 17],
      [4, 0, 9],
      [1, 0, 16],
      [5, 2, 14],
      [6, 0, 20],
    ],
    true,
    [0, 17, 29, 4, 45, 21, 27],
    72.0,
    21,
  ],
  [
    [
      [0, 1, 10],
      [1, 2, 17],
      [2, 3, 9],
      [1, 4, 17],
      [1, 5, 12],
      [4, 6, 8],
      [5, 3, 8],
      [6, 1, 12],
      [3, 0, 5],
      [0, 4, 7],
      [5, 2, 3],
    ],
    false,
    [0, 10, 14, 5, 7, 13, 15],
    41.0,
    20,
  ],
  [
    [
      [0, 1, 10],
      [1, 2, 6],
      [1, 3, 3],
      [0, 4, 2],
      [2, 5, 5],
      [1, 6, 3],
      [4, 7, 2],
      [5, 1, 10],
      [5, 2, 3],
      [1, 5, 20],
      [5, 3, 6],
      [2, 7, 13],
      [2, 3, 3],
      [1, 4, 8],
      [5, 7, 7],
      [1, 0, 2],
      [2, 6, 6],
    ],
    true,
    [0, 10, 16, 13, 2, 21, 13, 4],
    31.0,
    12,
  ],
  [
    [
      [0, 1, 11],
      [1, 2, 8],
      [2, 3, 4],
      [1, 4, 3],
      [1, 5, 5],
      [1, 6, 11],
      [1, 7, 14],
      [2, 8, 6],
      [7, 0, 15],
      [4, 6, 2],
      [5, 7, 12],
      [4, 8, 16],
      [2, 4, 16],
      [3, 6, 5],
      [7, 8, 4],
      [0, 5, 17],
      [4, 5, 13],
    ],
    false,
    [0, 11, 19, 21, 14, 16, 16, 15, 19],
    40.0,
    26,
  ],
  [
    [
      [0, 1, 20],
      [0, 2, 1],
      [1, 3, 6],
      [1, 4, 16],
      [3, 0, 12],
      [4, 0, 20],
      [2, 4, 12],
      [2, 0, 16],
      [3, 2, 2],
      [1, 2, 2],
    ],
    true,
    [0, 20, 1, 26, 13],
    39.0,
    21,
  ],
  [
    [
      [0, 1, -4],
      [1, 2, 2],
      [2, 3, 6],
      [3, 4, 10],
      [4, 5, 6],
      [5, 6, 10],
      [6, 7, 0],
      [1, 4, 11],
      [4, 6, -9],
      [5, 7, 0],
      [2, 4, 3],
      [3, 7, 12],
      [1, 3, 11],
      [2, 7, -5],
    ],
    true,
    [0, -4, -2, 4, 1, 7, -8, -8],
    -1.0,
    null,
  ],
  [
    [
      [0, 1, 10],
      [1, 2, 7],
      [2, 3, 1],
      [3, 4, 0],
      [4, 5, -1],
      [5, 6, -4],
      [6, 7, -3],
      [1, 4, -5],
      [2, 6, -3],
      [0, 3, 13],
      [0, 5, -9],
      [2, 4, 0],
      [0, 4, -8],
    ],
    true,
    [0, 10, 17, 13, -8, -9, -13, -16],
    -6.0,
    null,
  ],
  [
    [
      [0, 1, 5],
      [1, 2, -3],
      [2, 3, 8],
      [3, 4, 2],
      [4, 5, -5],
      [5, 6, -2],
      [6, 7, 1],
      [0, 6, 4],
      [0, 2, -5],
      [0, 3, 0],
      [1, 6, 6],
      [5, 7, -4],
    ],
    true,
    [0, 5, -5, 0, 2, -3, -5, -7],
    -9.0,
    null,
  ],
  [
    [
      [0, 1, 2],
      [1, 2, -4],
      [2, 3, 7],
      [3, 4, 4],
      [4, 5, 3],
      [5, 6, 4],
      [6, 7, 3],
      [0, 3, -3],
      [1, 3, -6],
      [1, 7, 13],
      [1, 5, 11],
      [3, 7, 10],
      [2, 4, -4],
      [0, 7, -2],
    ],
    true,
    [0, 2, -2, -4, -6, -3, 1, -2],
    -7.0,
    null,
  ],
];

const net = (...rows: [string, string, number][]) =>
  rows.map(([from, to, weight]) => ({ from, to, weight }));

describe('shortest path', () => {
  it('agrees with networkx', () => {
    for (const [list, directed, dist, tree, flow] of CASES) {
      const edges = list.map(([a, b, weight]) => ({ from: `n${a}`, to: `n${b}`, weight }));
      const o = run(formula, { edges, directed, start: 'n0' });
      const got = new Map(o.distances.map((d: any) => [d.node, d.cost]));
      dist.forEach((d, i) => {
        expect(got.get(`n${i}`)).toBe(d);
      });
      expect(run(formula, { edges, directed, task: 'tree', root: 'n0' }).total).toBe(tree);
      if (flow !== null)
        expect(
          run(formula, { edges, directed, task: 'flow', start: 'n0', end: `n${dist.length - 1}` })
            .total,
        ).toBe(flow);
    }
  });

  it('handles parallel edges', () => {
    const edges = net(['a', 'b', 5], ['b', 'a', 2]);
    expect(run(formula, { edges, end: 'b' }).total).toBe(2);
    expect(run(formula, { edges, end: 'b' }).distances).toEqual([]);
    expect(run(formula, { edges, end: 'b', task: 'flow' }).total).toBe(7);
    expect(run(formula, { edges, task: 'tree' }).total).toBe(2);
  });

  it('handles decimal weights', () => {
    const edges = net(['a', 'b', 0.1], ['b', 'c', 0.2], ['a', 'c', 0.7], ['c', 'd', 0.3]);
    expect(run(formula, { edges, end: 'c' }).total).toBe(0.3);
    expect(run(formula, { edges, end: 'd', task: 'flow', directed: true }).total).toBe(0.3);
    const neg = net(['a', 'b', 0.1], ['b', 'c', 0.2], ['c', 'b', -0.2]);
    expect(run(formula, { edges: neg, end: 'c', directed: true }).total).toBe(0.3);
  });

  it('reports separate parts', () => {
    const edges = net(['a', 'b', 1], ['c', 'd', 2]);
    expect(run(formula, { edges }).unreachable).toEqual(['c', 'd']);
    const t = run(formula, { edges, task: 'tree' });
    expect(t.total).toBe(3);
    expect(t.note).toContain('2 separate parts');
    expect(run(formula, { edges, task: 'flow' }).total).toBe(0);
  });

  it('ignores a negative cycle that cannot be reached', () => {
    const edges = net(['a', 'b', 1], ['c', 'd', -2], ['d', 'c', 1]);
    expect(run(formula, { edges, directed: true, end: 'b' }).total).toBe(1);
  });

  it('reaches every node when all distances are zero or negative', () => {
    const o = run(formula, { directed: true, edges: net(['a', 'b', -2], ['b', 'c', -3]) });
    expect(o.distances.map((d: any) => [d.node, d.cost])).toEqual([
      ['c', -5],
      ['b', -2],
      ['a', 0],
    ]);
    expect(o.total).toBe(-2);
    expect(o.route).toEqual(['a', 'b']);
    // The start sorts after a node at the same distance.
    const tie = run(formula, { edges: net(['a', 'b', 0]), start: 'b' });
    expect(tie.route).toEqual(['b', 'a']);
    expect(tie.total).toBe(0);
    const mixed = run(formula, {
      directed: true,
      start: 'b',
      edges: net(['a', 'c', 1], ['b', 'a', 0], ['b', 'd', -1]),
    });
    expect(mixed.route).toEqual(['b', 'a', 'c']);
    expect(refusal(formula, { directed: true, start: 'b', edges: net(['a', 'b', -1]) })).toContain(
      'No connection leaves',
    );
  });

  it('accepts unusual names', () => {
    const o = run(formula, {
      edges: net(['__proto__', '<&>', 1], ['<&>', 'constructor', 1]),
      end: 'Constructor',
    });
    expect(o.route).toEqual(['__proto__', '<&>', 'constructor']);
    expect(o.diagram).toContain('&lt;&amp;&gt;');
  });

  it('solves every worst case', () => {
    const base = formula.spec.examples[0].inputs;
    for (const p of formula.spec.probes!)
      expect(run(formula, { ...base, ...p } as any).optimal).toBe(true);
  });

  it('refuses bad input', () => {
    const edges = net(['a', 'b', 1], ['b', 'c', 1]);
    expect(refusal(formula, { edges, start: 'q' })).toContain('"q"');
    expect(refusal(formula, { edges, end: 'a' })).toContain('different');
    expect(refusal(formula, { edges: net(['a', 'a', 1]) })).toContain('itself');
    expect(refusal(formula, { edges: net(['a', ' ', 1]) })).toContain('each end');
    expect(refusal(formula, { edges: net(['a', 'b', -1]) })).toContain('one-way');
    expect(refusal(formula, { edges, directed: true, start: 'c' })).toContain(
      'No connection leaves',
    );
    expect(refusal(formula, { edges, directed: true, task: 'tree', root: 'b' })).toContain(
      "can't be reached",
    );
    const wide = Array.from({ length: 40 }, (_, i) => ({ from: `a${i}`, to: `b${i}`, weight: 1 }));
    expect(refusal(formula, { edges: wide })).toContain('at most 60');
  });
});
