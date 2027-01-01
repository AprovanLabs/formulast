import { defineFormula, f, steps } from 'formulast';
import { C, H, KB, NIST, SIGMA, textbook, WIEN } from '../_shared/mechanics';

const C2 = (H * C) / KB;
/** Share of blackbody power at wavelengths shorter than `lam` meters. */
function below(lam: number, T: number) {
  const x = C2 / (lam * T);
  if (x > 700) return 0;
  const norm = 15 / Math.PI ** 4;
  if (x < 1) {
    // Integral of x³/(eˣ − 1) from 0, by its Bernoulli series.
    const x2 = x * x;
    return (
      1 -
      norm *
        x ** 3 *
        (1 / 3 - x / 8 + x2 * (1 / 60 - x2 * (1 / 5040 - x2 * (1 / 272160 - x2 / 13305600))))
    );
  }
  let s = 0;
  for (let n = 1; n <= 60; n++) {
    const e = Math.exp(-n * x) / n;
    s += e * (x ** 3 + (3 * x * x) / n + (6 * x) / n ** 2 + 6 / n ** 3);
    if (n * x > 40) break;
  }
  return norm * s;
}
const band = (nm: number) =>
  nm < 0.01
    ? 'Gamma rays'
    : nm < 10
      ? 'X-rays'
      : nm < 380
        ? 'Ultraviolet'
        : nm < 750
          ? 'Visible light'
          : nm < 1e6
            ? 'Infrared'
            : 'Microwaves or radio';

export default defineFormula({
  title: 'Blackbody radiation',
  summary: 'Finds the power a hot surface radiates and the wavelength where its glow peaks.',
  about:
    'Every warm object glows. The power per square meter rises with the fourth power of absolute temperature, and the peak wavelength shortens as it gets hotter. Emissivity scales the output for real surfaces, which radiate less than a perfect blackbody. Add the surrounding temperature to get the net heat lost. The peak is for the spectrum per unit wavelength; measured per unit frequency it falls elsewhere.',
  tags: [
    'blackbody',
    'stefan-boltzmann',
    'wiens law',
    'thermal radiation',
    'planck spectrum',
    'peak wavelength',
    'radiated power',
    'emissivity',
  ],
  equation:
    'P = ε·σ·A·T⁴\nP net = ε·σ·A·(T⁴ − T₀⁴)\nλ max = b ÷ T\nσ = 5.670 × 10⁻⁸ W/(m²·K⁴), b = 2.898 × 10⁻³ m·K',
  sources: [textbook(3, '6-1-blackbody-radiation', 'Blackbody Radiation'), NIST],
  inputs: {
    scale: f.choice({
      label: 'Temperature scale',
      default: 'k',
      options: { k: 'Kelvin', c: 'Celsius' },
    }),
    temperature: f.number({
      label: 'Temperature',
      unit: 'K',
      min: 1,
      max: 1e8,
      follows: { scale: { c: { unit: '°C', min: -272, max: 1e8 } } },
    }),
    area: f.number({ label: 'Surface area', unit: 'm²', min: 1e-12, max: 1e30, default: 1 }),
    emissivity: f.number({
      label: 'Emissivity',
      min: 0.01,
      max: 1,
      step: 0.05,
      default: 1,
      help: '1 for a perfect blackbody, about 0.95 for skin, 0.05 for polished metal.',
    }),
    ambient: f.optional(
      f.number({
        label: 'Surrounding temperature',
        unit: 'K',
        min: 0,
        max: 1e8,
        follows: { scale: { c: { unit: '°C', min: -273.15 } } },
        help: 'Optional, for the net heat exchanged.',
      }),
    ),
  },
  outputs: {
    power: f.number({ label: 'Radiated power', unit: 'W' }),
    net: f.optional(f.number({ label: 'Net power lost to surroundings', unit: 'W' })),
    flux: f.number({ label: 'Power per square meter', unit: 'W/m²' }),
    peak: f.number({ label: 'Peak wavelength', unit: 'nm' }),
    region: f.text({ label: 'Peak lies in' }),
    visible: f.percent({ label: 'Share in visible light (380–750 nm)' }),
    spectrum: f.table({
      label: 'Spectrum',
      columns: {
        wavelength: f.number({ label: 'Wavelength', unit: 'nm' }),
        intensity: f.percent({ label: 'Relative intensity', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'spectrum',
    x: 'wavelength',
    y: ['intensity'],
    title: 'Spectrum relative to its peak',
  },
  compute: ({ scale, temperature, area, emissivity, ambient }) => {
    const off = scale === 'c' ? 273.15 : 0;
    const T = temperature + off;
    const flux = emissivity * SIGMA * T ** 4;
    const peak = WIEN / T;
    const planck = (l: number) => 1 / ((l / peak) ** 5 * Math.expm1(C2 / (l * T)));
    const top = planck(peak);
    return {
      power: flux * area,
      net: ambient === null ? null : emissivity * SIGMA * area * (T ** 4 - (ambient + off) ** 4),
      flux,
      peak: peak * 1e9,
      region: band(peak * 1e9),
      visible: Math.max(0, 100 * (below(750e-9, T) - below(380e-9, T))),
      spectrum: steps(0.2, 5, 97).map((r) => ({
        wavelength: r * peak * 1e9,
        intensity: (100 * planck(r * peak)) / top,
      })),
    };
  },
  examples: [
    {
      title: 'Surface of the Sun',
      inputs: { temperature: 5772 },
      outputs: { peak: 502.039493, visible: 43.774731, region: 'Visible light' },
      tolerance: 0.001,
    },
    {
      title: 'Power from the Sun’s surface',
      inputs: { temperature: 5772 },
      outputs: { flux: 62938592.47 },
    },
    {
      title: 'Person in a room',
      inputs: { scale: 'c', temperature: 33, area: 1.8, emissivity: 0.97, ambient: 20 },
      outputs: { net: 138.581887, region: 'Infrared' },
    },
    {
      title: 'Incandescent filament',
      inputs: { temperature: 2800, area: 0.0001, emissivity: 0.4 },
      outputs: { power: 139.413186, visible: 8.2411661 },
    },
    {
      title: 'Very hot plasma',
      inputs: { temperature: 1e6 },
      outputs: { visible: 0.00023869806, region: 'X-rays' },
      tolerance: 1e-8,
    },
    {
      title: 'Hot blue star',
      inputs: { temperature: 30000 },
      outputs: { visible: 5.19426106, region: 'Ultraviolet' },
    },
  ],
});
