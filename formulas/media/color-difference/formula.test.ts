import { run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { deltaE2000, labToRgb, rgbToLab } from './lab';

// Sharma, Wu, and Dalal (2005) supplementary test data: L1 a1 b1 L2 a2 b2 ΔE00.
// https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/dataNprograms/ciede2000testdata.txt
const SHARMA = [
  [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
  [50, 3.1571, -77.2803, 50, 0, -82.7485, 2.8615],
  [50, 2.8361, -74.02, 50, 0, -82.7485, 3.4412],
  [50, -1.3802, -84.2814, 50, 0, -82.7485, 1],
  [50, -1.1848, -84.8006, 50, 0, -82.7485, 1],
  [50, -0.9009, -85.5211, 50, 0, -82.7485, 1],
  [50, 0, 0, 50, -1, 2, 2.3669],
  [50, -1, 2, 50, 0, 0, 2.3669],
  [50, 2.49, -0.001, 50, -2.49, 0.0009, 7.1792],
  [50, 2.49, -0.001, 50, -2.49, 0.001, 7.1792],
  [50, 2.49, -0.001, 50, -2.49, 0.0011, 7.2195],
  [50, 2.49, -0.001, 50, -2.49, 0.0012, 7.2195],
  [50, -0.001, 2.49, 50, 0.0009, -2.49, 4.8045],
  [50, -0.001, 2.49, 50, 0.001, -2.49, 4.8045],
  [50, -0.001, 2.49, 50, 0.0011, -2.49, 4.7461],
  [50, 2.5, 0, 50, 0, -2.5, 4.3065],
  [50, 2.5, 0, 73, 25, -18, 27.1492],
  [50, 2.5, 0, 61, -5, 29, 22.8977],
  [50, 2.5, 0, 56, -27, -3, 31.903],
  [50, 2.5, 0, 58, 24, 15, 19.4535],
  [50, 2.5, 0, 50, 3.1736, 0.5854, 1],
  [50, 2.5, 0, 50, 3.2972, 0, 1],
  [50, 2.5, 0, 50, 1.8634, 0.5757, 1],
  [50, 2.5, 0, 50, 3.2592, 0.335, 1],
  [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
  [63.0109, -31.0961, -5.8663, 62.8187, -29.7946, -4.0864, 1.263],
  [61.2901, 3.7196, -5.3901, 61.4292, 2.248, -4.962, 1.8731],
  [35.0831, -44.1164, 3.7933, 35.0232, -40.0716, 1.5901, 1.8645],
  [22.7233, 20.0904, -46.694, 23.0331, 14.973, -42.5619, 2.0373],
  [36.4612, 47.858, 18.3852, 36.2715, 50.5065, 21.2231, 1.4146],
  [90.8027, -2.0831, 1.441, 91.1528, -1.6435, 0.0447, 1.4441],
  [90.9257, -0.5406, -0.9208, 88.6381, -0.8985, -0.7239, 1.5381],
  [6.7747, -0.2908, -2.4247, 5.8714, -0.0985, -2.2286, 0.6377],
  [2.0776, 0.0795, -1.135, 0.9033, -0.0636, -0.5514, 0.9082],
];

describe('CIEDE2000', () => {
  it('matches all 34 Sharma test pairs in both directions', () => {
    expect(SHARMA).toHaveLength(34);
    for (const [l1, a1, b1, l2, a2, b2, want] of SHARMA) {
      expect(Math.abs(deltaE2000([l1, a1, b1], [l2, a2, b2]) - want)).toBeLessThan(0.00005);
      expect(Math.abs(deltaE2000([l2, a2, b2], [l1, a1, b1]) - want)).toBeLessThan(0.00005);
    }
  });

  it('is zero for identical colors', () => {
    const r = run(formula, { reference: '#777777', sample: 'rgb(119 119 119)' });
    expect(r.de2000).toBe(0);
    expect(r.de76).toBe(0);
    expect(r.deltaH).toBe(0);
  });
});

describe('CIELAB conversion', () => {
  it('puts white at L* 100 with no chroma', () => {
    for (const w of ['d65', 'd50'] as const) {
      const [L, a, b] = rgbToLab([1, 1, 1], w);
      expect(L).toBeCloseTo(100, 6);
      expect(Math.hypot(a, b)).toBeLessThan(1e-6);
    }
  });

  it('round-trips sRGB colors', () => {
    for (const w of ['d65', 'd50'] as const)
      for (const c of [
        [1, 0, 0],
        [0.2, 0.5, 0.8],
        [0.01, 0.02, 0.03],
      ] as [number, number, number][]) {
        const back = labToRgb(rgbToLab(c, w), w);
        expect(back.clipped).toBe(false);
        for (let i = 0; i < 3; i++) expect(back.rgb[i]).toBeCloseTo(c[i], 5);
      }
  });

  it('flags colors outside sRGB', () => {
    expect(labToRgb([50, 0, -150], 'd65').clipped).toBe(true);
  });
});
