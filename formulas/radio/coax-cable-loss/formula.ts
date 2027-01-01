import { check, defineFormula, f } from 'formulast';
import { db, lin, need } from '../_shared/rf';

// dB per 100 ft = k0 + k1 √f + k2 f, f in MHz.
const CABLE: Record<string, [string, number, number, number]> = {
  lmr400: ['LMR-400', 0, 0.1235129, 0.0002626],
  lmr240: ['LMR-240', 0, 0.2445, 0.00033],
  lmr195: ['LMR-195', 0, 0.36042759, 0.0004747],
  lmr600: ['LMR-600', 0, 0.0763055, 0.0002626],
  rg58: ['RG-58 (Belden 8240)', 0.12, 0.32, 0.0048],
  rg8x: ['RG-8X (Belden 9258)', 0.066, 0.29, 0.002],
  rg213: ['RG-213 (Belden 8267)', 0.025, 0.17, 0.0025],
  rg8: ['RG-8 (Belden 8237)', 0.026, 0.19, 0.0015],
  b9913: ['Belden 9913', 0.023, 0.14, 0.00015],
  rg174: ['RG-174 (Belden 7805)', 0.34, 0.69, 0.0013],
  rg316: ['RG-316 (Belden 84316)', 0, 0.81, 0.003],
  rg6: ['RG-6, 75 Ω (Belden 1694A)', 0.053, 0.2, 0],
  rg11: ['RG-11, 75 Ω (Belden 8238)', 0.042, 0.2, 0.0008],
  rg59: ['RG-59, 75 Ω (Belden 8241)', 0, 0.33, 0.0015],
};
const OPTIONS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(CABLE).map(([k, v]) => [k, v[0]])),
  custom: 'Other cable',
};
const per = { unit: 'dB/100 m', follows: { units: { ft: { unit: 'dB/100 ft' } } } };

export default defineFormula({
  title: 'Coax cable loss',
  summary: 'Estimates the signal lost in a run of coaxial cable at a given frequency.',
  about:
    'Loss in coax rises with frequency and length. Each cable here uses a published curve fitted to its maker’s data, for new, dry cable at room temperature. Cables sold under the same RG number differ between makers, and age, moisture, and connectors add loss. A mismatched load adds further loss, because reflected power travels the line again. For a cable not listed, enter its rated loss at your frequency.',
  tags: [
    'coax loss',
    'feedline loss',
    'attenuation',
    'lmr-400',
    'rg-58',
    'rg-8x',
    'transmission line loss',
    'how much signal do i lose',
  ],
  equation:
    'loss per 100 ft = K₀ + K₁√f + K₂f (f in MHz)\ntotal with mismatch = 10 log₁₀((a² − Γ²) ÷ (a(1 − Γ²))), a = 10^(matched loss ÷ 10)',
  sources: [
    {
      title: 'Times Microwave Systems, LMR Guide',
      url: 'https://timesmicrowave.com/wp-content/uploads/2024/04/lmr-complete-guide.pdf',
    },
    { title: 'KN5L, Transmission Line Values', url: 'https://www.kn5l.net/TL-Loss/' },
  ],
  inputs: {
    cable: f.choice({
      label: 'Cable',
      default: 'lmr400',
      options: OPTIONS,
    }),
    units: f.choice({ label: 'Length unit', default: 'm', options: { m: 'Meters', ft: 'Feet' } }),
    length: f.number({
      label: 'Length',
      unit: 'm',
      min: 0.01,
      max: 10000,
      follows: { units: { ft: { unit: 'ft' } } },
    }),
    freq: f.optional(
      f.number({
        label: 'Frequency',
        unit: 'MHz',
        min: 1,
        max: 6000,
        when: { cable: Object.keys(CABLE) },
      }),
    ),
    rated: f.optional(
      f.number({
        label: 'Rated loss at your frequency',
        ...per,
        min: 0.01,
        max: 500,
        when: { cable: 'custom' },
      }),
    ),
    power: f.number({ label: 'Input power', unit: 'W', min: 0.000001, max: 1e6, default: 100 }),
    swr: f.number({
      label: 'SWR at the load',
      unit: ':1',
      min: 1,
      max: 20,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    loss: f.number({ label: 'Total loss', unit: 'dB', decimals: 2 }),
    output: f.number({ label: 'Power delivered', unit: 'W', decimals: 2 }),
    efficiency: f.percent({ label: 'Share delivered', decimals: 1 }),
    heat: f.number({ label: 'Power lost in the cable', unit: 'W', decimals: 2 }),
    perLength: f.number({ label: 'Matched loss of this cable', ...per, decimals: 2 }),
    matched: f.number({ label: 'Matched loss of the run', unit: 'dB', decimals: 2 }),
    extra: f.optional(f.number({ label: 'Extra loss from mismatch', unit: 'dB', decimals: 2 })),
    swrIn: f.optional(f.number({ label: 'SWR seen at the input', unit: ':1', decimals: 2 })),
  },
  compute: (i) => {
    const toFt = i.units === 'ft' ? 1 : 1 / 0.3048;
    let k100: number;
    if (i.cable === 'custom') k100 = need(i.rated, 'rated', 'the rated loss') / toFt;
    else {
      const fr = need(i.freq, 'freq', 'the frequency');
      const [, k0, k1, k2] = CABLE[i.cable];
      k100 = k0 + k1 * Math.sqrt(fr) + k2 * fr;
    }
    const matched = (k100 * i.length * toFt) / 100;
    check(
      matched <= 300,
      'That run loses over 300 dB. Shorten it or choose a better cable.',
      'length',
    );
    const a = lin(matched);
    const g2 = ((i.swr - 1) / (i.swr + 1)) ** 2;
    const loss = db((a * a - g2) / (a * (1 - g2)));
    const share = lin(-loss);
    const gIn = Math.sqrt(g2) / a;
    return {
      loss,
      output: i.power * share,
      efficiency: share * 100,
      heat: i.power * (1 - share),
      perLength: k100 * toFt,
      matched,
      extra: i.swr > 1 ? loss - matched : null,
      swrIn: i.swr > 1 ? (1 + gIn) / (1 - gIn) : null,
    };
  },
  examples: [
    {
      title: '30 m of LMR-400 on 70 cm',
      inputs: { length: 30, freq: 440 },
      outputs: { loss: 2.663752409, output: 54.15327908 },
    },
    {
      title: 'LMR-400 datasheet point at 900 MHz',
      inputs: { units: 'ft', length: 100, freq: 900 },
      outputs: { loss: 3.9 },
      tolerance: 0.05,
    },
    {
      title: 'RG-58 on 2 m',
      inputs: { cable: 'rg58', units: 'ft', length: 50, freq: 146, power: 50 },
      outputs: { loss: 2.343687356 },
    },
    {
      title: 'Mismatched load',
      inputs: { cable: 'custom', units: 'ft', length: 100, rated: 3, swr: 3 },
      outputs: { loss: 3.967723322, swrIn: 1.668778976 },
    },
  ],
});
