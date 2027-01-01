import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import { hexOf, type Rgb, readHex } from '../_shared/w3-design-css';
import { fitChroma, grade, ladder, lchOf, oklch, parseColor, ratioText, toRgb } from './color';
import formula from './formula';

it('matches published Oklab values', () => {
  // Ottosson's table: linear sRGB red is L 0.627955, a 0.224863, b 0.125846.
  const [L, C, h] = lchOf([255, 0, 0]);
  expect(L).toBeCloseTo(0.627955, 4);
  expect(C).toBeCloseTo(Math.hypot(0.224863, 0.125846), 4);
  expect(h).toBeCloseTo((Math.atan2(0.125846, 0.224863) * 180) / Math.PI, 2);
  // colour-science, through CIE XYZ.
  expect(Math.abs(lchOf([59, 111, 216])[2] - 262.486)).toBeLessThan(0.05);
});

it('round-trips colors through OKLCH', () => {
  for (let r = 0; r < 256; r += 51)
    for (let g = 0; g < 256; g += 51)
      for (let b = 0; b < 256; b += 51) {
        const c: Rgb = [r, g, b];
        expect(hexOf(toRgb(lchOf(c)))).toBe(hexOf(c));
      }
});

it('reads CSS colors', () => {
  const hex = (t: string) => hexOf(parseColor(t, 'color').rgb);
  expect(hex('F80')).toBe('#ff8800');
  expect(hex('RGB(100%, 0%, 0%)')).toBe('#ff0000');
  expect(hex('rgb(300 -5 0)')).toBe('#ff0000');
  expect(hex('oklch(62.8% 0.2577 29.23deg)')).toBe('#ff0000');
  expect(hex('oklch(1 0 0)')).toBe('#ffffff');
  const wide = parseColor('oklch(0.7 100% -400)', 'color').lch;
  expect(wide[2]).toBe(320);
  expect(wide[1]).toBeLessThan(0.4);
  expect(oklch([0.5, 0.1, 359.999])).toBe('oklch(50% 0.1 0)');
});

it('grades contrast without rounding up', () => {
  expect([2.99, 3, 4.5, 7].map(grade)).toEqual(['Fail', 'AA large', 'AA', 'AAA']);
  expect(ratioText(4.499)).toBe('4.49:1');
  expect(ratioText(21)).toBe('21.00:1');
});

it('keeps the given color on its nearest step', () => {
  for (const color of ['#000000', '#ffffff', '#0a0a20', '#fffbe0', '#777777', '#00ff00']) {
    const o = run(formula, { color, spacing: 'keep', count: 7 });
    expect(o.scale.find((s: any) => s.step === o.nearest).hex).toBe(color);
  }
  expect(ladder(5, 1, 0, 0.6).at).toBe(2);
  expect(ladder(5, 1, 0, 0.6).levels[1]).toBeCloseTo(0.8);
});

it('handles grays and the ends of the range', () => {
  const o = run(formula, { color: '#888', lightest: 100, darkest: 0, count: 3, shift: 90 });
  expect(o.scale.map((s: any) => s.hue)).toEqual([null, null, null]);
  expect(o.scale[0].hex).toBe('#ffffff');
  expect(o.scale[2].hex).toBe('#000000');
  expect(o.pairs.rows[0][2]).toBeCloseTo(21, 10);
  expect(o.pairs.rows[2][0]).toBe(o.pairs.rows[0][2]);
  expect(fitChroma(1, 0.2, 40)).toBe(0);
  const gray = run(formula, { color: '#ff0000', vividness: 0 });
  for (const s of gray.scale) expect(new Set(readHex(s.hex)).size).toBe(1);
});

it('suggests the passing shade with the least contrast', () => {
  // On a mid-gray background both ends pass.
  const o = run(formula, { color: '#777', count: 3, background: '#777777', target: 'large' });
  const ok = o.scale.filter((s: any) => s.passes);
  expect(o.pickContrast).toBe(Math.min(...ok.map((s: any) => s.onBackground)));
});

it('stays valid across hues and extremes', () => {
  for (let h = 0; h < 360; h += 30) {
    const o = run(formula, {
      color: `oklch(0.6 0.4 ${h})`,
      count: 15,
      vividness: 300,
      shift: -120,
      lightest: 100,
      darkest: 0,
      name: 'a'.repeat(30),
    });
    expect(o.svg.length).toBeLessThan(50000);
    for (const s of o.scale) {
      const [L] = lchOf(readHex(s.hex)!);
      expect(Math.abs(L * 100 - s.lightness)).toBeLessThan(1);
    }
  }
});

it('refuses unusable input', () => {
  for (const color of ['#12345', 'rgb(1 2)', 'rgb(1deg 2 3)', 'oklch(50% 0.1 20%)', 'rgb(1e3 0 0)'])
    expect(refusal(formula, { color })).toContain('Enter a color');
  expect(refusal(formula, { color: '#fff', background: 'nope' })).toContain('Enter a color');
  expect(refusal(formula, { color: '#fff', name: '__proto__' })).toContain('letters');
});
