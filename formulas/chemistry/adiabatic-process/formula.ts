import { check, defineFormula, f } from 'formulast';
import { asked, kelvin, need, R } from '../_shared/reactions';

const GAMMA = { mono: 5 / 3, di: 1.4 };

export default defineFormula({
  title: 'Adiabatic process',
  summary:
    'Finds the final pressure, volume, temperature, and work when a gas is compressed or expanded without heat exchange.',
  about:
    'In an adiabatic process no heat enters or leaves, so compressing a gas warms it and expanding it cools it. Give the starting state and one final value. The change is assumed slow and reversible, and the gas ideal with a constant heat capacity ratio. Fast compression in an engine comes close to this. Work is reported as done by the gas, so compression gives a negative value.',
  tags: [
    'adiabatic',
    'isentropic',
    'adiabatic expansion',
    'adiabatic compression',
    'heat capacity ratio',
    'gamma',
    'thermodynamics',
    'adiabatic process',
  ],
  equation:
    'P₁·V₁^γ = P₂·V₂^γ\nT₁·V₁^(γ−1) = T₂·V₂^(γ−1)\nT₂ ÷ T₁ = (P₂ ÷ P₁)^((γ−1)/γ)\nW by gas = (P₁·V₁ − P₂·V₂) ÷ (γ − 1)',
  sources: [
    {
      title: 'OpenStax University Physics Volume 2, 3.6 Adiabatic Processes for an Ideal Gas',
      url: 'https://openstax.org/books/university-physics-volume-2/pages/3-6-adiabatic-processes-for-an-ideal-gas',
    },
  ],
  headline: { given: { temp: 'p2' } },
  inputs: {
    gas: f.choice({
      label: 'Gas',
      default: 'di',
      options: {
        di: 'Diatomic, such as air (γ = 1.4)',
        mono: 'Monatomic, such as helium (γ = 1.667)',
        custom: 'Custom γ',
      },
    }),
    gamma: asked('Heat capacity ratio γ', undefined, 1.01, 2, { gas: 'custom' }),
    pressure1: f.number({
      label: 'Starting pressure (absolute)',
      unit: 'kPa',
      min: 1e-6,
      max: 1e9,
    }),
    volume1: f.number({ label: 'Starting volume', unit: 'L', min: 1e-6, max: 1e12 }),
    temp1: f.number({
      label: 'Starting temperature',
      unit: '°C',
      min: -250,
      max: 5000,
      default: 25,
    }),
    given: f.choice({
      label: 'Known final value',
      default: 'volume',
      options: { volume: 'Volume', pressure: 'Pressure', temp: 'Temperature' },
    }),
    volume2: asked('Final volume', 'L', 1e-6, 1e12, { given: 'volume' }),
    pressure2: asked('Final pressure (absolute)', 'kPa', 1e-6, 1e9, { given: 'pressure' }),
    temp2: asked('Final temperature', '°C', -270, 20000, { given: 'temp' }),
  },
  outputs: {
    t2: f.number({ label: 'Final temperature', unit: '°C', decimals: 1 }),
    p2: f.number({ label: 'Final pressure', unit: 'kPa' }),
    v2: f.number({ label: 'Final volume', unit: 'L' }),
    work: f.number({
      label: 'Work done by the gas',
      unit: 'J',
      help: 'Negative when work is done on the gas.',
    }),
    internal: f.number({ label: 'Change in internal energy', unit: 'J' }),
    ratio: f.number({ label: 'Compression ratio V₁ ÷ V₂' }),
    moles: f.number({ label: 'Amount of gas', unit: 'mol' }),
    change: f.text({ label: 'Process' }),
  },
  compute: (i) => {
    const g = i.gas === 'custom' ? need(i.gamma, 'gamma', 'γ') : GAMMA[i.gas];
    const T1 = kelvin(i.temp1);
    let r: number; // V1/V2
    if (i.given === 'volume') r = i.volume1 / need(i.volume2, 'volume2', 'the final volume');
    else if (i.given === 'pressure')
      r = (need(i.pressure2, 'pressure2', 'the final pressure') / i.pressure1) ** (1 / g);
    else r = (kelvin(need(i.temp2, 'temp2', 'the final temperature')) / T1) ** (1 / (g - 1));
    check(r > 1e-6 && r < 1e6, 'That change in volume is too extreme for this model.');
    const v2 = i.volume1 / r;
    const p2 = i.pressure1 * r ** g;
    const T2 = T1 * r ** (g - 1);
    const w = (i.pressure1 * i.volume1 - p2 * v2) / (g - 1); // kPa·L = J
    return {
      t2: T2 - 273.15,
      p2,
      v2,
      work: w,
      internal: -w,
      ratio: r,
      moles: (i.pressure1 * i.volume1) / (R * T1),
      change: r > 1 ? 'Compression' : r < 1 ? 'Expansion' : 'No change',
    };
  },
  examples: [
    {
      title: 'Air compressed tenfold',
      inputs: { pressure1: 100, volume1: 1, temp1: 20, volume2: 0.1 },
      outputs: { p2: 2511.88643, t2: 463.209507, work: -377.971608 },
    },
    {
      title: 'Helium expanding',
      inputs: { gas: 'mono', pressure1: 500, volume1: 2, given: 'pressure', pressure2: 100 },
      outputs: { v2: 5.25305561, t2: -116.530147, work: 712.041659 },
    },
    {
      title: 'Cooling to a set temperature',
      inputs: {
        gas: 'custom',
        gamma: 1.3,
        pressure1: 100,
        volume1: 10,
        temp1: 300,
        given: 'temp',
        temp2: 100,
      },
      outputs: { p2: 15.5715668, v2: 41.8102569 },
    },
  ],
});
