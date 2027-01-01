import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import { FOOT, SIDES } from '../_shared/w3-spaces-plan';
import { shaken, switched } from '../_shared/w3-spaces-testing';
import formula from './formula';
import {
  bedside,
  FACING,
  type Facing,
  headOf,
  type Item,
  inSwing,
  inspect,
  largestOpen,
  NEEDS,
  turned,
} from './room';

let seed = 5;
const int = (lo: number, hi: number) => {
  seed = (seed * 16807) % 2147483647;
  return lo + (seed % (hi - lo + 1));
};
const kinds = (o: any) => o.issues.map((q: any) => q.kind);

describe('room layout', () => {
  it('matches a unit-cell model of gaps, floor, and open space', () => {
    for (let n = 0; n < 25; n++) {
      const [W, H] = [10, 8];
      const items = Array.from({ length: 4 }, () => {
        const [width, depth] = [int(1, 4), int(1, 4)];
        return { width, depth, x: int(0, W - width), y: int(0, H - depth) };
      });
      const covers = (t: (typeof items)[0], x: number, y: number) =>
        x >= t.x && x < t.x + t.width && y >= t.y && y < t.y + t.depth;
      const used = (x: number, y: number, skip = -1) =>
        items.some((t, k) => k !== skip && covers(t, x, y));
      let free = 0;
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (!used(x, y)) free++;
      const o = run(formula, { width: W, depth: H, items });
      expect(o.free).toBe(free);
      items.forEach((t, k) => {
        const walk = (dx: number, dy: number) => {
          let g = 0;
          for (;;) {
            const x0 = dx > 0 ? t.x + t.width + g : dx < 0 ? t.x - 1 - g : t.x;
            const y0 = dy > 0 ? t.y + t.depth + g : dy < 0 ? t.y - 1 - g : t.y;
            if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return g;
            for (let m = 0; m < (dx ? t.depth : t.width); m++)
              if (used(dx ? x0 : x0 + m, dx ? y0 + m : y0, k)) return g;
            g++;
          }
        };
        const p = o.pieces[k];
        expect([p.left, p.right, p.top, p.bottom]).toEqual([
          walk(-1, 0),
          walk(1, 0),
          walk(0, -1),
          walk(0, 1),
        ]);
      });
      let most = 0;
      for (let a = 0; a < W; a++)
        for (let b = 0; b < H; b++) {
          let lim = W;
          for (let d = b; d < H && !used(a, d); d++) {
            let c = a;
            while (c < lim && !used(c, d)) c++;
            lim = c;
            most = Math.max(most, (c - a) * (d - b + 1));
          }
        }
      const r = largestOpen(
        W,
        H,
        items.map((t) => ({ x: t.x, y: t.y, w: t.width, h: t.depth })),
        1e-9,
      );
      expect(r.w * r.h).toBe(most);
    }
  });

  it('matches sampled door swings on every wall', () => {
    const [W, H] = [6, 5];
    for (const wall of SIDES)
      for (const kind of ['hingeStart', 'hingeEnd'] as const) {
        const d = { wall, kind, at: 1, width: 2 };
        const u = kind === 'hingeStart' ? 1 : 3;
        const [hx, hy] = { top: [u, 0], bottom: [u, H], left: [0, u], right: [W, u] }[wall];
        for (let n = 0; n < 20; n++) {
          const r = { x: int(0, 20) / 4, y: int(0, 16) / 4, w: 0.8, h: 0.6 };
          let hit = false;
          for (let a = 0; a <= 40; a++)
            for (let b = 0; b <= 40; b++) {
              const [x, y] = [r.x + (a / 40) * r.w, r.y + (b / 40) * r.h];
              const along = wall === 'top' || wall === 'bottom' ? x : y;
              if (along > 1 && along < 3 && Math.hypot(x - hx, y - hy) < 2 - 1e-9) hit = true;
            }
          expect(inSwing(d, W, H, r, 1e-9)).toBe(hit);
        }
      }
  });

  it('turns four times back to the start', () => {
    for (const facing of Object.keys(FACING) as Facing[]) {
      const t: Item = { name: 'a', width: 2, depth: 1, x: 1, y: 1, clearance: 1, facing };
      const once = turned(t);
      expect(NEEDS[once.facing].map((s) => SIDES.indexOf(s)).sort()).toEqual(
        NEEDS[facing].map((s) => (SIDES.indexOf(s) + 1) % 4).sort(),
      );
      const head = headOf(facing);
      expect(headOf(once.facing)).toBe(head && SIDES[(SIDES.indexOf(head) + 1) % 4]);
      expect(turned(turned(turned(once)))).toEqual(t);
    }
  });

  const room = { width: 4, depth: 4, walkway: 0 };
  const box = { width: 1, depth: 1 };
  it('lets touching pieces and exact clearances pass', () => {
    expect(run(formula, { ...room, items: [box, { ...box, x: 1 }] }).problems).toBe(0);
    expect(kinds(run(formula, { ...room, items: [box, { ...box, x: 0.9 }] }))).toEqual(['overlap']);
    const t = { ...box, clearance: 1, facing: 'right' };
    expect(run(formula, { ...room, items: [t, { ...box, x: 2 }] }).problems).toBe(0);
    expect(run(formula, { ...room, items: [t, { ...box, x: 1.5 }] }).issues[0].short).toBe(0.5);
  });

  it('handles a full room and pieces wholly outside', () => {
    const o = run(formula, { ...room, items: [{ width: 4, depth: 4 }] });
    expect([o.free, o.covered, o.largest]).toEqual([0, 100, null]);
    const q = run(formula, { ...room, items: [{ ...box, x: 10 }] });
    expect([q.free, kinds(q)]).toEqual([16, ['outside']]);
  });

  it('passes a path of exactly the walkway width', () => {
    const at = (w: number) =>
      run(formula, {
        width: 4,
        depth: 6,
        walkway: 1,
        items: [
          { width: w, depth: 1, y: 2.5 },
          { ...box, x: 1 },
        ],
        doors: [{ kind: 'open', wall: 'bottom', at: 1.5, width: 1 }],
      }).pieces[1].reachable;
    expect(at(3)).toBe(true);
    expect(at(3.1)).toBe(false);
  });

  it('reports a blocked entrance once and ignores windows', () => {
    const o = run(formula, {
      width: 4,
      depth: 4,
      items: [{ width: 4, depth: 1, y: 3 }, box],
      doors: [{ kind: 'open', at: 1, width: 1 }],
    });
    expect(kinds(o)).toEqual(['door', 'unreachable']);
    const q = run(formula, {
      width: 4,
      depth: 4,
      items: [{ ...box, y: 3 }],
      doors: [{ kind: 'glazing' }],
    });
    expect([q.problems, q.pieces[0].reachable]).toEqual([0, null]);
  });

  it('keeps odd names apart and escapes them', () => {
    const o = run(formula, {
      ...room,
      items: ['__proto__', 'constructor', '<i>', '<i>'].map((name, k) => ({ ...box, name, x: k })),
    });
    expect(o.pieces.map((p: any) => p.name)).toEqual(['__proto__', 'constructor', '<i>', '<i> 2']);
    expect(o.svg).toContain('&lt;i&gt;');
  });

  const KEYS = ['width', 'depth', 'x', 'y', 'clearance', 'at', 'walkway', 'approach'];
  const counts = (i: any) => {
    const o = run(formula, i);
    return [o.problems, kinds(o), o.pieces.map((p: any) => p.reachable)];
  };
  const turn = (i: any, digits: number) =>
    switched(i, KEYS, FOOT, digits, { walkway: [0.75, 2.5], approach: [0.6, 2] });
  const flush = {
    width: 5.5,
    depth: 4.3,
    walkway: 0.7,
    items: [
      { width: 1.6, depth: 1.1, x: 3.9, y: 0, clearance: 0.7 },
      { width: 1.3, depth: 0.9, x: 2.6, y: 0 },
      { width: 1.1, depth: 0.8, x: 3.9, y: 1.8 },
      { width: 0.9, depth: 0.7, x: 0, y: 3.6 },
    ],
    doors: [
      { kind: 'open', wall: 'bottom', at: 4.6, width: 0.9 },
      { kind: 'glazing', wall: 'bottom', at: 3.3, width: 1.3 },
      { kind: 'hingeStart', wall: 'left', at: 0, width: 0.9 },
    ],
  };

  it('keeps flush edges through unit round trips and small errors', () => {
    const one = { width: 5.5, depth: 4, walkway: 0, items: [{ width: 1.6, depth: 1, x: 3.9 }] };
    expect(run(formula, turn(one, 6)).problems).toBe(0);
    for (const c of [one, flush, ...formula.spec.examples.map((e) => e.inputs as any)]) {
      const want = counts(c);
      for (const digits of [6, 5]) {
        const there = turn(c, digits);
        expect(counts(there)).toEqual(want);
        expect(counts(turn(there, digits))).toEqual(want);
      }
      const by = c.units === 'us' ? 0.004 : 0.0012;
      for (const seed of [1, 2, 3, 4]) expect(counts(shaken(c, KEYS, by, seed))).toEqual(want);
    }
  });

  it('accepts lengths rounded by hand to 0.01 ft', () => {
    const ft = (m: number) => Math.round((m / FOOT) * 100) / 100;
    for (let n = 0; n < 40; n++) {
      const [a, b, c] = [1.2 + n * 0.0371, 0.9 + n * 0.0213, 0.6 + n * 0.0117];
      const o = run(formula, {
        units: 'us',
        width: ft(a + b + c),
        depth: 12,
        walkway: 0,
        items: [
          { width: ft(a), depth: 3, clearance: ft(c), facing: 'right' },
          { width: ft(b), depth: 3, x: ft(a + c) },
          { width: ft(a), depth: 3, y: 3 },
        ],
        doors: [{ kind: 'open', at: ft(a + b), width: ft(c) }],
      });
      expect(o.problems).toBe(0);
    }
    // A real overlap still counts.
    expect(kinds(run(formula, { ...room, items: [box, { ...box, x: 0.98 }] }))).toEqual([
      'overlap',
    ]);
  });

  it('hands the drawing snapped edges', () => {
    const t: Item = {
      name: 'a',
      width: 1,
      depth: 1,
      x: 3.003,
      y: 0.002,
      clearance: 0,
      facing: 'top',
    };
    const r = inspect(4, 4, [t], [{ wall: 'top', kind: 'open', at: 3.002, width: 1 }], 0, 0.6);
    const [s, d] = [r.items[0], r.doors[0]];
    expect([s.x, s.y]).toEqual([d.at, 0]);
    expect(s.x + s.width).toBeCloseTo(4, 12);
    expect(d.at + d.width).toBeCloseTo(4, 12);
  });

  it('lets nightstands stand beside the head of a bed', () => {
    const bed = {
      name: 'Bed',
      width: 1.6,
      depth: 2,
      x: 1.2,
      y: 0,
      clearance: 0.6,
      facing: 'bedTop',
    };
    const stand = { width: 0.5, depth: 0.4 };
    const o = run(formula, {
      width: 4,
      depth: 4,
      items: [bed, { ...stand, x: 0.7 }, { ...stand, x: 2.8 }],
      doors: [{ kind: 'open', wall: 'bottom', at: 1.5, width: 0.9 }],
    });
    expect(o.problems).toBe(0);
    expect(o.pieces[0]).toMatchObject({ left: 1.2, right: 1.2, reachable: true });
    // The same pieces under a plain three-sided clearance still clash.
    expect(
      run(formula, {
        ...room,
        items: [
          { ...bed, facing: 'notTop' },
          { ...stand, x: 0.7 },
        ],
      }).problems,
    ).toBe(1);
    // Furniture farther down the side, or at the foot, still blocks.
    expect(kinds(run(formula, { ...room, items: [bed, { ...stand, x: 0.7, y: 1 }] }))).toEqual([
      'clearance',
    ]);
    expect(kinds(run(formula, { ...room, items: [bed, { ...stand, x: 1.5, y: 2 }] }))).toEqual([
      'clearance',
    ]);
    expect(kinds(run(formula, { ...room, items: [{ ...bed, x: 0 }] }))).toEqual(['clearance']);
  });

  it('places nightstands beside a bed facing any way', () => {
    let bed: Item = {
      name: 'Bed',
      width: 1.6,
      depth: 2,
      x: 1.7,
      y: 1.5,
      clearance: 0.6,
      facing: 'bedTop',
    };
    const stand: Item = {
      name: 'N',
      width: 0.5,
      depth: 0.4,
      x: 0,
      y: 0,
      clearance: 0,
      facing: 'bottom',
    };
    for (let n = 0; n < 4; n++) {
      const a = bedside(stand, [bed], 5, 5);
      const b = bedside(stand, [bed, a], 5, 5);
      expect([a, b]).not.toContain(stand);
      const r = inspect(5, 5, [bed, a, b], [], 0, 0);
      expect(r.issues).toEqual([]);
      const long = r.zones[0].filter((z) => Math.abs(Math.max(z.r.w, z.r.h) - 1.6) < 1e-9);
      expect(long).toHaveLength(3);
      bed = turned(bed);
    }
  });

  it('refuses impossible doors', () => {
    const one = { ...room, items: [box] };
    expect(refusal(formula, { ...one, doors: [{ at: 0 }, { at: 0.5 }] })).toContain('overlaps');
    expect(refusal(formula, { ...one, depth: 1, doors: [{ width: 2 }] })).toContain('wider than');
  });
});
