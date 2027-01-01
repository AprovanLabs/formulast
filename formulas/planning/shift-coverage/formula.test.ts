import { random } from 'formulast/lib/random';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { type Problem, solve } from './solve';

const grid = (rows: string[]) => ({
  columns: [...rows[0]].map((_, s) => `s${s}`),
  labels: rows.map((_, p) => `p${p}`),
  rows: rows.map((r) => [...r].map((c) => c === 'x')),
});

/** Best [filled, fairness, balance] by trying every assignment. */
function brute(P: Problem): number[] {
  const cells: [number, number][] = [];
  P.avail.forEach((r, p) => {
    r.forEach((a, s) => {
      if (a) cells.push([p, s]);
    });
  });
  const used = P.cap.map(() => 0);
  const got = P.need.map(() => 0);
  let best = [0, 0, 0];
  const go = (i: number, n: number) => {
    if (i === cells.length) {
      const fair = got.reduce((t, g, s) => t + (g * g) / P.need[s], 0);
      const bal = used.reduce((t, u) => t + u * u, 0);
      if (
        n > best[0] ||
        (n === best[0] &&
          (fair < best[1] - 1e-9 || (Math.abs(fair - best[1]) < 1e-9 && bal < best[2])))
      )
        best = [n, fair, bal];
      return;
    }
    const [p, s] = cells[i];
    if (got[s] < P.need[s] && used[p] + P.len[s] <= P.cap[p]) {
      got[s]++;
      used[p] += P.len[s];
      go(i + 1, n + 1);
      got[s]--;
      used[p] -= P.len[s];
    }
    go(i + 1, n);
  };
  go(0, 0);
  return best;
}

function score(P: Problem, on: boolean[][]) {
  const got = P.need.map((_, s) => on.filter((r) => r[s]).length);
  const used = on.map((r) => r.reduce((t, x, s) => t + (x ? P.len[s] : 0), 0));
  return [
    got.reduce((a, b) => a + b, 0),
    got.reduce((t, g, s) => t + (g * g) / P.need[s], 0),
    used.reduce((t, u) => t + u * u, 0),
  ];
}

describe('shift coverage', () => {
  it('matches brute force on small rosters', () => {
    const r = random(9);
    for (let n = 0; n < 120; n++) {
      const [np, ns] = [r.int(2, 4), r.int(2, 4)];
      const mixed = n % 2 === 1;
      const P: Problem = {
        avail: Array.from({ length: np }, () => Array.from({ length: ns }, () => r.chance(0.7))),
        need: Array.from({ length: ns }, () => r.int(1, 3)),
        len: Array.from({ length: ns }, () => (mixed ? r.int(2, 6) : 2)),
        cap: Array.from({ length: np }, () => (mixed ? r.int(5, 12) : 2 * r.int(1, 3))),
      };
      const sol = solve(P);
      const [want, have] = [brute(P), score(P, sol.on)];
      expect(sol.proven).toBe(true);
      expect(have[0]).toBe(want[0]);
      expect(sol.filled).toBe(want[0]);
      if (!mixed) {
        expect(have[1]).toBeCloseTo(want[1], 6);
        expect(have[2]).toBe(want[2]);
      }
    }
  });

  it('matches an integer programming solver', () => {
    // Optimal filled slots from scipy.optimize.milp.
    const cases: [string[], number[], number[], number[], number][] = [
      [['..x.x.', 'xxx.xx', '....xx'], [2, 2, 3, 2, 1, 2], [6, 4, 3, 5, 3, 5], [16, 8, 16], 5],
      [['.xxx.', 'x...x', 'xx.x.', '..x.x'], [2, 3, 3, 2, 1], [4, 4, 4, 4, 4], [12, 12, 8, 12], 8],
      [['x.x..x', 'xxxxxx', 'xxxx..'], [1, 3, 2, 1, 2, 2], [4, 4, 4, 4, 4, 4], [12, 16, 8], 9],
      [
        ['xx.xxx', '...x..', 'xx....', '.x.xx.', '.x..xx', 'xx.x..', '.x.xxx'],
        [2, 2, 2, 1, 2, 1],
        [3, 8, 6, 4, 5, 3],
        [10, 16, 8, 16, 12, 10, 16],
        8,
      ],
      [['x..', 'xx.'], [3, 3, 3], [4, 4, 4], [8, 8], 3],
      [['x...', 'xx..', 'xx..'], [1, 3, 3, 1], [3, 6, 6, 8], [16, 16, 16], 3],
      [
        ['.xx.x..', 'xx..xxx', 'xxx..xx', '...x...', '.x.x...'],
        [1, 2, 3, 2, 1, 1, 3],
        [4, 4, 4, 4, 4, 4, 4],
        [10, 16, 10, 8, 10],
        11,
      ],
      [['xxxx..', '.xxx.x'], [3, 2, 1, 1, 3, 2], [4, 8, 8, 5, 8, 8], [10, 12], 3],
      [['x.x...', 'xxxxx.'], [1, 1, 1, 3, 3, 2], [4, 4, 4, 4, 4, 4], [10, 16], 5],
      [
        ['.xxxx', '..x..', 'x.xx.', 'x.x..', '.x.xx'],
        [3, 2, 2, 3, 1],
        [8, 8, 4, 4, 6],
        [8, 8, 8, 8, 10],
        7,
      ],
      [['x.x', '.xx', '..x'], [2, 2, 1], [4, 4, 4], [10, 10, 10], 3],
      [['x..x.x', 'x..xxx', '.xxx..'], [1, 3, 1, 1, 2, 2], [4, 4, 4, 4, 4, 4], [8, 12, 16], 7],
      [['...', '..x', '.xx', 'xxx', '.xx'], [3, 3, 1], [4, 4, 4], [8, 8, 8, 10, 12], 5],
      [['..xx', 'xxx.', '..xx', 'x.x.', '.xx.'], [2, 3, 2, 1], [6, 3, 4, 8], [16, 16, 8, 8, 10], 7],
      [
        ['x.x.x.x', 'xxx.x.x', 'xx....x', 'x.xxxx.', '.x.x...'],
        [1, 2, 3, 1, 1, 3, 3],
        [4, 4, 4, 4, 4, 4, 4],
        [10, 16, 8, 12, 8],
        12,
      ],
      [
        ['x..x.x', 'x.xx..', '..xxx.', '.x.xxx'],
        [3, 1, 3, 3, 3, 3],
        [4, 4, 4, 4, 4, 4],
        [16, 16, 10, 16],
        12,
      ],
    ];
    for (const [rows, need, len, cap, want] of cases) {
      const o = run(formula, {
        availability: grid(rows),
        shifts: need.map((staff, s) => ({ shift: `s${s}`, staff, hours: len[s] })),
        limits: cap.map((hours, p) => ({ person: `p${p}`, hours })),
      });
      expect(o.filled).toBe(want);
      expect(o.optimal).toBe(true);
    }
  });

  it('keeps a lower personal limit when others still have room', () => {
    const o = run(formula, {
      availability: grid(['xxxx', 'xxxx']),
      maxHours: 32,
      limits: [{ person: 'p0', hours: 8 }],
    });
    expect(o.workload.map((w: any) => w.count)).toEqual([1, 3]);
  });

  it('explains gaps', () => {
    const o = run(formula, { availability: grid(['xx.', 'x..']), needed: 2, maxHours: 8 });
    expect(o.filled).toBe(2);
    const why = o.gaps.map((g: any) => g.reason).join(' ');
    expect(why).toContain('Nobody is available.');
    expect(why).toContain('Only 1 available.');
    expect(why).toContain('at the hour limit');
  });

  it('reads common marks and odd names', () => {
    const o = run(formula, {
      availability: {
        columns: ['__proto__', 'constructor', 'toString'],
        labels: ['__proto__', 'valueOf'],
        rows: [
          ['Yes', 1, '✓'],
          ['no', null, '-'],
        ],
      },
      shifts: [{ shift: 'CONSTRUCTOR', staff: 0 }],
    });
    expect(o.filled).toBe(2);
    expect(o.schedule[1].staff).toBe('—');
  });

  it('admits when the search stops early', () => {
    const r = random(4);
    const P: Problem = {
      avail: Array.from({ length: 12 }, () => Array.from({ length: 12 }, () => r.chance(0.6))),
      need: Array(12).fill(4),
      len: Array.from({ length: 12 }, () => r.int(3, 9)),
      cap: Array(12).fill(13),
    };
    const sol = solve(P, 50);
    expect(sol.proven).toBe(false);
    expect(sol.bound).toBeGreaterThan(sol.filled);
  });

  it('refuses inconsistent input', () => {
    const g = grid(['x', 'x']);
    expect(refusal(formula, { availability: { ...g, labels: ['Ann', 'ann '] } })).toContain(
      'Two people',
    );
    expect(refusal(formula, { availability: { ...g, labels: ['Ann', ' '] } })).toContain(
      'Name every',
    );
    expect(refusal(formula, { availability: g, needed: 0 })).toContain('No shift needs');
    expect(refusal(formula, { availability: g, limits: [{ person: 'Zed', hours: 4 }] })).toContain(
      'No person',
    );
    expect(
      refusal(formula, {
        availability: g,
        shifts: [
          { shift: 's0', staff: 1 },
          { shift: 's0', staff: 2 },
        ],
      }),
    ).toContain('listed twice');
  });
});
