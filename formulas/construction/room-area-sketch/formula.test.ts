import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { type Corner, type Kind, outline, parts } from './sketch';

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
