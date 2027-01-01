import { check, defineFormula, f } from 'formulast';
import { si } from '../_shared/rf';

export default defineFormula({
  title: 'Impedance matching network',
  summary: 'Sizes the inductors and capacitors of an L or pi network that matches two resistances.',
  about:
    'An L network matches two resistances with one series and one shunt part, and the ratio of the resistances fixes its Q. The shunt part always goes across the higher resistance. A pi network adds a third part so you can choose a higher Q for a narrower band and better harmonic filtering. Low-pass layouts use series inductance and shunt capacitance. The values assume purely resistive ends and ideal parts, so cancel any load reactance first and expect to trim on the bench.',
  tags: [
    'l network',
    'l match',
    'pi network',
    'pi match',
    'impedance matching',
    'antenna matching',
    'lc matching',
  ],
  equation:
    'L network: Q = √(Rhigh ÷ Rlow − 1), Xs = Q × Rlow, Xp = Rhigh ÷ Q\npi network: Rv = Rhigh ÷ (Q² + 1), then an L network on each side\nL = X ÷ 2πf, C = 1 ÷ (2πfX)',
  sources: [
    {
      title: 'Michael Steer, Microwave and RF Design III: Multielement Matching',
      url: 'https://eng.libretexts.org/Bookshelves/Electrical_Engineering/Electronics/Microwave_and_RF_Design_III_-_Networks_(Steer)/06%3A_Chapter_6/6.6%3A_Multielement_Matching',
    },
  ],
  inputs: {
    type: f.choice({
      label: 'Network',
      default: 'l',
      options: { l: 'L network', pi: 'Pi network' },
    }),
    freq: f.number({ label: 'Frequency', unit: 'MHz', min: 0.01, max: 10000 }),
    source: f.number({ label: 'Source resistance', unit: 'Ω', min: 0.1, max: 100000, default: 50 }),
    load: f.number({ label: 'Load resistance', unit: 'Ω', min: 0.1, max: 100000 }),
    q: f.number({ label: 'Loaded Q', min: 0.5, max: 50, default: 10, when: { type: 'pi' } }),
    response: f.choice({
      label: 'Response',
      default: 'low',
      options: { low: 'Low-pass', high: 'High-pass' },
    }),
  },
  outputs: {
    series: f.text({ label: 'Series part' }),
    shuntIn: f.optional(f.text({ label: 'Shunt part at the source' })),
    shuntOut: f.optional(f.text({ label: 'Shunt part at the load' })),
    qUsed: f.number({ label: 'Q', decimals: 2 }),
    bandwidth: f.number({ label: 'Approximate bandwidth', unit: 'MHz', help: 'Frequency ÷ Q.' }),
    virtual: f.optional(f.number({ label: 'Virtual resistance', unit: 'Ω', decimals: 2 })),
    parts: f.table({
      label: 'Parts from source to load',
      columns: {
        place: f.text({ label: 'Position' }),
        kind: f.text({ label: 'Part' }),
        x: f.number({ label: 'Reactance', unit: 'Ω', decimals: 2 }),
        nh: f.optional(f.number({ label: 'Inductance', unit: 'nH', decimals: 2 })),
        pf: f.optional(f.number({ label: 'Capacitance', unit: 'pF', decimals: 2 })),
      },
    }),
  },
  compute: ({ type, freq, source, load, q, response }) => {
    const w = 2 * Math.PI * freq * 1e6;
    const hi = Math.max(source, load);
    const lo = Math.min(source, load);
    const qMin = Math.sqrt(hi / lo - 1);
    const part = (place: string, x: number, isSeries: boolean) => {
      const ind = isSeries === (response === 'low');
      const v = ind ? x / w : 1 / (w * x);
      return {
        text: `${si(v, ind ? 'H' : 'F')} ${ind ? 'inductor' : 'capacitor'}`,
        row: {
          place,
          kind: ind ? 'Inductor' : 'Capacitor',
          x,
          nh: ind ? v * 1e9 : null,
          pf: ind ? null : v * 1e12,
        },
      };
    };
    let xs: number;
    let xin: number | null = null;
    let xout: number | null = null;
    let virtual: number | null = null;
    let Q = qMin;
    if (type === 'l') {
      check(qMin > 0.01, 'The resistances are already matched.', 'load');
      xs = qMin * lo;
      if (source > load) xin = hi / qMin;
      else xout = hi / qMin;
    } else {
      check(q > qMin + 1e-6, `Choose a Q above ${qMin.toFixed(2)} for these resistances.`, 'q');
      Q = q;
      virtual = hi / (q * q + 1);
      const qa = Math.sqrt(source / virtual - 1);
      const qb = Math.sqrt(load / virtual - 1);
      xs = (qa + qb) * virtual;
      xin = source / qa;
      xout = load / qb;
    }
    const a = xin === null ? null : part('Shunt at source', xin, false);
    const s = part('Series', xs, true);
    const b = xout === null ? null : part('Shunt at load', xout, false);
    return {
      series: s.text,
      shuntIn: a?.text ?? null,
      shuntOut: b?.text ?? null,
      qUsed: Q,
      bandwidth: freq / Q,
      virtual,
      parts: [a, s, b].flatMap((p) => (p ? [p.row] : [])),
    };
  },
  examples: [
    {
      title: 'L match, 50 Ω to 200 Ω at 14 MHz',
      inputs: { freq: 14, load: 200 },
      outputs: {
        qUsed: 1.732050808,
        shuntIn: null,
        parts: [
          { x: 86.60254038, nh: 984.5158847 },
          { x: 115.4700538, pf: 98.4515885 },
        ],
      },
    },
    {
      title: 'High-pass L match down to 12.5 Ω',
      inputs: { freq: 7.1, load: 12.5, response: 'high' },
      outputs: {
        parts: [
          { kind: 'Inductor', x: 28.86751346 },
          { kind: 'Capacitor', x: 21.65063509 },
        ],
      },
    },
    {
      title: 'Steer’s pi network example',
      inputs: { type: 'pi', freq: 900, load: 500, q: 10 },
      outputs: { virtual: 4.95, parts: [{ x: 16.57 }, { x: 64.44 }, { x: 50 }] },
      tolerance: 0.01,
    },
    {
      title: 'Pi network, 50 Ω to 200 Ω',
      inputs: { type: 'pi', freq: 3.6, load: 200, q: 5 },
      outputs: { parts: [{ x: 21.32007164 }, { x: 56.50159908 }, { x: 40 }] },
    },
  ],
  refusals: [{ inputs: { type: 'pi', freq: 10, load: 5000, q: 5 }, message: 'Choose a Q' }],
});
