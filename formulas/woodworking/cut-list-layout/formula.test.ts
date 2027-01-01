import { random } from 'formulast/lib/random';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { type Item, pack1d, pack2d } from './pack';

type Box = [number, number, number, number];

/** Whether straight cuts through the whole piece can separate every box. */
function guillotine(bs: Box[], k: number): boolean {
  if (bs.length < 2) return true;
  for (const a of [0, 1]) {
    const s = bs.slice().sort((p, q) => p[a] - q[a]);
    let end = s[0][a] + s[0][a + 2];
    for (let i = 1; i < s.length; i++) {
      if (s[i][a] >= end + k - 1e-9)
        return guillotine(s.slice(0, i), k) && guillotine(s.slice(i), k);
      end = Math.max(end, s[i][a] + s[i][a + 2]);
    }
  }
  return false;
}

function fewest(sizes: number[], C: number): number {
  const load: number[] = [];
  let best = sizes.length;
  const go = (i: number) => {
    if (load.length >= best) return;
    if (i === sizes.length) {
      best = load.length;
      return;
    }
    for (let b = 0; b < load.length; b++)
      if (load[b] + sizes[i] <= C) {
        load[b] += sizes[i];
        go(i + 1);
        load[b] -= sizes[i];
      }
    load.push(sizes[i]);
    go(i + 1);
    load.pop();
  };
  go(0);
  return best;
}

describe('cut list layout', () => {
  it('finds the fewest boards', () => {
    const r = random(5);
    for (let n = 0; n < 60; n++) {
      const sizes = Array.from({ length: r.int(4, 8) }, () => r.int(15, 60));
      const res = pack1d(
        sizes.map((w, row) => ({ row, w, h: 1, turn: false })),
        100,
      );
      expect(res.bins.length).toBe(fewest(sizes, 100));
      expect(res.proven).toBe(true);
    }
  });

  it('matches an integer programming solver on boards', () => {
    // Optima from scipy.optimize.milp.
    const cases: [number, number, number, number[], number][] = [
      [100, 3, 0, [54, 46, 56, 53, 20, 54, 16], 5],
      [150, 0, 0, [70, 55, 59, 78, 60, 55], 3],
      [150, 3, 0, [65, 34, 80, 84, 58, 49], 3],
      [240, 0, 0, [115, 45, 78, 43, 74, 100], 2],
      [240, 3, 2, [94, 90, 113, 96, 57, 86, 52, 44, 57, 103], 4],
      [100, 0, 2, [56, 35, 42, 48, 40, 52, 38, 50, 53, 42, 53], 6],
      [100, 0, 0, [33, 54, 58, 60, 26, 60, 36, 50, 52, 52, 22], 7],
      [240, 3, 0, [113, 74, 76, 55, 48, 101, 121, 101, 51, 84], 4],
    ];
    for (const [boardLength, kerf, trim, sizes, want] of cases) {
      const o = run(formula, {
        stock: 'boards',
        boardLength,
        kerf,
        trim,
        parts: sizes.map((length) => ({ length })),
      });
      expect(o.needed).toBe(want);
      expect(o.optimal).toBe(true);
    }
  });

  it('admits when the board search stops early', () => {
    const r = random(2);
    const items = Array.from({ length: 80 }, (_, row) => ({
      row,
      w: r.int(250, 500),
      h: 1,
      turn: false,
    }));
    const res = pack1d(items, 1000, 20);
    expect(res.proven).toBe(false);
    expect(res.bound).toBeLessThan(res.bins.length);
  });

  it('makes only guillotine layouts', () => {
    const r = random(8);
    for (let n = 0; n < 25; n++) {
      const kerf = r.pick([0, 3, 4.5]);
      const o = run(formula, {
        kerf,
        trim: r.pick([0, 10]),
        rotation: n % 3 ? 'free' : 'locked',
        pattern: n % 4 ? 'any' : 'strips',
        parts: Array.from({ length: r.int(2, 8) }, () => ({
          length: r.int(100, 1500),
          width: r.int(80, 1000),
          quantity: r.int(1, 4),
        })),
      });
      for (let s = 1; s <= o.needed; s++) {
        const bs = o.placements
          .filter((p: any) => p.stock === s)
          .map((p: any): Box => [p.x, p.y, p.length, p.width]);
        expect(guillotine(bs, kerf)).toBe(true);
      }
    }
  });

  it('fills perfect tilings', () => {
    const tile = (w: number, h: number, n: number, turn: boolean): Item[] =>
      Array.from({ length: n }, () => ({ row: 0, w, h, turn }));
    expect(pack2d(tile(30, 20, 12, true), 60, 60).bins.length).toBe(2);
    expect(pack2d(tile(50, 25, 8, false), 100, 100).bins.length).toBe(1);
    expect(pack2d(tile(25, 100, 4, true), 100, 100, true).bins.length).toBe(1);
  });

  it('turns parts that fit only one way', () => {
    const parts = [{ name: 'Tall', length: 500, width: 2000 }];
    const o = run(formula, { parts });
    expect(o.placements[0]).toMatchObject({ length: 2000, width: 500, rotated: true });
    expect(refusal(formula, { parts, rotation: 'locked' })).toContain('Allow it to turn');
  });

  it('accounts for kerf and trim', () => {
    const o = run(formula, {
      stock: 'boards',
      boardLength: 1000,
      kerf: 4,
      trim: 10,
      parts: [{ name: 'A', length: 300, quantity: 2 }],
    });
    expect(o.placements.map((p: any) => p.x)).toEqual([10, 314]);
    expect(o.cuts.map((c: any) => [c.piece, c.at, c.remainder])).toEqual([
      ['980', 300, 676],
      ['676', 300, 372],
    ]);
    expect(o.offcut).toBe('372 mm');
    expect(o.waste).toBeCloseTo(40);
    // A sliver thinner than the blade leaves nothing over.
    const s = run(formula, { stock: 'boards', boardLength: 1000, parts: [{ length: 999 }] });
    expect(s.cuts[0].remainder).toBe(0);
    expect(s.offcut).toBe('None');
  });

  it('handles odd and repeated names', () => {
    const o = run(formula, {
      parts: ['__proto__', 'constructor', 'A & <B> "c"', 'A & <B> "c"', ''].map((name) => ({
        name,
        length: 800,
        width: 500,
      })),
    });
    expect(o.placements.map((p: any) => p.part)).toContain('Part 5');
    expect(o.diagram).toContain('A &amp; &lt;B&gt; &quot;c&quot;');
    expect(o.diagram).not.toContain('<B>');
  });

  it('keeps exact fits in fractional inches', () => {
    const half = run(formula, {
      stock: 'boards',
      units: 'in',
      boardLength: 96,
      kerf: 0.125,
      parts: [{ name: 'Half', length: 47.9375, quantity: 2 }],
    });
    expect(half.needed).toBe(1);
    expect(half.cuts[0]).toMatchObject({ piece: '96', at: 47.9375, remainder: 47.9375 });
    expect(half.placements[1]).toMatchObject({ x: 48.0625, length: 47.9375 });
    expect(half.plan[0].contents).toBe('2 × Half (47.9375)');
    const sheet = run(formula, {
      units: 'in',
      parts: [{ length: 96, width: 23.9375, quantity: 2 }],
    });
    expect(sheet.needed).toBe(1);
    expect(sheet.cuts[0].at).toBe(23.9375);
  });

  it('fits equal divisions at any precision and rejects a real excess', () => {
    for (const [units, L, kerf] of [
      ['in', 96, 0.125],
      ['in', 95.5, 0.09375],
      ['in', 48, 1 / 64],
      ['in', 100, 0.1],
      ['mm', 2440, 3.175],
      ['mm', 2400.5, 3.2],
      ['mm', 20000, 0.001],
    ] as const)
      for (const n of [2, 3, 4, 5, 6, 7, 9, 11]) {
        const length = (L - kerf * (n - 1)) / n;
        const job = { stock: 'boards', units, boardLength: L, kerf };
        const o = run(formula, { ...job, parts: [{ length, quantity: n }] });
        expect(o.needed, `${L} / ${n}`).toBe(1);
        expect(o.placements[0].length).toBeCloseTo(length, 5);
        const over = run(formula, { ...job, parts: [{ length: length + 0.001, quantity: n }] });
        expect(over.needed, `${L} / ${n} over`).toBe(2);
      }
  });

  it('fits fine divisions of sheets', () => {
    const o = run(formula, {
      units: 'in',
      kerf: 0.125,
      trim: 1 / 32,
      rotation: 'locked',
      parts: [{ length: (95.9375 - 0.25) / 3, width: (47.9375 - 0.125) / 2, quantity: 6 }],
    });
    expect(o.needed).toBe(1);
    const big = run(formula, {
      sheetLength: 20000,
      sheetWidth: 19999.99999,
      kerf: 0,
      rotation: 'locked',
      parts: [{ length: 10000, width: 19999.99999, quantity: 4 }],
    });
    expect(big.needed).toBe(2);
    expect(big.lowerBound).toBe(2);
    expect(
      run(formula, {
        stock: 'boards',
        boardLength: 100,
        kerf: 0,
        parts: [{ length: 0.1 + 0.2 + 49.7, quantity: 2 }],
      }).needed,
    ).toBe(1);
  });

  it('rips along the length when asked for long strips first', () => {
    const o = run(formula, {
      pattern: 'strips',
      rotation: 'locked',
      parts: [
        { name: 'A', length: 300, width: 200 },
        { name: 'B', length: 300, width: 300 },
      ],
    });
    expect(o.cuts[0]).toMatchObject({ direction: 'Rip', at: 300 });
    const r = random(21);
    for (let n = 0; n < 30; n++) {
      const res = run(formula, {
        pattern: 'strips',
        rotation: n % 2 ? 'free' : 'locked',
        parts: Array.from({ length: 5 }, () => ({
          length: r.int(200, 1100),
          width: r.int(100, 700),
          quantity: r.int(1, 3),
        })),
      });
      for (const c of res.cuts) if (c.step === 1) expect(c.direction).toBe('Rip');
    }
  });

  it('refuses impossible jobs', () => {
    expect(
      refusal(formula, { sheetWidth: 100, trim: 50, parts: [{ length: 10, width: 10 }] }),
    ).toContain('trim leaves nothing');
    expect(refusal(formula, { stock: 'boards', parts: [{ length: 2500 }] })).toContain(
      'does not fit',
    );
  });
});
