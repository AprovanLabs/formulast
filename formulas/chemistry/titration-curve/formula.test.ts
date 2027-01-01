import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import { netCharge, solvePh } from './balance';
import formula from './formula';

const std = { concentration: 0.1, volume: 25, titrant: 0.1 };
const close = (a: number, b: number, tol = 1e-6) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('titration curve', () => {
  it('matches the closed form for a very dilute strong acid', () => {
    const c = 1e-6;
    const o = run(formula, { analyte: 'strongAcid', concentration: c, volume: 25, titrant: c });
    close(o.initialPh, -Math.log10((c + Math.sqrt(c * c + 4e-14)) / 2));
    close(o.equivalencePh, 7);
  });

  it('matches the closed form for a weak acid with ammonia', () => {
    const o = run(formula, { ...std, analyte: 'acetic', titrantPk: 4.75 });
    close(o.equivalencePh, 7.005, 1e-5);
  });

  it('round-trips a target pH', () => {
    const base = { ...std, analyte: 'phosphoric' };
    const v = run(formula, { ...base, target: 7.5 }).volumeForTarget;
    close(run(formula, { ...base, added: v }).phAtAdded, 7.5);
  });

  it('explains unreachable targets', () => {
    const low = run(formula, { ...std, analyte: 'acetic', target: 1 });
    expect(low.volumeForTarget).toBeNull();
    expect(low.targetNote).toContain('Already past');
    const high = run(formula, { ...std, analyte: 'acetic', target: 13.5 });
    expect(high.volumeForTarget).toBeNull();
    expect(high.targetNote).toContain('No amount');
  });

  it('suggests no indicator for a gradual jump', () => {
    const o = run(formula, { ...std, analyte: 'weakAcid', pk1: 11 });
    expect(o.indicator).toContain('None');
    expect(run(formula, { ...std, analyte: 'acetic' }).indicator).toContain('Phenolphthalein');
  });

  it('suggests an approximate indicator for the carbonate titration', () => {
    for (const concentration of [0.05, 0.1]) {
      const o = run(formula, { ...std, analyte: 'carbonate', concentration });
      expect(o.indicator).toMatch(/^(Methyl orange|Bromocresol green)/);
      expect(o.indicator).toContain('second equivalence');
      expect(o.indicator).toContain('approximate');
      // Reference jumps: 0.417 at the first equivalence, 0.876 and 0.974 at the second.
      close(o.points[2].jump, 0.417, 0.005);
      close(o.points[4].jump, concentration === 0.05 ? 0.876 : 0.974, 0.005);
      expect(o.points[2].indicator).toMatch(/^Cresol red.*approximate/);
      expect(o.points[4].indicator).toMatch(/^Methyl orange.*approximate/);
    }
  });

  it('grades indicators by the size of the jump', () => {
    const sharp = run(formula, { ...std, analyte: 'carbonate', concentration: 1, titrant: 1 });
    expect(sharp.indicator).toBe('Methyl orange (pH 3.1–4.4) for the second equivalence');
    expect(sharp.points[4].indicator).toBe('Methyl orange (pH 3.1–4.4)');
    const dilute = run(formula, {
      ...std,
      analyte: 'carbonate',
      concentration: 1e-4,
      titrant: 1e-4,
    });
    expect(dilute.indicator).toContain('None');
    // Constants 4 apart are the usual limit for separate endpoints.
    const tri = run(formula, {
      ...std,
      analyte: 'triproticAcid',
      pk1: 2.5,
      pk2: 6.5,
      pk3: 10.5,
      titrant: 0.2,
    });
    expect(tri.points[2].indicator).toContain('approximate');
    expect(tri.points[4].indicator).toContain('approximate');
    expect(tri.points[6].indicator).toBeNull();
  });

  it('handles equal constants and extremes', () => {
    run(formula, { ...std, analyte: 'triproticAcid', pk1: 5, pk2: 5, pk3: 5 });
    run(formula, {
      analyte: 'triproticAcid',
      pk1: -2,
      pk2: -2,
      pk3: 16,
      concentration: 5,
      volume: 1,
      titrant: 5,
      pkw: 16,
    });
    run(formula, {
      analyte: 'dibasicBase',
      pk1: 16,
      pk2: 16,
      concentration: 1e-8,
      volume: 1,
      titrant: 1e-8,
      pkw: 11,
    });
  });

  it('balances charge', () => {
    const mix = {
      kw: 1e-14,
      parts: [{ s: { ka: [1e-3, 1e-7, 1e-11], z0: 0, fixed: 1.3 }, c: 0.2 }],
    };
    expect(Math.abs(netCharge(mix, solvePh(mix, 0))[0])).toBeLessThan(1e-10);
  });

  it('refuses disordered constants and absurd ratios', () => {
    expect(refusal(formula, { ...std, analyte: 'dibasicBase', pk1: 6, pk2: 4 })).toContain('pKb2');
    expect(
      refusal(formula, { analyte: 'strongAcid', concentration: 5, volume: 1e4, titrant: 1e-8 }),
    ).toContain('closer');
  });
});
