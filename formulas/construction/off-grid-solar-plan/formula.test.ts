import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const ideal = {
  sun: 4,
  panelWatts: 250,
  losses: 0,
  heatLoss: 0,
  controllerEff: 100,
  roundTrip: 100,
  depth: 100,
  inverterEff: 100,
  idle: 0,
  margin: 0,
  days: 1,
  chemistry: 'lead',
  voltage: 'v12',
};
const dc = (watts: number, hours: number) => [{ name: 'A', watts, hours, supply: 'dc' }];

it('doesn’t add a unit when the need is exact', () => {
  const r = run(formula, { ...ideal, loads: dc(100, 20), unitAh: 2000 / 12 });
  expect(r.panels).toBe(2);
  expect(r.batteries).toBe(1);
  expect(r.autonomy).toBeCloseTo(1, 9);
});

it('balances energy at every stage of the flow', () => {
  const r = run(formula, formula.spec.examples[0].inputs as any);
  const into = (n: string) =>
    r.flow.filter((x: any) => x.to === n).reduce((t: number, x: any) => t + x.energy, 0);
  const out = (n: string) =>
    r.flow.filter((x: any) => x.from === n).reduce((t: number, x: any) => t + x.energy, 0);
  for (const n of ['Battery', 'Inverter', 'DC loads']) expect(out(n) / into(n)).toBeCloseTo(1, 9);
});

it('never sizes the inverter below the largest load', () => {
  const r = run(formula, {
    ...ideal,
    together: 20,
    loads: [
      { name: 'Kettle', watts: 1500, hours: 0.2 },
      { name: 'Lamp', watts: 10, hours: 5 },
    ],
  });
  expect(r.inverter).toBe(1500);
  expect(r.surge).toBe(1500);
});

it('picks a voltage automatically', () => {
  const v = (w: number) =>
    run(formula, { ...ideal, voltage: 'auto', loads: [{ name: 'A', watts: w, hours: 1 }] })
      .systemVolts;
  expect([v(500), v(2000), v(5000)]).toEqual([12, 24, 48]);
});

it('keeps clashing names apart and groups long lists', () => {
  const names = ['Battery', 'panels', '__proto__', '', 'Lamp', 'lamp'];
  const loads = Array.from({ length: 20 }, (_, k) => ({
    name: names[k] ?? `L${k}`,
    watts: 20,
    hours: 2,
    supply: k % 2 ? 'ac' : 'dc',
  }));
  const r = run(formula, { ...ideal, loads });
  const got = r.breakdown.map((b: any) => b.name.toLowerCase());
  expect(new Set(got).size).toBe(20);
  expect(got).not.toContain('battery');
  expect(r.flow.some((x: any) => x.to === 'Other loads')).toBe(true);
});

it('refuses impossible input', () => {
  expect(refusal(formula, { ...ideal, loads: dc(100, 0) })).toContain('at least one load');
  expect(
    refusal(formula, { ...ideal, loads: [{ name: 'Pump', watts: 500, hours: 1, surge: 200 }] }),
  ).toContain('Starting watts');
  expect(refusal(formula, { ...ideal, loads: dc(10, 1), unitVolts: 5 })).toContain('divides 12');
});
