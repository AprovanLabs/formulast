import { check, defineFormula, f, steps } from 'formulast';
import { K0, maybe, need, num, only, opt, out, pct } from '../_shared/fields';

const SIGMA = 5.670374419e-8;

export default defineFormula({
  title: 'Convection and radiation loss',
  summary: 'Estimates the heat a surface loses to the air around it by convection and radiation.',
  about:
    'Adds convective loss from Newton’s law of cooling to net radiation exchanged with large surroundings. In still air the convection coefficient is usually 2 to 25 W/m²·K, and in moving air 25 to 250. Emissivity is about 0.9 for paint, brick, and oxidized metal and under 0.1 for polished metal. A negative result means the surface gains heat. The coefficient is held constant across the chart, though in still air it rises somewhat with the temperature difference.',
  tags: [
    'convection',
    'radiation',
    'heat loss',
    'heat transfer',
    'emissivity',
    'stefan boltzmann',
    'newton cooling',
    'pipe heat loss',
    'how much heat is lost',
  ],
  equation:
    'Q conv = h A (Ts − Ta)\nQ rad = ε σ A (Ts⁴ − Tr⁴), σ = 5.670 × 10⁻⁸ W/m²·K⁴\nh rad = ε σ (Ts + Tr)(Ts² + Tr²)',
  sources: [{ title: 'Incropera et al., Fundamentals of Heat and Mass Transfer, chapter 1' }],
  inputs: {
    surface: f.choice({
      label: 'Surface',
      options: { area: 'Known area', pipe: 'Outside of a pipe' },
      default: 'area',
    }),
    area: only({ surface: 'area' }, 'Surface area', 'm²', 1e-6, 1e7),
    diameter: only({ surface: 'pipe' }, 'Outside diameter', 'mm', 1, 1e5),
    length: only({ surface: 'pipe' }, 'Pipe length', 'm', 0.01, 1e6),
    temp: num('Surface temperature', '°C', -200, 3000),
    air: num('Air temperature', '°C', -200, 3000),
    coefficient: num('Convection coefficient h', 'W/m²·K', 0, 1e5, { default: 10 }),
    emissivity: num('Emissivity', '', 0, 1, { default: 0.9, step: 0.05 }),
    surroundings: opt('Surroundings temperature', '°C', -200, 3000, {
      advanced: true,
      help: 'Leave blank to use the air temperature.',
    }),
  },
  outputs: {
    total: out('Total heat loss', 'W'),
    convection: out('By convection', 'W'),
    radiation: out('By radiation', 'W'),
    flux: out('Heat flux', 'W/m²'),
    perMeter: maybe('Loss per meter of pipe', 'W/m'),
    used: out('Surface area', 'm²'),
    radShare: f.optional(pct('Share by radiation')),
    combined: out('Combined coefficient', 'W/m²·K', { decimals: 2 }),
    curve: f.table({
      label: 'Loss by surface temperature',
      columns: {
        t: out('Surface temperature', '°C', { decimals: 1 }),
        c: out('Convection', 'W', { decimals: 1 }),
        r: out('Radiation', 'W', { decimals: 1 }),
        q: out('Total', 'W', { decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 't',
    y: ['q', 'c', 'r'],
    title: 'Heat loss by surface temperature',
  },
  compute: (i) => {
    const pipe = i.surface === 'pipe';
    const len = pipe ? need(i.length, 'length', 'the pipe length') : 1;
    const a = pipe
      ? (Math.PI * need(i.diameter, 'diameter', 'the outside diameter') * len) / 1000
      : need(i.area, 'area', 'the surface area');
    const tr = i.surroundings ?? i.air;
    check(
      i.temp !== i.air || tr !== i.temp,
      'Give the surface a different temperature from the air.',
      'temp',
    );
    const e = i.emissivity * SIGMA;
    const conv = (t: number) => i.coefficient * a * (t - i.air);
    const rad = (t: number) => e * a * ((t + K0) ** 4 - (tr + K0) ** 4);
    const c = conv(i.temp);
    const r = rad(i.temp);
    const total = c + r;
    const [s, w] = [i.temp + K0, tr + K0];
    const hr = e * (s + w) * (s * s + w * w);
    const gap = i.temp - i.air || i.temp - tr;
    const far = Math.min(3500, Math.max(-250, i.air + 2 * gap));
    const [lo, hi] = far > i.air ? [i.air, far] : [far, i.air];
    return {
      total,
      convection: c,
      radiation: r,
      flux: total / a,
      perMeter: pipe ? total / len : null,
      used: a,
      radShare: c * r >= 0 && total !== 0 ? (100 * r) / total : null,
      combined: i.coefficient + hr,
      curve: steps(lo, hi, 21).map((t) => ({ t, c: conv(t), r: rad(t), q: conv(t) + rad(t) })),
    };
  },
  examples: [
    {
      title: 'Hot panel in still air',
      inputs: { area: 2, temp: 80, air: 20 },
      outputs: { convection: 1200, radiation: 833.748211, total: 2033.74821 },
    },
    {
      title: 'Uninsulated steam pipe',
      inputs: {
        surface: 'pipe',
        diameter: 70,
        length: 10,
        temp: 200,
        air: 25,
        coefficient: 15,
        emissivity: 0.8,
      },
      outputs: { perMeter: 998.409358, convection: 5772.6765, radiation: 4211.41708 },
    },
    {
      title: 'Cold duct gaining heat',
      inputs: { area: 5, temp: 8, air: 25, coefficient: 6, emissivity: 0.1 },
      outputs: { convection: -510, total: -556.890525 },
    },
  ],
});
