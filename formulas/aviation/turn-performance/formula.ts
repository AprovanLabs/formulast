import { check, defineFormula, degrees, f, radians } from 'formulast';
import { FOOT, FORMULARY, G, KNOT, NM_FT, need, PHAK } from '../_shared/flight';

export default defineFormula({
  title: 'Turn performance',
  summary:
    'Gives the rate, radius, and load factor of a level turn, or the bank angle for a chosen rate.',
  about:
    'In a coordinated level turn, airspeed and bank angle alone fix how quickly the heading changes and how wide the circle is. A standard-rate turn is 3° per second, a full circle in two minutes. Load factor is the multiple of normal weight the wings carry. The model ignores wind and assumes the aircraft holds altitude.',
  tags: [
    'rate of turn',
    'turn radius',
    'bank angle',
    'load factor',
    'standard rate turn',
    'g force',
    'how steep to bank',
  ],
  equation: 'rate = g × tan(bank) ÷ v\nradius = v² ÷ (g × tan(bank))\nload factor = 1 ÷ cos(bank)',
  sources: [FORMULARY, PHAK],
  caution:
    'Stay within your aircraft’s load limit and maneuvering speed. Stall speed rises in a steep turn, so keep a safe margin above it.',
  inputs: {
    airspeed: f.number({ label: 'True airspeed', unit: 'kt', min: 10, max: 1500 }),
    by: f.choice({
      label: 'Given',
      default: 'bank',
      options: { bank: 'Bank angle', rate: 'Rate of turn' },
    }),
    bank: f.optional(
      f.number({ label: 'Bank angle', unit: '°', min: 1, max: 85, when: { by: 'bank' } }),
    ),
    rate: f.number({
      label: 'Rate of turn',
      unit: '°/s',
      min: 0.1,
      max: 60,
      default: 3,
      when: { by: 'rate' },
      help: 'Standard rate is 3° per second.',
    }),
    change: f.number({
      label: 'Heading change',
      unit: '°',
      min: 1,
      max: 360,
      default: 360,
      advanced: true,
    }),
  },
  outputs: {
    turnRate: f.number({ label: 'Rate of turn', unit: '°/s', decimals: 2 }),
    bankAngle: f.number({ label: 'Bank angle', unit: '°', decimals: 1 }),
    radius: f.number({ label: 'Turn radius', unit: 'ft', decimals: 0 }),
    radiusNm: f.number({ label: 'Turn radius in nautical miles', unit: 'nmi', decimals: 2 }),
    loadFactor: f.number({ label: 'Load factor', unit: 'g', decimals: 2 }),
    time: f.number({ label: 'Time for the heading change', unit: 's', decimals: 0 }),
    standardBank: f.number({ label: 'Bank for a standard-rate turn', unit: '°', decimals: 1 }),
  },
  headline: { by: { rate: 'bankAngle' } },
  compute: (i) => {
    const v = i.airspeed * KNOT;
    const b =
      i.by === 'bank'
        ? radians(need(i.bank, 'bank', 'the bank angle'))
        : Math.atan((v * radians(i.rate)) / G);
    check(b <= radians(85) + 1e-9, 'That turn needs more than 85° of bank.', 'rate');
    const w = degrees((G * Math.tan(b)) / v);
    const radius = (v * v) / (G * Math.tan(b)) / FOOT;
    return {
      turnRate: w,
      bankAngle: degrees(b),
      radius,
      radiusNm: radius / NM_FT,
      loadFactor: 1 / Math.cos(b),
      time: i.change / w,
      standardBank: degrees(Math.atan((v * radians(3)) / G)),
    };
  },
  examples: [
    {
      title: 'Trainer in a 30° bank',
      inputs: { airspeed: 110, bank: 30, change: 180 },
      outputs: {
        turnRate: 5.732598344,
        radius: 1855.612642,
        loadFactor: 1.1547005,
        time: 31.39937411,
      },
    },
    {
      title: 'Steep turn at 100 kt',
      inputs: { airspeed: 100, bank: 45 },
      outputs: { radius: 885.4036845, loadFactor: Math.SQRT2, turnRate: 10.92206675 },
    },
    {
      title: 'Standard-rate turn at 100 kt',
      inputs: { airspeed: 100, by: 'rate' },
      outputs: { bankAngle: 15.4, time: 120 },
      tolerance: 0.1,
    },
    {
      title: '60° bank doubles the load',
      inputs: { airspeed: 250, bank: 60 },
      outputs: { loadFactor: 2, radius: 3194.925347 },
    },
  ],
  refusals: [{ inputs: { airspeed: 600, by: 'rate', rate: 30 }, message: '85°' }],
});
