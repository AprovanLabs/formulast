import { check, defineFormula, f, radians } from 'formulast';
import { PHAK } from '../_shared/flight';

export default defineFormula({
  title: 'Stall speed',
  summary:
    'Adjusts a published stall speed for a different weight and for bank angle or load factor.',
  about:
    'Handbooks usually quote stall speed at maximum weight in level flight. A lighter aircraft stalls slower, and banking or pulling up raises the speed, both with the square root of the load on the wing. The same scaling moves maneuvering speed down as weight falls. It assumes the same flap setting and a level, coordinated turn, and ignores shifts in the center of gravity.',
  tags: [
    'accelerated stall',
    'vs',
    'maneuvering speed',
    'va',
    'load factor',
    'bank angle',
    'stall speed in a turn',
  ],
  equation: 'n = 1 ÷ cos(bank)\nVs₂ = Vs₁ × √(W₂ ÷ W₁) × √n',
  sources: [PHAK],
  caution: 'An estimate. Use the stall and maneuvering speeds in your aircraft’s flight manual.',
  chart: {
    type: 'line',
    table: 'byBank',
    x: 'bankAngle',
    y: ['speed'],
    title: 'Stall speed by bank angle',
  },
  inputs: {
    speed: f.number({ label: 'Published stall speed', unit: 'kt', min: 5, max: 500 }),
    refWeight: f.number({
      label: 'Weight for that speed',
      min: 1,
      max: 2e6,
      help: 'Any unit, the same for both weights.',
    }),
    weight: f.number({ label: 'Actual weight', min: 1, max: 2e6 }),
    by: f.choice({
      label: 'Maneuver given as',
      default: 'bank',
      options: { bank: 'Bank angle', load: 'Load factor' },
    }),
    bank: f.number({
      label: 'Bank angle',
      unit: '°',
      min: 0,
      max: 85,
      default: 0,
      when: { by: 'bank' },
    }),
    load: f.number({
      label: 'Load factor',
      unit: 'g',
      min: 0.1,
      max: 15,
      default: 2,
      when: { by: 'load' },
    }),
    va: f.optional(
      f.number({
        label: 'Published maneuvering speed',
        unit: 'kt',
        min: 5,
        max: 800,
        advanced: true,
      }),
    ),
  },
  outputs: {
    stall: f.number({ label: 'Stall speed', unit: 'kt', decimals: 1 }),
    level: f.number({ label: 'Level stall speed at this weight', unit: 'kt', decimals: 1 }),
    loadFactor: f.number({ label: 'Load factor', unit: 'g', decimals: 2 }),
    change: f.percent({ label: 'Change from published', decimals: 1 }),
    maneuvering: f.optional(
      f.number({ label: 'Maneuvering speed at this weight', unit: 'kt', decimals: 1 }),
    ),
    byBank: f.table({
      label: 'Stall speed by bank',
      columns: {
        bankAngle: f.number({ label: 'Bank', unit: '°' }),
        speed: f.number({ label: 'Stall speed', unit: 'kt', decimals: 1 }),
      },
    }),
  },
  compute: (i) => {
    check(
      i.weight <= i.refWeight * 10 && i.weight >= i.refWeight / 10,
      'The two weights are too far apart. Use the same unit for both.',
      'weight',
    );
    const k = Math.sqrt(i.weight / i.refWeight);
    const level = i.speed * k;
    const n = (b: number) => 1 / Math.cos(radians(b));
    const loadFactor = i.by === 'bank' ? n(i.bank) : i.load;
    const stall = level * Math.sqrt(loadFactor);
    return {
      stall,
      level,
      loadFactor,
      change: (stall / i.speed - 1) * 100,
      maneuvering: i.va === null ? null : i.va * k,
      byBank: [0, 10, 20, 30, 40, 45, 50, 60, 70, 75].map((b) => ({
        bankAngle: b,
        speed: level * Math.sqrt(n(b)),
      })),
    };
  },
  examples: [
    {
      title: 'Lightly loaded in a 45° bank',
      inputs: { speed: 50, refWeight: 2550, weight: 2200, bank: 45, va: 105 },
      outputs: { level: 46.4420364, stall: 55.22920012, maneuvering: 97.52827644 },
    },
    {
      title: '60° bank raises stall speed 41%',
      inputs: { speed: 50, refWeight: 2000, weight: 2000, bank: 60 },
      outputs: { stall: 70.710678, loadFactor: 2, change: 41.421356 },
    },
    {
      title: '4 g pull-up',
      inputs: { speed: 60, refWeight: 1000, weight: 1000, by: 'load', load: 4 },
      outputs: { stall: 120, change: 100 },
    },
  ],
});
