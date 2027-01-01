import { check, defineFormula, f, formatNumber } from 'formulast';
import { given } from '../_shared/parts';

export default defineFormula({
  title: 'Transformer turns ratio',
  summary:
    'Relates a transformer’s voltages, turns, currents, and impedance through its turns ratio.',
  about:
    'In an ideal transformer, voltage scales with the number of turns, current scales the opposite way, and impedance scales with the square of the ratio. Add a load to see the currents on both sides and the impedance the primary sees. Real transformers lose a few percent to winding resistance and core losses, so the secondary sags a little under load.',
  tags: [
    'transformer',
    'turns ratio',
    'step down',
    'step up',
    'winding',
    'impedance matching',
    'electrical',
    'how many turns do i need',
  ],
  equation: 'a = Np ÷ Ns = Vp ÷ Vs = Is ÷ Ip\nZp = a² × Zs',
  inputs: {
    primary: f.number({ label: 'Primary voltage', unit: 'V', min: 0.01, max: 1e6 }),
    secondary: given(
      'Secondary voltage',
      'V',
      0.01,
      1e6,
      'Leave blank to find it from both turn counts.',
    ),
    primaryTurns: f.optional(f.integer({ label: 'Primary turns', min: 1, max: 1e6 })),
    secondaryTurns: f.optional(
      f.integer({
        label: 'Secondary turns',
        min: 1,
        max: 1e6,
        help: 'Used only when secondary voltage is blank.',
      }),
    ),
    load: given('Secondary load current', 'A', 0.0001, 1e6),
  },
  outputs: {
    ratio: f.text({ label: 'Turns ratio (primary : secondary)' }),
    a: f.number({ label: 'Ratio as a number' }),
    kind: f.text({ label: 'Type' }),
    output: f.number({ label: 'Secondary voltage', unit: 'V' }),
    turns: f.optional(f.number({ label: 'Secondary turns', decimals: 1 })),
    primaryCurrent: f.optional(f.number({ label: 'Primary current', unit: 'A' })),
    va: f.optional(f.number({ label: 'Apparent power', unit: 'VA' })),
    reflected: f.optional(f.number({ label: 'Impedance seen at primary', unit: 'Ω' })),
  },
  compute: ({ primary, secondary, primaryTurns, secondaryTurns, load }) => {
    let output = secondary;
    if (output === null) {
      check(
        primaryTurns !== null && secondaryTurns !== null,
        'Enter the secondary voltage, or both turn counts.',
        'secondary',
      );
      output = (primary * secondaryTurns) / primaryTurns;
    }
    const a = primary / output;
    const n = (x: number) => formatNumber(Number(x.toPrecision(4)));
    return {
      ratio: a >= 1 ? `${n(a)} : 1` : `1 : ${n(1 / a)}`,
      a,
      kind: Math.abs(a - 1) < 1e-9 ? 'Isolation' : a > 1 ? 'Step-down' : 'Step-up',
      output,
      turns: primaryTurns === null ? null : secondary === null ? secondaryTurns : primaryTurns / a,
      primaryCurrent: load === null ? null : load / a,
      va: load === null ? null : load * output,
      reflected: load === null ? null : (a * a * output) / load,
    };
  },
  examples: [
    {
      title: '230 V to 12 V',
      inputs: { primary: 230, secondary: 12, primaryTurns: 1150, load: 2 },
      outputs: {
        a: 19.1666667,
        turns: 60,
        primaryCurrent: 0.104347826,
        va: 24,
        reflected: 2204.16667,
        kind: 'Step-down',
      },
    },
    {
      title: 'Step-up from turn counts',
      inputs: { primary: 120, primaryTurns: 200, secondaryTurns: 400 },
      outputs: { output: 240, ratio: '1 : 2', kind: 'Step-up' },
    },
  ],
  refusals: [{ inputs: { primary: 120 }, message: 'turn counts' }],
});
