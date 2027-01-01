import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import { shaken, switched } from '../_shared/w3-spaces-testing';
import formula from './formula';
import { axis, best, fewestCuts, phases, settle } from './tiles';

/** Every piece of one row, found by clipping a long run of tiles. */
function row(span: number, tile: number, joint: number, o: number): number[] {
  const p = tile + joint;
  const out: number[] = [];
  for (let s = o - 2 * p; s < span; s += p) {
    const len = Math.min(s + tile, span) - Math.max(s, 0);
    if (len > p * 1e-6) out.push(len);
  }
  return out;
}
function scan(span: number, tile: number, joint: number, cycle: number, rows: number, o: number) {
  let [least, cuts] = [tile, 0];
  for (let r = 0; r < rows; r++)
    for (const len of row(span, tile, joint, o + ((r % cycle) * (tile + joint)) / cycle)) {
      least = Math.min(least, len);
      if (len < tile - 1e-5) cuts++;
    }
  return { least, cuts };
}

let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe('tile search', () => {
  it('matches a brute-force scan', () => {
    for (let n = 0; n < 24; n++) {
      const tile = 10 + Math.round(rnd() * 30);
      const joint = [0, 0.3, 2][n % 3];
      const span = Math.round(tile * (0.6 + rnd() * 6) * 10) / 10;
      const cycle = 1 + (n % 4);
      const rows = 5;
      const a = { span, tile, joint };
      const ph = phases(a, cycle, rows);
      const N = 1500;
      const samples = Array.from({ length: N }, (_, k) =>
        scan(span, tile, joint, cycle, rows, (k * (tile + joint)) / N),
      );
      const top = Math.max(...samples.map((s) => s.least));
      const got = best(a, ph, 'avoid', 0);
      expect(got.least).toBeGreaterThanOrEqual(top - 1e-4 * tile);
      expect(
        Math.abs(scan(span, tile, joint, cycle, rows, got.offset).least - got.least),
      ).toBeLessThan(1e-4 * tile);
      const few = best(a, ph, 'fewest', tile * 0.3);
      const ok = samples.filter((s) => s.least >= tile * 0.3);
      if (ok.length) {
        expect(few.least).toBeGreaterThanOrEqual(tile * 0.3 - 1e-4 * tile);
        expect(few.cuts).toBeLessThanOrEqual(Math.min(...ok.map((s) => s.cuts)));
        expect(scan(span, tile, joint, cycle, rows, few.offset).cuts).toBe(few.cuts);
      } else if (top < tile * 0.3 - 0.1) expect(few.least).toBeCloseTo(got.least, 6);
    }
  });

  it('finds the fewest cut pieces over the whole surface', () => {
    const count = (
      w: number,
      h: number,
      tw: number,
      th: number,
      j: number,
      c: number,
      ox: number,
      oy: number,
    ) => {
      let [cuts, ok] = [0, true];
      row(h, th, j, oy).forEach((v, r) => {
        if (v < th / 5 - 1e-6) ok = false;
        for (const u of row(w, tw, j, ox + ((r % c) * (tw + j)) / c)) {
          if (u < tw / 5 - 1e-6) ok = false;
          if (u < tw - 1e-6 || v < th - 1e-6) cuts++;
        }
      });
      return ok ? cuts : Number.POSITIVE_INFINITY;
    };
    const cases = [
      [379, 187, 56, 29, 0, 2],
      [392, 223, 22, 15, 0, 2],
      [168, 155, 43, 17, 0.5, 3],
      [160, 160, 40, 17, 0, 4],
    ];
    for (const [w, h, tw, th, j, c] of cases) {
      const got = fewestCuts(
        { span: w, tile: tw, joint: j },
        { span: h, tile: th, joint: j },
        c,
        0.2,
      )!;
      let least = Number.POSITIVE_INFINITY;
      for (let a = 0; a < 40; a++)
        for (let b = 0; b < 40; b++)
          least = Math.min(
            least,
            count(w, h, tw, th, j, c, (a * (tw + j)) / 40, (b * (th + j)) / 40),
          );
      expect(count(w, h, tw, th, j, c, got.ox, got.oy)).toBeLessThanOrEqual(least);
    }
  });

  const base = { width: 200, height: 150, tileWidth: 40, tileHeight: 40, joint: 0 };

  it('handles a tile larger than the surface', () => {
    const o = run(formula, { ...base, width: 20, height: 20, pattern: 'third' });
    expect(o.pieces).toHaveLength(1);
    expect(o.pieces[0].width).toBeCloseTo(20);
    expect(o.offcut).toBeCloseTo(75);
  });

  it('wraps manual offsets and treats a hair under whole as whole', () => {
    const o = run(formula, { ...base, height: 160, mode: 'manual', offsetX: 120, offsetY: 0 });
    expect(o.cut).toBe(0);
    expect(o.startX).toBe(0);
    expect(o.smallest).toBeNull();
    expect(o.boxes).toBeNull();
  });

  it('falls back to the widest cut when no offset avoids slivers', () => {
    const o = run(formula, { ...base, width: 100, height: 40, mode: 'fewest', limit: 75 });
    // 100 = 30 + 40 + 30
    expect(o.smallest).toBeCloseTo(75);
    const q = run(formula, { ...base, width: 90, height: 40, mode: 'fewest', limit: 75 });
    expect(q.smallest).toBeCloseTo(62.5);
    expect(q.advice).toContain('No offset');
  });

  it('keeps the largest layout inside limits', () => {
    const o = run(formula, {
      width: 300,
      height: 300,
      tileWidth: 10,
      tileHeight: 10,
      pattern: 'quarter',
    });
    expect(o.pieces.length).toBeLessThanOrEqual(1000);
    expect(o.svg.length).toBeLessThan(50000);
  });

  const KEYS = ['width', 'height', 'tileWidth', 'tileHeight', 'joint', 'gap', 'offsetX', 'offsetY'];
  const counts = (i: any) => {
    const o = run(formula, i);
    return [o.tiles, o.whole, o.cut, o.slivers, o.balanced, o.boxes, o.cuts.length];
  };
  const turn = (i: any, digits: number) => switched(i, KEYS, 2.54, digits, { joint: [0.3, 0.125] });

  it('keeps counts through unit round trips and small errors', () => {
    const cases = [
      ...formula.spec.examples.map((e) => e.inputs as any),
      { width: 302.7, height: 302.7, tileWidth: 30, tileHeight: 30, mode: 'corner', spare: 0 },
      { width: 1211.7, height: 60.3, tileWidth: 30, tileHeight: 30 },
      { width: 225, height: 90, tileWidth: 30, tileHeight: 15, joint: 0, pattern: 'half' },
      { ...base, width: 230, height: 160, mode: 'manual', offsetX: 40, offsetY: 0 },
    ];
    for (const c of cases) {
      const want = counts(c);
      for (const digits of [6, 5]) {
        const there = turn(c, digits);
        expect(counts(there)).toEqual(want);
        expect(counts(turn(there, digits))).toEqual(want);
      }
      const by = c.units === 'us' ? 0.004 : 0.01;
      for (const seed of [1, 2, 3, 4])
        expect(
          counts(shaken(c, ['width', 'height', 'gap', 'offsetX', 'offsetY'], by, seed)),
        ).toEqual(want);
    }
    expect(counts(turn(formula.spec.examples[5].inputs, 6)).slice(0, 3)).toEqual([25, 20, 5]);
  });

  it('keeps a fit with a joint at both ends through a unit switch', () => {
    const wall = { width: 334, height: 214, tileWidth: 30, tileHeight: 30, joint: 0.5 };
    expect(counts(turn(wall, 6))).toEqual(counts(wall));
    const square = { width: 95, height: 95, tileWidth: 10, tileHeight: 10, joint: 0.5, spare: 0 };
    expect(counts(turn(square, 6)).slice(0, 3)).toEqual([81, 81, 0]);
    for (const [tile, joint] of [
      [10, 0.5],
      [20, 0.3],
      [30, 0.5],
      [60, 1],
    ])
      for (const n of [3, 7, 11]) {
        const span = n * tile + (n + 1) * joint;
        const c = { width: span, height: span - joint, tileWidth: tile, tileHeight: tile, joint };
        for (const pattern of ['straight', 'half']) {
          const want = counts({ ...c, pattern });
          expect(counts(turn({ ...c, pattern }, 6))).toEqual(want);
        }
      }
  });

  it('absorbs lengths rounded by hand to 0.1 in', () => {
    // 250 cm of 50 cm tiles is 98.4252 in of 19.685 in tiles.
    const wall = { units: 'us', width: 98.4, height: 19.7, tileWidth: 19.685, tileHeight: 19.685 };
    for (const mode of ['corner', 'avoid', 'fewest'])
      expect(run(formula, { ...wall, joint: 0, mode }).cut).toBe(0);
    expect(run(formula, { ...wall, width: 98.0, joint: 0, mode: 'corner' }).cut).toBe(1);
    // A hand-set offset a hair off a whole tile.
    const o = run(formula, { ...base, height: 160, mode: 'manual', offsetX: 0.1, offsetY: 39.9 });
    expect([o.cut, o.startX, o.startY]).toEqual([0, 0, 0]);
    // Two strips of half a tile still share one.
    const u = run(formula, {
      ...base,
      width: 100.06,
      height: 80,
      mode: 'corner',
      share: true,
      spare: 0,
    });
    expect(u.tiles).toBe(5);
  });

  it('gives the drawing the same snapped axis', () => {
    const a = axis(200.1, 40, 0, 1, 'cm');
    expect(a.span).toBe(200);
    expect(settle(a, phases(a, 1, 1), 0.1)).toBe(0);
    // Small tiles keep the 0.5 mm floor.
    expect(axis(100, 2, 0, 1, 'cm').tol).toBeCloseTo(0.05);
  });

  it('refuses impossible layouts', () => {
    expect(refusal(formula, { ...base, width: 10, gap: 5 })).toContain('no room');
    expect(refusal(formula, { ...base, tileWidth: 5, tileHeight: 5 })).toContain('limit is 1,000');
  });
});
