import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import { FOOT } from '../_shared/w3-spaces-plan';
import { shaken, switched } from '../_shared/w3-spaces-testing';
import formula from './formula';
import { type Corner, type Kind, outline, parts, plan, type Shape } from './sketch';

let seed = 11;
const int = (lo: number, hi: number) => {
  seed = (seed * 16807) % 2147483647;
  return lo + (seed % (hi - lo + 1));
};
const CORNERS: Corner[] = ['topRight', 'bottomRight', 'bottomLeft', 'topLeft'];

describe('room sketch', () => {
  it('matches counting unit cells', () => {
    for (let n = 0; n < 30; n++) {
      const shapes: any[] = [];
      const notches: any[] = [];
      const cells: { kind: Kind; has: (x: number, y: number) => boolean }[] = [];
      for (let k = 0; k < 6; k++) {
        const kind: Kind = k < 3 ? 'add' : (['subtract', 'floor', 'add'] as Kind[])[int(0, 2)];
        const s = {
          name: `S${k}`,
          kind,
          width: int(2, 8),
          depth: int(2, 8),
          x: int(0, 8),
          y: int(0, 8),
        };
        shapes.push(s);
        const c =
          k % 2
            ? null
            : {
                shape: s.name,
                corner: CORNERS[int(0, 3)],
                width: int(1, s.width - 1),
                depth: int(1, s.depth - 1),
              };
        if (c) notches.push(c);
        cells.push({
          kind,
          has: (x, y) => {
            const [u, v] = [x - s.x, y - s.y];
            if (u < 0 || v < 0 || u >= s.width || v >= s.depth) return false;
            if (!c) return true;
            const inX = c.corner.endsWith('Right') ? u >= s.width - c.width : u < c.width;
            const inY = c.corner.startsWith('bottom') ? v >= s.depth - c.depth : v < c.depth;
            return !(inX && inY);
          },
        });
      }
      const any = (kind: Kind, x: number, y: number) =>
        cells.some((c) => c.kind === kind && c.has(x, y));
      const room = (x: number, y: number) => any('add', x, y) && !any('subtract', x, y);
      let [ceiling, floor, edge] = [0, 0, 0];
      for (let x = 0; x < 17; x++)
        for (let y = 0; y < 17; y++) {
          if (!room(x, y)) continue;
          ceiling++;
          if (!any('floor', x, y)) floor++;
          for (const [a, b] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ])
            if (!room(x + a, y + b)) edge++;
        }
      const o = run(formula, { shapes, notches });
      expect([o.ceiling, o.floor, o.perimeter]).toEqual([ceiling, floor, edge]);
    }
  });

  it('draws the same L it measures', () => {
    const s = { name: 'a', kind: 'add' as Kind, width: 5, depth: 4, x: 1, y: 2 };
    for (const corner of CORNERS) {
      const n = { shape: 'a', corner, width: 2, depth: 1 };
      const pts = outline(s, n);
      const area = pts.reduce((t, [x, y], i) => {
        const [u, v] = pts[(i + 1) % pts.length];
        return t + (x * v - u * y) / 2;
      }, 0);
      expect(area).toBe(18);
      expect(parts(s, n).reduce((t, r) => t + r.w * r.h, 0)).toBe(18);
      // The missing corner lies in no part.
      const [cx, cy] = [
        corner.endsWith('Right') ? 5.9 : 1.1,
        corner.startsWith('bottom') ? 5.9 : 2.1,
      ];
      expect(
        parts(s, n).some((r) => cx > r.x && cx < r.x + r.w && cy > r.y && cy < r.y + r.h),
      ).toBe(false);
    }
  });

  const sq = { width: 4, depth: 4 };
  it('counts identical shapes once and separates diagonal neighbors', () => {
    expect(run(formula, { shapes: [sq, sq] }).floor).toBe(16);
    const o = run(formula, { shapes: [sq, { ...sq, x: 4, y: 4 }] });
    expect(o.regions).toBe(2);
    expect(o.perimeter).toBe(32);
  });

  it('joins edges that differ by rounding', () => {
    const o = run(formula, {
      shapes: [
        { width: 0.1 + 0.2, depth: 1 },
        { width: 1, depth: 1, x: 0.3 },
      ],
    });
    expect(o.regions).toBe(1);
    expect(o.perimeter).toBeCloseTo(4.6);
  });

  const KEYS = ['width', 'depth', 'x', 'y', 'height'];
  const counts = (i: any) => {
    const o = run(formula, i);
    return [o.regions, o.edges.length, o.breakdown.map((b: any) => b.change !== 0)];
  };
  const chain = {
    shapes: [
      { name: 'A', width: 2.7, depth: 4 },
      { name: 'B', width: 4.9, depth: 4, x: 2.7 },
      { name: 'C', width: 2.4, depth: 4, x: 7.6 },
    ],
  };
  const notched = {
    shapes: [
      { name: 'A', width: 4.3, depth: 3.7 },
      { name: 'B', width: 1.9, depth: 1.3, x: 2.4 },
      { name: 'C', kind: 'subtract', width: 0.7, depth: 1.1, x: 3.6, y: 2.6 },
    ],
    notches: [{ shape: 'A', corner: 'topRight', width: 1.9, depth: 1.3 }],
  };

  it('keeps edges joined through unit round trips and small errors', () => {
    const o = run(formula, switched(chain, KEYS, FOOT, 6));
    expect(o.regions).toBe(1);
    expect(o.perimeter).toBeCloseTo(91.86, 1);
    const cases = [chain, notched, ...formula.spec.examples.map((e) => e.inputs as any)];
    for (const c of cases) {
      const want = counts(c);
      for (const digits of [6, 5]) {
        const there = switched(c, KEYS, FOOT, digits);
        expect(counts(there)).toEqual(want);
        expect(counts(switched(there, KEYS, FOOT, digits))).toEqual(want);
      }
      const by = c.units === 'us' ? 0.004 : 0.0012;
      for (const seed of [1, 2, 3, 4]) expect(counts(shaken(c, KEYS, by, seed))).toEqual(want);
    }
  });

  it('joins lengths rounded by hand to 0.01 ft', () => {
    // 1.235 m, 2.345 m, and 3.58 m, each rounded on its own.
    const ft = (m: number) => Math.round((m / FOOT) * 100) / 100;
    for (let n = 0; n < 40; n++) {
      const [a, b] = [1.2 + n * 0.0371, 2 + n * 0.0213];
      const o = run(formula, {
        units: 'us',
        shapes: [
          { width: ft(a), depth: 10 },
          { width: ft(b), depth: 10, x: ft(a) },
          { width: 5, depth: 10, x: ft(a + b) },
        ],
      });
      expect([o.regions, o.edges.length]).toEqual([1, 4]);
    }
    // A real gap stays a gap.
    expect(run(formula, { shapes: [sq, { ...sq, x: 4.02 }] }).regions).toBe(2);
  });

  it('snaps notches in the drawing too', () => {
    const shapes: Shape[] = [
      { name: 'A', kind: 'add', width: 4, depth: 4, x: 0, y: 0 },
      { name: 'B', kind: 'add', width: 2, depth: 1, x: 2.003, y: 0 },
    ];
    const got = plan(shapes, [{ shape: 'A', corner: 'topRight', width: 2, depth: 1 }], 'm');
    expect(got.sketch.regions).toBe(1);
    expect(got.sketch.walls).toHaveLength(4);
    expect(got.shapes[1].x).toBe(2);
    expect(
      refusal(formula, { shapes: [sq], notches: [{ shape: 'Shape 1', width: 3.998, depth: 1 }] }),
    ).toContain('narrower');
  });

  it('allows a fully covered floor and ignores cutouts outside', () => {
    const o = run(formula, {
      shapes: [sq, { ...sq, kind: 'floor' }, { ...sq, kind: 'subtract', x: 50 }],
    });
    expect(o.floor).toBe(0);
    expect(o.ceiling).toBe(16);
  });

  it('keeps odd and repeated names apart and escapes them', () => {
    const o = run(formula, {
      shapes: ['__proto__', 'constructor', 'A', 'a', '<b>&'].map((name, i) => ({
        ...sq,
        name,
        x: i * 4,
      })),
      notches: [
        { shape: '__proto__', width: 1, depth: 1 },
        { shape: 'A 2', width: 1, depth: 1 },
      ],
    });
    expect(o.floor).toBe(78);
    expect(o.breakdown[3].name).toBe('a 2');
    expect(o.svg).not.toContain('<b>');
  });

  it('refuses impossible sketches', () => {
    expect(refusal(formula, { shapes: [sq, { ...sq, kind: 'subtract' }] })).toContain('whole room');
    expect(refusal(formula, { shapes: [sq], openings: [{ width: 10, height: 10 }] })).toContain(
      'cover more',
    );
    const n = { shape: 'Shape 1', width: 1, depth: 1 };
    expect(refusal(formula, { shapes: [sq], notches: [n, n] })).toContain('two notches');
  });
});
