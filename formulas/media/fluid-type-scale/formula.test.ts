import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import { shirt, sizeAt, spread } from './fluid';
import formula from './formula';

/** Evaluates the emitted CSS at a viewport width, in px. */
function evaluate(css: string, w: number, root = 16) {
  const len = (s: string) => Number.parseFloat(s) * (s.endsWith('rem') ? root : 1);
  const m = /^clamp\(([^,]+), (\S+) ([+-]) ([\d.]+)(?:vw|vi|cqi), ([^)]+)\)$/.exec(css);
  if (!m) return len(css);
  const mid = len(m[2]) + ((m[3] === '-' ? -1 : 1) * Number(m[4]) * w) / 100;
  return Math.max(len(m[1]), Math.min(mid, len(m[5])));
}

it('emits CSS that reproduces the sizes at every width', () => {
  for (const unit of ['rem', 'px'])
    for (const [minBase, minRatio, maxBase, maxRatio] of [
      [16, 1.2, 20, 1.25],
      [20, 1.5, 14, 1.1],
      [14, 1.1, 24, 1.6],
    ]) {
      const span = { w0: 320, w1: 1440 };
      const o = run(formula, {
        minBase,
        minRatio,
        maxBase,
        maxRatio,
        minWidth: 320,
        maxWidth: 1440,
        unit,
        root: 18,
      });
      for (const r of o.scale)
        for (const w of [200, 320, 500, 900, 1440, 2000]) {
          const want = sizeAt(r.narrow, r.wide, span, w);
          expect(Math.abs(evaluate(r.value, w, 18) - want) / want).toBeLessThan(2e-3);
        }
    }
});

it('writes plain lengths when nothing changes', () => {
  const o = run(formula, { minBase: 16, maxBase: 16, minRatio: 1, maxRatio: 1 });
  expect(new Set(o.scale.map((r: any) => r.value))).toEqual(new Set(['1rem']));
  expect(o.growth).toBe(1);
});

it('holds sizes outside the range', () => {
  expect(run(formula, { minBase: 16, maxBase: 20, preview: 100 }).lead).toBe(16);
  expect(run(formula, { minBase: 16, maxBase: 20, preview: 5000 }).lead).toBe(20);
});

it('names steps', () => {
  expect([-5, -4, -1, 0, 1, 3, 4, 10].map(shirt)).toEqual([
    '4xs',
    '3xs',
    'sm',
    'base',
    'md',
    'xl',
    '2xl',
    '8xl',
  ]);
  const o = run(formula, {
    mode: 'custom',
    sizes: [{ name: 'constructor', narrow: 10, wide: 20 }],
  });
  expect(o.scale[0].name).toBe('--text-constructor');
});

it('thins long scales for the chart', () => {
  const s = spread(16, 8, 10);
  expect(s).toHaveLength(8);
  expect(s).toContain(10);
  expect([s[0], s[7]]).toEqual([0, 15]);
  const o = run(formula, { minBase: 16, maxBase: 20, above: 10, below: 5, minWidth: 100 });
  expect(new Set(o.curve.map((c: any) => c.step)).size).toBe(8);
});

it('refuses unusable input', () => {
  expect(refusal(formula, { minBase: 100, maxBase: 100, maxRatio: 2 })).toContain('2000 px');
  expect(refusal(formula, { minBase: 6, maxBase: 6, minRatio: 2, below: 5 })).toContain('1 px');
  expect(refusal(formula, { minBase: 16, maxBase: 16, prefix: '1;}' })).toContain('letters');
  expect(
    refusal(formula, { mode: 'custom', sizes: [{ name: '__proto__', narrow: 1, wide: 2 }] }),
  ).toContain('letters');
});
