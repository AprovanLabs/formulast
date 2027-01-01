import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import { pws, ratioFromWet } from './air';
import formula from './formula';

const near = (a: number | null | undefined, b: number, tol = 1e-4) =>
  expect(Math.abs((a ?? Number.NaN) - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));
const one = { mode: 'single' as const };

it('matches ASHRAE table values of saturation pressure', () => {
  // ASHRAE Fundamentals ch. 1, table 3, in kPa.
  near(pws(-20) / 1000, 0.10326, 5e-4);
  near(pws(0) / 1000, 0.6112, 5e-4);
  near(pws(20) / 1000, 2.3392, 5e-4);
  near(pws(40) / 1000, 7.3849, 5e-4);
});

it('gives the same state from every way of stating humidity', () => {
  for (const units of ['metric', 'us'] as const)
    for (const c of [-30, -8, 0, 4, 12, 25, 45])
      for (const rh of [5, 35, 70, 99]) {
        const dryBulb = units === 'us' ? c * 1.8 + 32 : c;
        const base = { ...one, units, dryBulb };
        const a = run(formula, { ...base, humidity: rh });
        const again = [
          run(formula, { ...base, known: 'wet', wetBulb: a.wetBulbTemp! }),
          run(formula, { ...base, known: 'dew', dewPoint: a.dewPointTemp! }),
          run(formula, { ...base, known: 'ratio', ratio: a.humidityRatio! }),
        ];
        for (const b of again) {
          near(b.enthalpy, a.enthalpy, 1e-5);
          expect(Math.abs(b.relHumidity! - rh)).toBeLessThan(1e-3);
        }
      }
});

it('agrees with an independent calculation in US units', () => {
  const o = run(formula, { ...one, units: 'us', dryBulb: 75, humidity: 50 });
  near(o.enthalpy, 28.1066, 2e-4);
  near(o.wetBulbTemp, 62.553, 2e-4);
  near(o.dewPointTemp, 55.12, 2e-4);
  near(o.specificVolume, 13.679, 2e-4);
});

it('takes the colder root where the ice and water equations overlap', () => {
  const p = 101325;
  const lo = ratioFromWet(8, 0, p, false);
  const hi = ratioFromWet(8, -1e-9, p, false);
  expect(hi).toBeGreaterThan(lo);
  const o = run(formula, { ...one, known: 'ratio', dryBulb: 8, ratio: ((lo + hi) / 2) * 1000 });
  expect(o.wetBulbTemp).toBeLessThan(0);
  expect(o.wetBulbTemp).toBeGreaterThan(-1);
});

it('handles a process that goes nowhere', () => {
  const o = run(formula, {
    dryBulb: 20,
    humidity: 50,
    endDryBulb: 20,
    endHumidity: 50,
    airflow: 100,
  });
  expect(o.process).toBe('No change');
  expect(o.heatChange).toBe(0);
  expect(o.totalLoad).toBe(0);
  expect(o.sensibleRatio).toBeNull();
});

it('keeps the path under saturation', () => {
  const o = run(formula, { dryBulb: -20, humidity: 100, endDryBulb: 30, endHumidity: 100 });
  expect(o.process).toContain('through saturation');
  expect(o.totalLoad).toBeNull();
  for (const r of o.path) expect(r.humidityRatio).toBeLessThanOrEqual(r.saturation);
});

it('lets a measured pressure override altitude', () => {
  const a = run(formula, { ...one, dryBulb: 20, humidity: 50, pressure: 90 });
  const b = run(formula, { ...one, dryBulb: 20, humidity: 50, pressure: 90, altitude: 3000 });
  expect(b.enthalpy).toBe(a.enthalpy);
});

it('refuses impossible states', () => {
  expect(refusal(formula, { ...one, known: 'wet', dryBulb: 20, wetBulb: 21 })).toContain('above');
  expect(refusal(formula, { ...one, known: 'dew', dryBulb: 20, dewPoint: 25 })).toContain('above');
  expect(refusal(formula, { ...one, known: 'wet', dryBulb: 40, wetBulb: 5 })).toContain(
    'too large',
  );
  expect(refusal(formula, { ...one, known: 'ratio', dryBulb: 20, ratio: 30 })).toContain(
    'more moisture',
  );
  expect(refusal(formula, { dryBulb: 20, humidity: 50 })).toBeTruthy();
});
