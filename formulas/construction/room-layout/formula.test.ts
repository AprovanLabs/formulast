import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { FACING, type Facing, type Item, inSwing, largestOpen, NEEDS, SIDES, turned } from './room';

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

  it('refuses impossible doors', () => {
    const one = { ...room, items: [box] };
    expect(refusal(formula, { ...one, doors: [{ at: 0 }, { at: 0.5 }] })).toContain('overlaps');
    expect(refusal(formula, { ...one, depth: 1, doors: [{ width: 2 }] })).toContain('wider than');
  });
});
