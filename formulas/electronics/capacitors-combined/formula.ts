import { defineFormula, f, sum } from 'formulast';
import { eng } from '../_shared/circuits';

const ind = (label: string, unit: string) => ({ part: { inductor: { label, unit } } });

export default defineFormula({
  title: 'Capacitors and inductors combined',
  summary:
    'Totals capacitors or inductors in series or parallel, with the charge and energy they store.',
  about:
    'Capacitors add in parallel and shrink in series, the reverse of resistors. Inductors combine the way resistors do. Add a voltage for capacitors or a current for inductors to see stored energy and how it splits. In a series string of capacitors the smallest one takes the most voltage, and leakage can unbalance real strings further, so they often need balancing resistors. Inductor totals assume the coils don’t couple magnetically. Ceramic capacitors can lose much of their value under DC bias.',
  tags: [
    'capacitors in series',
    'capacitors in parallel',
    'inductors in series',
    'inductors in parallel',
    'equivalent capacitance',
    'stored energy',
    'capacitor',
    'inductor',
    'how to add capacitors',
  ],
  equation:
    'capacitors: C∥ = C₁ + C₂ + …; 1/C series = 1/C₁ + 1/C₂ + …\nQ = C × V; E = ½ C V²\ninductors: L series = L₁ + L₂ + …; 1/L∥ = 1/L₁ + 1/L₂ + …\nflux linkage = L × I; E = ½ L I²',
  inputs: {
    part: f.choice({
      label: 'Component',
      default: 'capacitor',
      options: { capacitor: 'Capacitors', inductor: 'Inductors' },
    }),
    values: f.list({
      label: 'Capacitances',
      follows: { part: { inductor: { label: 'Inductances' } } },
      of: f.number({
        label: 'Capacitance',
        unit: 'µF',
        min: 1e-6,
        max: 1e8,
        follows: ind('Inductance', 'µH'),
      }),
      min: 1,
      max: 100,
    }),
    wiring: f.choice({
      label: 'Wiring',
      default: 'parallel',
      options: { parallel: 'Parallel', series: 'Series' },
    }),
    voltage: f.optional(
      f.number({
        label: 'Voltage across the group',
        unit: 'V',
        min: 0,
        max: 1e6,
        when: { part: 'capacitor' },
        help: 'Optional. Shows charge and energy.',
      }),
    ),
    current: f.optional(
      f.number({
        label: 'Current through the group',
        unit: 'A',
        min: 0,
        max: 1e5,
        when: { part: 'inductor' },
        help: 'Optional. Shows flux linkage and energy.',
      }),
    ),
  },
  outputs: {
    total: f.number({
      label: 'Total capacitance',
      unit: 'µF',
      follows: ind('Total inductance', 'µH'),
    }),
    readable: f.text({ label: 'In short' }),
    series: f.number({
      label: 'If all in series',
      unit: 'µF',
      follows: ind('If all in series', 'µH'),
    }),
    parallel: f.number({
      label: 'If all in parallel',
      unit: 'µF',
      follows: ind('If all in parallel', 'µH'),
    }),
    stored: f.optional(
      f.number({ label: 'Stored charge', unit: 'µC', follows: ind('Flux linkage', 'µWb') }),
    ),
    energy: f.optional(f.number({ label: 'Stored energy', unit: 'mJ' })),
    each: f.table({
      label: 'Each component',
      columns: {
        value: f.number({ label: 'Capacitance', unit: 'µF', follows: ind('Inductance', 'µH') }),
        share: f.percent({ label: 'Share of energy', decimals: 1 }),
        across: f.optional(f.number({ label: 'Voltage', unit: 'V', follows: ind('Current', 'A') })),
        held: f.optional(
          f.number({ label: 'Charge', unit: 'µC', follows: ind('Flux linkage', 'µWb') }),
        ),
        joules: f.optional(f.number({ label: 'Energy', unit: 'mJ' })),
      },
    }),
  },
  compute: ({ part, values, wiring, voltage, current }) => {
    const cap = part === 'capacitor';
    const added = sum(values);
    const inverse = 1 / sum(values.map((v) => 1 / v));
    const series = cap ? inverse : added;
    const parallel = cap ? added : inverse;
    const total = wiring === 'series' ? series : parallel;
    // Capacitors in parallel and inductors in series all see the group's drive.
    const shared = cap === (wiring === 'parallel');
    const drive = cap ? voltage : current;
    // µF·V² and µH·A² give microjoules.
    const mj = (v: number, d: number) => (0.5 * v * d * d) / 1000;
    return {
      total,
      readable: eng(total * 1e-6, cap ? 'F' : 'H'),
      series,
      parallel,
      stored: drive === null ? null : total * drive,
      energy: drive === null ? null : mj(total, drive),
      each: values.map((v) => {
        const d = drive === null ? null : shared ? drive : (drive * total) / v;
        return {
          value: v,
          share: 100 * (shared ? v / total : total / v),
          across: d,
          held: d === null ? null : d * v,
          joules: d === null ? null : mj(v, d),
        };
      }),
    };
  },
  examples: [
    {
      title: 'Two capacitors in series at 30 V',
      inputs: { values: [10, 20], wiring: 'series', voltage: 30 },
      outputs: {
        total: 6.66666667,
        stored: 200,
        energy: 3,
        each: [
          { across: 20, joules: 2 },
          { across: 10, joules: 1 },
        ],
      },
    },
    {
      title: 'Bulk capacitors in parallel',
      inputs: { values: [470, 220, 100], voltage: 12 },
      outputs: { total: 790, stored: 9480, energy: 56.88, readable: '790 µF' },
    },
    {
      title: 'Inductors in parallel',
      inputs: { part: 'inductor', values: [30, 60], current: 3 },
      outputs: {
        total: 20,
        series: 90,
        stored: 60,
        energy: 0.09,
        each: [{ across: 2 }, { across: 1 }],
      },
    },
    {
      title: 'Inductors in series',
      inputs: { part: 'inductor', values: [1000, 2200], wiring: 'series' },
      outputs: { total: 3200, readable: '3.2 mH', energy: null },
    },
  ],
});
