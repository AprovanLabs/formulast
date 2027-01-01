import { describe, expect, it } from 'vitest';
import {
  cycles,
  networkLayout,
  overlap,
  pack,
  sankey,
  squarify,
  treeLayout,
  unionArea,
  waterfall,
} from './layout';

describe('layout', () => {
  it('splits a rectangle in proportion', () => {
    const r = squarify([6, 3, 1], { x: 0, y: 0, w: 10, h: 10 });
    expect(r.map((b) => b.w * b.h)).toEqual([
      expect.closeTo(60),
      expect.closeTo(30),
      expect.closeTo(10),
    ]);
    expect(unionArea(r)).toBeCloseTo(100);
  });
  it('measures overlap', () => {
    const a = { x: 0, y: 0, w: 2, h: 2 };
    const b = { x: 1, y: 1, w: 2, h: 2 };
    expect(overlap(a, b)).toBe(1);
    expect(unionArea([a, b])).toBe(7);
  });
  it('finds cycles and lays out flows', () => {
    const links = [
      { from: 'a', to: 'b', value: 5 },
      { from: 'b', to: 'c', value: 3 },
      { from: 'c', to: 'a', value: 1 },
    ];
    expect(cycles(links.slice(0, 2))).toEqual([]);
    expect(cycles(links)).toHaveLength(1);
    const g = sankey(links, 400, 200);
    expect(g.links).toHaveLength(2);
    for (const n of g.nodes) expect(n.y + n.h).toBeLessThanOrEqual(200.001);
  });
  it('lays out trees and networks', () => {
    const t = treeLayout([-1, 0, 0, 4, 3]);
    expect(t.map((n) => n.depth)).toEqual([0, 1, 1]);
    const links = [{ from: 'a', to: 'b' }];
    const at = networkLayout(['a', 'b', 'c'], links, 100, 100);
    expect(at).toEqual(networkLayout(['a', 'b', 'c'], links, 100, 100));
    expect(at.size).toBe(3);
  });
  it('packs rectangles without overlap', () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ w: 20 + i * 3, h: 15 + (i % 4) * 5 }));
    const r = pack([...items, { w: 500, h: 5 }], 100, 80, { gap: 2 });
    expect(r.left).toEqual([12]);
    expect(r.placed).toHaveLength(12);
    for (const p of r.placed) {
      expect(p.x + p.w).toBeLessThanOrEqual(100.001);
      expect(p.y + p.h).toBeLessThanOrEqual(80.001);
      for (const q of r.placed) if (p !== q && p.sheet === q.sheet) expect(overlap(p, q)).toBe(0);
    }
  });
  it('builds waterfall bars', () => {
    expect(waterfall([10, -4, null], [true, false, true])).toEqual([
      { from: 0, to: 10, total: true },
      { from: 10, to: 6, total: false },
      { from: 0, to: 6, total: true },
    ]);
  });
});
