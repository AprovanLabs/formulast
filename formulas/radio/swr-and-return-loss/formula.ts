import { check, defineFormula, f } from 'formulast';

const opt = (label: string, unit: string | undefined, min: number, max: number, help?: string) =>
  f.optional(f.number({ label, unit, min, max, help }));

export default defineFormula({
  title: 'SWR and return loss',
  summary:
    'Converts any one measure of impedance mismatch into SWR, return loss, reflected power, and mismatch loss.',
  about:
    'All of these describe the same thing: how much of a wave a mismatched load sends back. Fill in whichever one you have. Return loss is entered as a positive number, so an S11 of −14 dB is a return loss of 14 dB. Mismatch loss counts only the power reflected at the load. A lossy feedline adds more and makes the SWR read at the transmitter look better than it is at the antenna.',
  tags: [
    'vswr',
    'standing wave ratio',
    'return loss',
    'reflection coefficient',
    'mismatch loss',
    's11',
    'reflected power',
    'swr to return loss',
  ],
  equation:
    'Γ = (SWR − 1) ÷ (SWR + 1)\nreturn loss = −20 log₁₀ Γ\nreflected power = Γ²\nmismatch loss = −10 log₁₀(1 − Γ²)\nSWR = R ÷ Z₀ or Z₀ ÷ R for a resistive load',
  solve: { inputs: ['swr', 'returnLoss', 'reflected', 'gamma', 'mismatch', 'load'], count: 1 },
  headline: 'lead',
  inputs: {
    swr: opt('SWR', ':1', 1.001, 1000),
    returnLoss: opt('Return loss', 'dB', 0.01, 80),
    reflected: f.optional(f.percent({ label: 'Reflected power', min: 0.000001, max: 99.9 })),
    gamma: opt('Reflection coefficient |Γ|', undefined, 0.0001, 0.999),
    mismatch: opt('Mismatch loss', 'dB', 0.000001, 30),
    load: opt('Resistive load', 'Ω', 0.1, 100000),
    z0: f.number({
      label: 'System impedance',
      unit: 'Ω',
      min: 1,
      max: 1000,
      default: 50,
      advanced: true,
    }),
    forward: opt('Forward power', 'W', 0.000001, 1e7),
  },
  outputs: {
    lead: f.text({ label: 'Leading result' }),
    vswr: f.number({ label: 'SWR', unit: ':1', decimals: 2 }),
    rl: f.number({ label: 'Return loss', unit: 'dB', decimals: 2 }),
    refl: f.percent({ label: 'Reflected power', decimals: 2 }),
    ml: f.number({ label: 'Mismatch loss', unit: 'dB', decimals: 3 }),
    rho: f.number({ label: 'Reflection coefficient |Γ|', decimals: 4 }),
    delivered: f.percent({ label: 'Delivered power', decimals: 2 }),
    reflW: f.optional(f.number({ label: 'Reflected watts', unit: 'W', decimals: 2 })),
    high: f.number({ label: 'Equivalent resistance above Z₀', unit: 'Ω', decimals: 1 }),
    low: f.number({ label: 'Equivalent resistance below Z₀', unit: 'Ω', decimals: 1 }),
  },
  compute: (i) => {
    const given = [i.swr, i.returnLoss, i.reflected, i.gamma, i.mismatch, i.load].filter(
      (v) => v !== null,
    );
    check(given.length === 1, 'Enter exactly one measure of the mismatch.');
    let g: number;
    if (i.swr !== null) g = (i.swr - 1) / (i.swr + 1);
    else if (i.returnLoss !== null) g = 10 ** (-i.returnLoss / 20);
    else if (i.reflected !== null) g = Math.sqrt(i.reflected / 100);
    else if (i.gamma !== null) g = i.gamma;
    else if (i.mismatch !== null) g = Math.sqrt(-Math.expm1((-i.mismatch * Math.LN10) / 10));
    else {
      g = Math.abs(i.load! - i.z0) / (i.load! + i.z0);
      check(g > 1e-6, 'That load matches the system impedance, so nothing is reflected.', 'load');
    }
    const vswr = (1 + g) / (1 - g);
    return {
      lead: i.swr !== null ? 'rl' : 'vswr',
      vswr,
      rl: -20 * Math.log10(g),
      refl: g * g * 100,
      ml: (-10 * Math.log1p(-g * g)) / Math.LN10,
      rho: g,
      delivered: (1 - g * g) * 100,
      reflW: i.forward === null ? null : i.forward * g * g,
      high: i.z0 * vswr,
      low: i.z0 / vswr,
    };
  },
  examples: [
    {
      title: 'SWR of 1.5',
      inputs: { swr: 1.5, forward: 100 },
      outputs: {
        lead: 'rl',
        rho: 0.2,
        refl: 4,
        rl: 13.97940009,
        ml: 0.17728767,
        reflW: 4,
        high: 75,
      },
    },
    {
      title: '10 dB return loss',
      inputs: { returnLoss: 10 },
      outputs: { lead: 'vswr', vswr: 1.924950591, refl: 10, ml: 0.4575749056 },
    },
    {
      title: 'A quarter of the power reflected',
      inputs: { reflected: 25 },
      outputs: { vswr: 3, rl: 6.020599913 },
    },
    {
      title: 'Reflection coefficient',
      inputs: { gamma: 0.1 },
      outputs: { vswr: 1.222222222, rl: 20 },
    },
    {
      title: '3 dB mismatch loss',
      inputs: { mismatch: 3 },
      outputs: { refl: 49.88127664, vswr: 5.808899616 },
    },
    { title: '75 Ω load on 50 Ω line', inputs: { load: 75 }, outputs: { vswr: 1.5, high: 75 } },
  ],
  refusals: [{ inputs: { swr: 2, returnLoss: 10 }, message: 'exactly one' }],
});
