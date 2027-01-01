import { seeded } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('places every piece inside the fabric without overlaps', () => {
  const rnd = seeded(7);
  for (let k = 0; k < 100; k++) {
    const fabricWidth = 30 + Math.floor(rnd() * 60);
    const rotate = k % 2 === 0;
    const pieces = Array.from({ length: 1 + Math.floor(rnd() * 10) }, () => ({
      width: 1 + Math.round(rnd() * (rotate ? 80 : fabricWidth - 2) * 4) / 4,
      length: 1 + Math.round(rnd() * (fabricWidth - 2) * 4) / 4,
      count: 1 + Math.floor(rnd() * 5),
    }));
    const inputs = { pieces, fabricWidth, rotate };
    const out = run(formula, inputs);
    expect(run(formula, inputs)).toEqual(out);
    const L = out.layout;
    expect(L.length).toBe(pieces.reduce((t, p) => t + p.count, 0));
    L.forEach((a: any, i: number) => {
      expect(a.fromLeft + a.across).toBeLessThanOrEqual(fabricWidth);
      expect(a.fromStart + a.along).toBeLessThanOrEqual(out.layoutLength);
      for (const b of L.slice(i + 1)) {
        const apart =
          a.fromLeft + a.across <= b.fromLeft ||
          b.fromLeft + b.across <= a.fromLeft ||
          a.fromStart + a.along <= b.fromStart ||
          b.fromStart + b.along <= a.fromStart;
        expect(apart).toBe(true);
      }
    });
  }
});
