import { check, defineFormula, f, solve } from 'formulast';
import { toF, unitsField, us } from '../_shared/cooking-expansion';

const BAR_PER_PSI = 0.0689475729;
const psi = (t: number, v: number) =>
  -16.6999 -
  0.0101059 * t +
  0.00116512 * t * t +
  0.173354 * t * v +
  4.24267 * v -
  0.0684226 * v * v;

export default defineFormula({
  title: 'Keg carbonation',
  summary: 'Finds the regulator pressure that carbonates kegged beer to a chosen level.',
  about:
    'Cold beer dissolves more carbon dioxide than warm beer, so the pressure needed for a given carbonation depends on temperature. Set the regulator to this gauge pressure and leave the keg connected; reaching equilibrium usually takes one to two weeks. Most ales and lagers are served around 2.2–2.7 volumes of CO₂. You can also work backward from a pressure to the carbonation it will hold. The equation is a widely used fit to CO₂ solubility tables for beer near sea level. Use the temperature of the beer itself.',
  tags: [
    'kegging',
    'force carbonation',
    'carbonation',
    'co2 pressure',
    'keg psi',
    'homebrew',
    'beer',
    'what psi to carbonate beer',
  ],
  equation:
    'psi = −16.6999 − 0.0101059 T + 0.00116512 T² + 0.173354 T V + 4.24267 V − 0.0684226 V²\nT in °F, V in volumes of CO₂',
  sources: [
    {
      title: 'Brewery.org, Force Carbonation Tables',
      url: 'https://brewery.org/library/CO2charts.html',
    },
    {
      title: 'Bill Pierce, Balancing Your Draft System, Brew Your Own',
      url: 'https://byo.com/articles/balancing-draft-system/',
    },
  ],
  caution: 'Stay within the pressure ratings of your keg, lines, and regulator.',
  chart: {
    type: 'line',
    table: 'curve',
    x: 'volumes',
    y: ['needed'],
    title: 'Pressure at this temperature',
  },
  inputs: {
    units: unitsField('°C, bar', '°F, psi'),
    temperature: f.number({
      label: 'Beer temperature',
      unit: '°C',
      min: 0,
      max: 26,
      follows: us('°F', { min: 32, max: 80 }),
    }),
    mode: f.choice({
      label: 'Find',
      default: 'pressure',
      options: { pressure: 'Pressure for a carbonation', volumes: 'Carbonation at a pressure' },
    }),
    target: f.number({
      label: 'Target carbonation',
      unit: 'volumes CO₂',
      min: 1,
      max: 4.5,
      step: 0.1,
      default: 2.4,
      when: { mode: 'pressure' },
    }),
    pressure: f.number({
      label: 'Regulator pressure',
      unit: 'bar',
      min: 0,
      max: 3,
      step: 0.05,
      default: 0.8,
      when: { mode: 'volumes' },
      follows: us('psi', { max: 45, step: 0.5, default: 12 }),
    }),
  },
  headline: { mode: { pressure: 'setting', volumes: 'carbonation' } },
  outputs: {
    setting: f.number({
      label: 'Regulator pressure',
      unit: 'bar',
      decimals: 2,
      follows: us('psi', { decimals: 1 }),
    }),
    carbonation: f.number({ label: 'Carbonation', unit: 'volumes CO₂', decimals: 2 }),
    gramsPerLiter: f.number({
      label: 'Dissolved CO₂',
      unit: 'g/L',
      decimals: 1,
      help: 'Taking one volume as about 2 g/L.',
    }),
    curve: f.table({
      label: 'Settings at this temperature',
      columns: {
        volumes: f.number({ label: 'Volumes of CO₂', decimals: 1 }),
        needed: f.number({
          label: 'Pressure',
          unit: 'bar',
          decimals: 2,
          follows: us('psi', { decimals: 1 }),
        }),
      },
    }),
  },
  compute: ({ units, temperature, mode, target, pressure }) => {
    const imperial = units === 'us';
    const t = imperial ? temperature : toF(temperature);
    const k = imperial ? 1 : BAR_PER_PSI;
    let p = psi(t, target);
    let v = target;
    if (mode === 'volumes') {
      p = pressure / k;
      const found = solve((x) => psi(t, x) - p, 0.5, 6);
      check(found !== null, 'That pressure is outside the range this equation covers.', 'pressure');
      v = found;
    } else {
      check(
        p >= 0,
        'Beer this cold holds more CO₂ than that without any pressure. Choose a higher target.',
        'target',
      );
    }
    return {
      setting: p * k,
      carbonation: v,
      gramsPerLiter: v * 2,
      curve: Array.from({ length: 11 }, (_, i) => 1.5 + i * 0.2)
        .filter((x) => psi(t, x) >= 0)
        .map((x) => ({ volumes: x, needed: psi(t, x) * k })),
    };
  },
  examples: [
    {
      title: 'Ale in a cold kegerator',
      inputs: { temperature: 4 },
      outputs: { setting: 0.7441, carbonation: 2.4 },
      tolerance: 0.0001,
    },
    {
      title: 'Published table: 40 °F, 2.5 volumes',
      inputs: { units: 'us', temperature: 40, target: 2.5 },
      outputs: { setting: 12.3 },
      tolerance: 0.05,
    },
    {
      title: 'Published table: 60 °F, 2.2 volumes',
      inputs: { units: 'us', temperature: 60, target: 2.2 },
      outputs: { setting: 18.8 },
      tolerance: 0.05,
    },
    {
      title: 'Carbonation held at 12 psi',
      inputs: { units: 'us', temperature: 38, mode: 'volumes', pressure: 12 },
      outputs: { carbonation: 2.5719, setting: 12 },
      tolerance: 0.0001,
    },
    {
      title: 'Carbonating at room temperature',
      inputs: { temperature: 20, target: 2.5 },
      outputs: { setting: 1.9064 },
      tolerance: 0.0001,
    },
  ],
  refusals: [
    { inputs: { units: 'us', temperature: 32, target: 1.5 }, message: 'without any pressure' },
  ],
});
