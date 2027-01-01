import { check, defineFormula, f, solve } from 'formulast';
import { hms, KG_PER_LB, KM_PER_MI, per, systemField } from '../_shared/fitness';

const G = 9.8067;
const MAX_V = 50;

export default defineFormula({
  title: 'Cycling power',
  summary:
    'Estimates the power needed to ride at a given speed, or the speed a given power produces.',
  about:
    'A rider at steady speed works against gravity, rolling resistance, and air drag, and loses a little more in the drivetrain. Drag grows with the square of airspeed, so it dominates on the flat, while weight dominates on steep climbs. The defaults suit a road rider on the hoods at sea level. The model assumes a constant speed and a wind blowing straight along the road. On a descent where gravity alone is enough, pedaling power is zero and the surplus is shown as braking.',
  tags: [
    'cycling power',
    'bike power calculator',
    'watts to speed',
    'cycling watts',
    'how many watts to ride',
    'climbing speed',
    'cda',
    'bike speed',
    'cycling',
    'watts per kg',
  ],
  equation:
    'P = [g·m·(sin θ + Crr·cos θ) + ½·CdA·ρ·(v + w)·|v + w|] · v ÷ (1 − loss)\nθ = arctan(grade), v = ground speed, w = headwind',
  sources: [
    {
      title: 'S. Gribble, An interactive model-based calculator of cycling power vs. speed',
      url: 'https://www.gribble.org/cycling/power_v_speed.html',
    },
    {
      title: 'Martin et al. (1998), Validation of a mathematical model for road cycling power',
      url: 'https://doi.org/10.1123/jab.14.3.276',
    },
  ],
  headline: { mode: { power: 'speedOut' } },
  chart: { type: 'line', table: 'curve', x: 'v', y: ['p'], title: 'Power needed at each speed' },
  inputs: {
    mode: f.choice({
      label: 'Work out',
      default: 'speed',
      options: { speed: 'Power for a speed', power: 'Speed for a power' },
    }),
    units: systemField(),
    speed: f.number({
      label: 'Speed',
      unit: 'km/h',
      min: 1,
      max: 100,
      default: 32,
      when: { mode: 'speed' },
      follows: { units: { imperial: { unit: 'mph', max: 60, default: 20 } } },
    }),
    power: f.number({
      label: 'Power',
      unit: 'W',
      min: 0,
      max: 2000,
      default: 200,
      when: { mode: 'power' },
    }),
    grade: f.percent({
      label: 'Grade',
      min: -25,
      max: 30,
      step: 0.5,
      default: 0,
      help: 'Negative for downhill.',
    }),
    rider: f.number({
      label: 'Rider weight',
      unit: 'kg',
      min: 30,
      max: 200,
      default: 75,
      follows: { units: { imperial: { unit: 'lb', min: 66, max: 440, default: 165 } } },
    }),
    bike: f.number({
      label: 'Bike and gear weight',
      unit: 'kg',
      min: 3,
      max: 80,
      default: 8,
      follows: { units: { imperial: { unit: 'lb', min: 7, max: 175, default: 18 } } },
    }),
    wind: f.number({
      label: 'Headwind',
      ...per('km/h', 'mph'),
      min: -60,
      max: 60,
      default: 0,
      help: 'Negative for a tailwind.',
    }),
    cda: f.number({
      label: 'Drag area (CdA)',
      unit: 'm²',
      min: 0.15,
      max: 1,
      step: 0.01,
      default: 0.32,
      advanced: true,
      help: 'Roughly 0.25 in a time-trial tuck, 0.32 on the hoods, 0.4 to 0.5 upright.',
    }),
    crr: f.number({
      label: 'Rolling resistance (Crr)',
      min: 0.001,
      max: 0.05,
      step: 0.001,
      default: 0.005,
      advanced: true,
      help: 'About 0.004 to 0.005 for road tires on asphalt, 0.01 or more off road.',
    }),
    rho: f.number({
      label: 'Air density',
      unit: 'kg/m³',
      min: 0.7,
      max: 1.5,
      step: 0.01,
      default: 1.226,
      advanced: true,
      help: '1.226 at sea level, about 1.06 at 1,500 m.',
    }),
    loss: f.percent({ label: 'Drivetrain loss', min: 0, max: 20, default: 2, advanced: true }),
    distance: f.optional(
      f.number({
        label: 'Distance to time',
        ...per('km', 'mi'),
        min: 0.1,
        max: 1000,
        advanced: true,
      }),
    ),
  },
  outputs: {
    powerOut: f.number({ label: 'Power', unit: 'W', decimals: 0 }),
    speedOut: f.number({ label: 'Speed', ...per('km/h', 'mph'), decimals: 1 }),
    perKg: f.number({ label: 'Power to weight', unit: 'W/kg', decimals: 2 }),
    gravity: f.number({ label: 'Against gravity', unit: 'W', decimals: 0 }),
    rolling: f.number({ label: 'Against rolling resistance', unit: 'W', decimals: 0 }),
    drag: f.number({ label: 'Against air drag', unit: 'W', decimals: 0 }),
    drivetrain: f.number({ label: 'Lost in the drivetrain', unit: 'W', decimals: 0 }),
    braking: f.optional(
      f.number({ label: 'Braking needed to hold this speed', unit: 'W', decimals: 0 }),
    ),
    climb: f.optional(f.number({ label: 'Climbing rate', ...per('m/h', 'ft/h'), decimals: 0 })),
    time: f.optional(f.text({ label: 'Time for the distance' })),
    curve: f.table({
      label: 'Power curve',
      columns: {
        v: f.number({ label: 'Speed', ...per('km/h', 'mph'), decimals: 0 }),
        p: f.number({ label: 'Power', unit: 'W', decimals: 0 }),
      },
    }),
  },
  compute: (i) => {
    const metric = i.units === 'metric';
    const kgU = metric ? 1 : KG_PER_LB;
    const mU = metric ? 1000 : KM_PER_MI * 1000;
    const rider = i.rider * kgU;
    const weight = G * (rider + i.bike * kgU);
    const th = Math.atan(i.grade / 100);
    const fg = weight * Math.sin(th);
    const fr = weight * i.crr * Math.cos(th);
    const w = (i.wind * mU) / 3600;
    const eff = 1 - i.loss / 100;
    const fd = (v: number) => 0.5 * i.cda * i.rho * (v + w) * Math.abs(v + w);
    const wheel = (v: number) => (fg + fr + fd(v)) * v;
    const legs = (v: number) => Math.max(0, wheel(v)) / eff;

    let v: number;
    if (i.mode === 'speed') v = (i.speed * mU) / 3600;
    else {
      const target = i.power * eff;
      check(wheel(MAX_V) > target, 'That speed is beyond the range of this model.', 'power');
      // Search down from the top for the fastest steady speed.
      let hi = MAX_V;
      let lo = hi - 0.25;
      while (lo > 0 && wheel(lo) > target) {
        hi = lo;
        lo -= 0.25;
      }
      lo = Math.max(lo, 0);
      const found = wheel(lo) > target ? null : solve((x) => wheel(x) - target, lo, hi);
      check(found !== null && found > 0.05, 'More power is needed to move forward here.', 'power');
      v = found;
    }
    const pw = wheel(v);
    const p = i.mode === 'power' ? i.power : legs(v);
    const speed = (v * 3600) / mU;
    const top = Math.max(metric ? 50 : 30, Math.ceil((speed * 1.3) / 10) * 10);
    const curve = [];
    for (let n = 1; n <= 20; n++) {
      const s = (top * n) / 20;
      curve.push({ v: s, p: legs((s * mU) / 3600) });
    }
    return {
      powerOut: p,
      speedOut: speed,
      perKg: p / rider,
      gravity: fg * v,
      rolling: fr * v,
      drag: fd(v) * v,
      drivetrain: p - Math.max(0, pw),
      braking: pw < -0.5 ? -pw : null,
      climb: i.grade > 0 ? (v * Math.sin(th) * 3600) / (metric ? 1 : 0.3048) : null,
      time: i.distance === null ? null : hms((i.distance / speed) * 3600),
      curve,
    };
  },
  examples: [
    {
      title: '32 km/h on the flat',
      inputs: { speed: 32 },
      outputs: { powerOut: 177.4951676, perKg: 2.366602235 },
    },
    {
      title: 'Speed up a 6% climb at 250 W',
      inputs: { mode: 'power', power: 250, grade: 6, distance: 10 },
      outputs: { speedOut: 15.61046416, climb: 934.9464581 },
      tolerance: 0.001,
    },
    {
      title: '20 mph into a headwind',
      inputs: { units: 'imperial', speed: 20, wind: 10 },
      outputs: { powerOut: 359.0145134 },
    },
    {
      title: 'Tailwind on a gentle rise',
      inputs: { mode: 'power', power: 100, grade: 2, wind: -30 },
      outputs: { speedOut: 19.04208046 },
      tolerance: 0.001,
    },
    {
      title: 'Coasting downhill',
      inputs: { mode: 'power', power: 0, grade: -5 },
      outputs: { speedOut: 49.16238313 },
      tolerance: 0.001,
    },
    {
      title: 'Braking on a descent',
      inputs: { speed: 30, grade: -8 },
      outputs: { powerOut: 0, braking: 393.5839043 },
    },
  ],
  refusals: [{ inputs: { mode: 'power', power: 0, grade: 5 }, message: 'More power' }],
});
