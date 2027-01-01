import { check, defineFormula, f } from 'formulast';
import { ata, depthUnit, NOAA, perAtm } from '../_shared/dive';
import { need } from '../_shared/sea';

export default defineFormula({
  title: 'Nitrox limits',
  summary:
    'Finds the maximum operating depth and equivalent air depth of a nitrox mix, or the richest mix for a depth.',
  about:
    'Enriched air nitrox carries less nitrogen than air, at the cost of a shallower depth limit set by oxygen partial pressure. 1.4 ata is the usual working limit and 1.6 ata the contingency limit. Maximum operating depth and best mix are rounded down, as the method requires. Equivalent air depth is the depth on air with the same nitrogen pressure. It is shown unrounded; tables round it up to the next listed depth.',
  tags: [
    'mod',
    'maximum operating depth',
    'best mix',
    'equivalent air depth',
    'ead',
    'ean32',
    'ppo2',
    'enriched air',
    'how deep can i dive on nitrox',
  ],
  equation:
    'ata = 1 + depth ÷ 10 m (or 33 ft)\nppO₂ = FO₂ × ata\nMOD = (limit ÷ FO₂ − 1) × 10 m (or 33 ft)\nbest mix = limit ÷ ata\nEAD = (1 − FO₂) ÷ 0.79 × (depth + 10) − 10 (or 33 ft)',
  sources: [NOAA],
  caution:
    'Nitrox needs certification. Analyze every cylinder yourself and never exceed its maximum operating depth. This is a study aid and gives no decompression or oxygen exposure limits.',
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'limits',
      options: { limits: 'Limits of a mix', best: 'Best mix for a depth' },
    }),
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Meters', us: 'Feet' },
    }),
    oxygen: f.optional(
      f.percent({ label: 'Oxygen in the mix', min: 21, max: 100, when: { find: 'limits' } }),
    ),
    depth: f.number({ label: 'Planned depth', ...depthUnit, min: 1, max: 200 }),
    limit: f.number({
      label: 'ppO₂ limit',
      unit: 'ata',
      min: 1,
      max: 1.6,
      step: 0.05,
      default: 1.4,
    }),
  },
  outputs: {
    mod: f.number({ label: 'Maximum operating depth', ...depthUnit, decimals: 0 }),
    best: f.optional(f.percent({ label: 'Best mix', decimals: 0 })),
    status: f.text({ label: 'Planned depth is' }),
    ppo2: f.number({ label: 'ppO₂ at the planned depth', unit: 'ata', decimals: 2 }),
    ead: f.number({ label: 'Equivalent air depth', ...depthUnit, decimals: 1 }),
    contingency: f.number({ label: 'Depth at ppO₂ 1.6', ...depthUnit, decimals: 0 }),
    ppn2: f.number({ label: 'ppN₂ at the planned depth', unit: 'ata', decimals: 2 }),
  },
  headline: { find: { best: 'best' } },
  compute: (i) => {
    const per = perAtm(i.units);
    const p = ata(i.depth, i.units);
    const down = (x: number) => Math.floor(x + 1e-9);
    let pct: number;
    if (i.find === 'best') {
      pct = Math.min(100, down((i.limit / p) * 100));
      check(pct >= 21, 'No nitrox mix stays within that limit at this depth.', 'depth');
    } else pct = need(i.oxygen, 'oxygen', 'the oxygen percentage');
    const fo2 = pct / 100;
    const mod = (lim: number) => Math.max(0, down((lim / fo2 - 1) * per));
    const ppo2 = fo2 * p;
    return {
      mod: mod(i.limit),
      best: i.find === 'best' ? pct : null,
      status: ppo2 <= i.limit + 1e-9 ? 'Within the limit' : 'Beyond the limit',
      ppo2,
      ead: Math.max(0, ((1 - fo2) / 0.79) * (i.depth + per) - per),
      contingency: mod(1.6),
      ppn2: (1 - fo2) * p,
    };
  },
  examples: [
    {
      title: 'EAN32 at 30 m',
      inputs: { oxygen: 32, depth: 30 },
      outputs: {
        mod: 33,
        contingency: 40,
        ppo2: 1.28,
        ead: 24.43037975,
        status: 'Within the limit',
      },
    },
    {
      title: 'EAN32 at 100 ft',
      inputs: { units: 'us', oxygen: 32, depth: 100 },
      outputs: { mod: 111, contingency: 132, ead: 81.48101266 },
    },
    {
      title: 'EAN36 too deep',
      inputs: { oxygen: 36, depth: 32 },
      outputs: { mod: 28, ppo2: 1.512, status: 'Beyond the limit' },
    },
    {
      title: 'Best mix for 30 m',
      inputs: { find: 'best', depth: 30 },
      outputs: { best: 35, mod: 30, ppo2: 1.4 },
    },
    {
      title: 'Best mix for 90 ft',
      inputs: { find: 'best', units: 'us', depth: 90 },
      outputs: { best: 37, mod: 91 },
    },
  ],
  refusals: [{ inputs: { find: 'best', depth: 70 }, message: 'No nitrox' }],
});
