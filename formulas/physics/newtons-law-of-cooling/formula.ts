import { check, defineFormula, f, steps } from 'formulast';
import { asked, need } from '../_shared/mechanics';

export default defineFormula({
  title: 'Newton’s law of cooling',
  summary:
    'Predicts an object’s temperature after some time, or how long it takes to reach a temperature.',
  about:
    'An object approaches the temperature of its surroundings at a rate proportional to the difference between them. The same law covers warming. The cooling constant depends on the object and the airflow, so the easiest way to get it is from one measured reading. The surroundings are assumed to hold steady and the object to have one even temperature. Evaporation, phase changes, and strong radiation make real cooling depart from this curve.',
  tags: [
    'newtons law of cooling',
    'cooling rate',
    'cooling curve',
    'how long to cool',
    'cooling constant',
    'exponential decay',
    'time to cool down',
  ],
  equation:
    'T(t) = Tₐ + (T₀ − Tₐ)·e^(−k·t)\nt = ln((T₀ − Tₐ) ÷ (T − Tₐ)) ÷ k\nk = ln((T₀ − Tₐ) ÷ (T₁ − Tₐ)) ÷ t₁',
  sources: [
    {
      title: 'OpenStax Calculus Volume 2, 4.3 Separable Equations',
      url: 'https://openstax.org/books/calculus-volume-2/pages/4-3-separable-equations',
    },
  ],
  headline: { find: { time: 'duration' } },
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'temp',
      options: { temp: 'Temperature after a time', time: 'Time to reach a temperature' },
    }),
    start: f.number({ label: 'Starting temperature', unit: '°C', min: -273, max: 6000 }),
    ambient: f.number({ label: 'Surrounding temperature', unit: '°C', min: -273, max: 6000 }),
    time: asked('Elapsed time', 'min', 0, 1e7, { find: 'temp' }),
    target: asked('Target temperature', '°C', -273, 6000, { find: 'time' }),
    rate: f.choice({
      label: 'Cooling rate from',
      default: 'reading',
      options: { reading: 'A measured reading', constant: 'A known constant' },
    }),
    reading: asked('Measured temperature', '°C', -273, 6000, { rate: 'reading' }),
    readingTime: asked(
      'Time of that reading',
      'min',
      1e-6,
      1e7,
      { rate: 'reading' },
      'Minutes after the start.',
    ),
    k: asked('Cooling constant k', '1/min', 1e-9, 1e6, { rate: 'constant' }),
  },
  outputs: {
    temp: f.number({ label: 'Temperature', unit: '°C', decimals: 1 }),
    duration: f.number({ label: 'Time', unit: 'min', decimals: 1 }),
    constant: f.number({ label: 'Cooling constant k', unit: '1/min' }),
    half: f.number({ label: 'Time to halve the difference', unit: 'min' }),
    initialRate: f.number({ label: 'Rate of change at the start', unit: '°C/min' }),
    curve: f.table({
      label: 'Temperature over time',
      columns: {
        t: f.number({ label: 'Time', unit: 'min' }),
        temp: f.number({ label: 'Temperature', unit: '°C', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 't',
    y: ['temp'],
    title: 'Temperature over time',
    scale: 'fit',
  },
  compute: (i) => {
    const d0 = i.start - i.ambient;
    check(d0 !== 0, 'The object is already at the surrounding temperature.', 'start');
    const between = (t: number) => {
      const r = (t - i.ambient) / d0;
      return r > 0 && r < 1;
    };
    let k: number;
    if (i.rate === 'reading') {
      const r = need(i.reading, 'reading', 'the measured temperature');
      const t1 = need(i.readingTime, 'readingTime', 'when the reading was taken');
      check(
        between(r),
        'The reading must lie between the starting and surrounding temperatures.',
        'reading',
      );
      k = Math.log(d0 / (r - i.ambient)) / t1;
    } else k = need(i.k, 'k', 'the cooling constant');
    const at = (t: number) => i.ambient + d0 * Math.exp(-k * t);
    let t: number;
    let temp: number;
    if (i.find === 'temp') {
      t = need(i.time, 'time', 'the elapsed time');
      temp = at(t);
    } else {
      temp = need(i.target, 'target', 'the target temperature');
      check(
        between(temp),
        'The target must lie between the starting and surrounding temperatures.',
        'target',
      );
      t = Math.log(d0 / (temp - i.ambient)) / k;
    }
    const end = t > 0 ? Math.max(t * 1.5, Math.min(3 / k, 5 * t)) : 4 / k;
    return {
      temp,
      duration: t,
      constant: k,
      half: Math.LN2 / k,
      initialRate: -k * d0,
      curve: steps(0, end, 41).map((x) => ({ t: x, temp: at(x) })),
    };
  },
  examples: [
    {
      title: 'Coffee cooling on a desk',
      inputs: { start: 90, ambient: 20, reading: 70, readingTime: 10, time: 30 },
      outputs: { constant: 0.0336472237, temp: 45.5102041 },
    },
    {
      title: 'Time for coffee to reach 55 °C',
      inputs: { find: 'time', start: 90, ambient: 20, reading: 70, readingTime: 10, target: 55 },
      outputs: { duration: 20.6004272 },
    },
    {
      title: 'Cold drink warming up',
      inputs: { start: 4, ambient: 24, rate: 'constant', k: 0.02, time: 30 },
      outputs: { temp: 13.0237673, half: 34.657359, initialRate: 0.4 },
    },
  ],
  refusals: [
    {
      inputs: { find: 'time', start: 90, ambient: 20, rate: 'constant', k: 0.1, target: 15 },
      message: 'between',
    },
  ],
});
