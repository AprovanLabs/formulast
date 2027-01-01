import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

describe('color harmony', () => {
  it('uses the standard offsets', () => {
    expect(run(formula, { color: '#ff0000', scheme: 'tetradic' }).palette).toEqual([
      '#ff0000',
      '#ffff00',
      '#00ffff',
      '#0000ff',
    ]);
    expect(run(formula, { color: '#336699', scheme: 'triadic' }).palette).toEqual([
      '#336699',
      '#993366',
      '#669933',
    ]);
    expect(run(formula, { color: '#2e86c1', scheme: 'splitComplementary' }).palette).toEqual([
      '#2e86c1',
      '#c12e3d',
      '#c1b32e',
    ]);
    expect(
      run(formula, { color: 'hsl(0 100% 50%)', scheme: 'square' }).colors.map((c: any) => c.offset),
    ).toEqual([0, 90, 180, 270]);
  });

  it('reduces chroma outside sRGB', () => {
    const [, other] = run(formula, { color: '#f00', wheel: 'oklch' }).colors;
    expect(other.reduced).toBe(true);
    expect(other.hue).toBeCloseTo(209.22, 1);
    expect(other.hex).toBe('#009aac');
  });

  it('refuses unreadable and translucent colors', () => {
    expect(refusal(formula, { color: 'teal' })).toContain('Enter a color');
    expect(refusal(formula, { color: '#ff000080' })).toContain('alpha');
    expect(refusal(formula, { color: 'rgba(1,2,3,0.5)' })).toContain('alpha');
    expect(refusal(formula, { color: 'rgb(300,0,0)' })).toContain('0 to 255');
  });
});
