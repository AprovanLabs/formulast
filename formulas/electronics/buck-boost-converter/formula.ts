import { check, defineFormula, f } from 'formulast';
import { atLeastE } from '../_shared/circuits';

export default defineFormula({
  title: 'Buck and boost converter',
  summary:
    'Sizes the duty cycle, inductor, and output capacitor for a step-down or step-up regulator.',
  about:
    'Follows Texas Instruments’ power-stage notes for converters in continuous conduction. Use the highest input voltage for a buck and the lowest for a boost, since those give the largest switch current. The inductor is sized so that its ripple, at the efficiency-adjusted duty cycle, meets your target; TI’s quicker sizing estimate ignores efficiency and comes out a little smaller. The capacitance covers steady ripple only. Sudden load steps and the regulator’s own stability needs usually call for more, and ceramic parts lose capacitance under bias. Prefer the values in your regulator’s datasheet.',
  tags: [
    'buck converter',
    'boost converter',
    'dc-dc converter',
    'switching regulator',
    'step down',
    'step up',
    'inductor selection',
    'duty cycle',
    'smps',
    'what inductor for a buck',
  ],
  equation:
    'buck: D = Vout ÷ (Vin × η); ΔI = (Vin − Vout) D ÷ (f L)\n  I peak = Iout + ΔI/2; I diode = Iout (1 − D); C = ΔI ÷ (8 f ΔV); ΔV esr = ESR × ΔI\n  C step = Iout² L ÷ (2 Vout ΔV step)\nboost: D = 1 − Vin η ÷ Vout; ΔI = Vin D ÷ (f L)\n  I peak = Iout ÷ (1 − D) + ΔI/2; I diode = Iout; C = Iout D ÷ (f ΔV); ΔV esr = ESR × I peak\nR top = R bottom × (Vout ÷ Vfb − 1)',
  sources: [
    {
      title: 'Texas Instruments SLVA477, Basic Calculation of a Buck Converter’s Power Stage',
      url: 'https://www.ti.com/lit/an/slva477b/slva477b.pdf',
    },
    {
      title: 'Texas Instruments SLVA372, Basic Calculation of a Boost Converter’s Power Stage',
      url: 'https://www.ti.com/lit/an/slva372c/slva372c.pdf',
    },
  ],
  inputs: {
    topology: f.choice({
      label: 'Converter',
      default: 'buck',
      options: { buck: 'Buck (step down)', boost: 'Boost (step up)' },
    }),
    vin: f.number({
      label: 'Highest input voltage',
      unit: 'V',
      min: 0.5,
      max: 1000,
      follows: { topology: { boost: { label: 'Lowest input voltage' } } },
    }),
    vout: f.number({ label: 'Output voltage', unit: 'V', min: 0.5, max: 1000 }),
    iout: f.number({ label: 'Maximum output current', unit: 'A', min: 0.001, max: 500 }),
    frequency: f.number({
      label: 'Switching frequency',
      unit: 'kHz',
      min: 5,
      max: 20000,
      default: 500,
      help: 'Use the lowest value in the datasheet’s range.',
    }),
    ripple: f.percent({
      label: 'Target inductor ripple',
      min: 5,
      max: 100,
      default: 30,
      help: 'Peak-to-peak ripple as a share of average inductor current. 20–40% is typical.',
    }),
    vripple: f.number({
      label: 'Allowed output ripple',
      unit: 'mV',
      min: 0.1,
      max: 10000,
      default: 50,
    }),
    inductor: f.optional(
      f.number({
        label: 'Inductor you have',
        unit: 'µH',
        min: 0.05,
        max: 1e5,
        help: 'Optional. Checks this value in place of sizing one.',
      }),
    ),
    efficiency: f.percent({
      label: 'Efficiency',
      min: 40,
      max: 100,
      default: 90,
      follows: { topology: { boost: { default: 80 } } },
    }),
    esr: f.number({
      label: 'Output capacitor ESR',
      unit: 'mΩ',
      min: 0,
      max: 10000,
      default: 0,
      advanced: true,
    }),
    feedback: f.optional(
      f.number({
        label: 'Feedback reference voltage',
        unit: 'V',
        min: 0.1,
        max: 100,
        advanced: true,
        help: 'Optional. Sizes the feedback divider.',
      }),
    ),
    bottom: f.number({
      label: 'Lower feedback resistor',
      unit: 'kΩ',
      min: 0.1,
      max: 10000,
      default: 10,
      advanced: true,
    }),
    diodeDrop: f.optional(
      f.number({
        label: 'Diode forward voltage',
        unit: 'V',
        min: 0,
        max: 5,
        advanced: true,
        help: 'Optional, for converters with a rectifier diode.',
      }),
    ),
    overshoot: f.optional(
      f.number({
        label: 'Allowed overshoot when load drops',
        unit: 'mV',
        min: 1,
        max: 20000,
        advanced: true,
        when: { topology: 'buck' },
        help: 'Optional. Sizes capacitance for the full load switching off at once.',
      }),
    ),
  },
  outputs: {
    inductance: f.number({ label: 'Inductance', unit: 'µH' }),
    standard: f.optional(f.number({ label: 'Next E12 value up', unit: 'µH' })),
    duty: f.percent({ label: 'Duty cycle', decimals: 1 }),
    deltaI: f.number({ label: 'Inductor ripple current', unit: 'A' }),
    peak: f.number({ label: 'Peak switch current', unit: 'A' }),
    capacitance: f.number({ label: 'Minimum output capacitance', unit: 'µF' }),
    loadStep: f.optional(f.number({ label: 'Capacitance for the load step', unit: 'µF' })),
    esrRipple: f.optional(f.number({ label: 'Extra ripple from ESR', unit: 'mV' })),
    diode: f.number({ label: 'Average rectifier current', unit: 'A' }),
    diodeLoss: f.optional(f.number({ label: 'Diode loss', unit: 'W' })),
    iin: f.number({ label: 'Average input current', unit: 'A' }),
    loss: f.number({ label: 'Power lost in the converter', unit: 'W' }),
    top: f.optional(f.number({ label: 'Upper feedback resistor', unit: 'kΩ' })),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (x) => {
    const buck = x.topology === 'buck';
    const eta = x.efficiency / 100;
    const hz = x.frequency * 1000;
    if (buck) {
      check(x.vout < x.vin, 'A buck converter needs an output below its input.', 'vout');
      check(
        x.vout < x.vin * eta,
        'The input is too close to the output at this efficiency. Raise the input or the efficiency.',
        'vin',
      );
    } else check(x.vout > x.vin, 'A boost converter needs an output above its input.', 'vout');
    if (x.feedback !== null)
      check(
        x.feedback < x.vout,
        'The feedback reference must be below the output voltage.',
        'feedback',
      );

    const d = buck ? x.vout / (x.vin * eta) : 1 - (x.vin * eta) / x.vout;
    const avg = buck ? x.iout : x.iout / (1 - d);
    const voltSeconds = ((buck ? x.vin - x.vout : x.vin) * d) / hz;
    const l = x.inductor === null ? voltSeconds / ((avg * x.ripple) / 100) : x.inductor * 1e-6;
    const di = voltSeconds / l;
    const peak = avg + di / 2;
    const dv = x.vripple / 1000;
    const c = buck ? di / (8 * hz * dv) : (x.iout * d) / (hz * dv);
    const diode = buck ? x.iout * (1 - d) : x.iout;
    const pout = x.vout * x.iout;
    return {
      inductance: l * 1e6,
      standard: x.inductor === null ? atLeastE('e12', l * 1e6) : null,
      duty: d * 100,
      deltaI: di,
      peak,
      capacitance: c * 1e6,
      loadStep:
        x.overshoot === null
          ? null
          : ((x.iout * x.iout * l) / (2 * x.vout * (x.overshoot / 1000))) * 1e6,
      esrRipple: x.esr > 0 ? x.esr * (buck ? di : peak) : null,
      diode,
      diodeLoss: x.diodeDrop === null ? null : diode * x.diodeDrop,
      iin: pout / (x.vin * eta),
      loss: pout / eta - pout,
      top: x.feedback === null ? null : x.bottom * (x.vout / x.feedback - 1),
      note:
        di > 2 * avg
          ? 'Ripple is over twice the average current, so the converter leaves continuous conduction and these figures no longer hold. Use a larger inductor.'
          : d > 0.9 || d < 0.1
            ? 'This duty cycle is extreme. Check the regulator’s minimum on and off times.'
            : null,
    };
  },
  examples: [
    {
      title: '12 V to 5 V buck at 2 A',
      inputs: { vin: 12, vout: 5, iout: 2, esr: 10, feedback: 0.8, diodeDrop: 0.5, overshoot: 250 },
      outputs: {
        inductance: 10.8024691,
        standard: 12,
        duty: 46.2962963,
        deltaI: 0.6,
        peak: 2.3,
        capacitance: 3,
        esrRipple: 6,
        diode: 1.07407407,
        iin: 0.925925926,
        top: 52.5,
        loadStep: 17.2839506,
      },
    },
    {
      title: '3.3 V to 12 V boost',
      inputs: {
        topology: 'boost',
        vin: 3.3,
        vout: 12,
        iout: 0.5,
        frequency: 1000,
        vripple: 100,
        esr: 20,
      },
      outputs: {
        inductance: 3.7752,
        duty: 78,
        deltaI: 0.681818182,
        peak: 2.61363636,
        capacitance: 3.9,
        esrRipple: 52.2727273,
        diode: 0.5,
      },
    },
    {
      title: 'Checking a 22 µH inductor',
      inputs: { vin: 24, vout: 12, iout: 3, frequency: 300, inductor: 22 },
      outputs: {
        standard: null,
        deltaI: 1.01010101,
        peak: 3.50505051,
        capacitance: 8.41750842,
      },
    },
  ],
  refusals: [
    { inputs: { vin: 5, vout: 12, iout: 1 }, message: 'below its input' },
    { inputs: { topology: 'boost', vin: 12, vout: 5, iout: 1 }, message: 'above its input' },
  ],
});
