import { check, defineFormula, f, formatNumber, solve } from 'formulast';

const ETA = 376.730313668;
const C = 299792458;
const mil = { units: { mil: { unit: 'mil' } } };

function air(u: number) {
  const fu = 6 + (2 * Math.PI - 6) * Math.exp(-((30.666 / u) ** 0.7528));
  return (ETA / (2 * Math.PI)) * Math.log(fu / u + Math.sqrt(1 + 4 / (u * u)));
}

/** Hammerstad and Jensen, with all lengths divided by the substrate height. */
function line(u: number, t: number, er: number) {
  const du1 =
    t > 0
      ? (t / Math.PI) * Math.log(1 + (4 * Math.E * Math.tanh(Math.sqrt(6.517 * u)) ** 2) / t)
      : 0;
  const ur = u + (du1 * (1 + 1 / Math.cosh(Math.sqrt(er - 1)))) / 2;
  const u4 = ur ** 4;
  const a =
    1 + Math.log((u4 + (ur / 52) ** 2) / (u4 + 0.432)) / 49 + Math.log(1 + (ur / 18.1) ** 3) / 18.7;
  const b = 0.564 * ((er - 0.9) / (er + 3)) ** 0.053;
  const e = (er + 1) / 2 + ((er - 1) / 2) * (1 + 10 / ur) ** (-a * b);
  const zr = air(ur);
  return { z: zr / Math.sqrt(e), e: e * (air(u + du1) / zr) ** 2 };
}

export default defineFormula({
  title: 'Microstrip impedance',
  summary:
    'Finds the characteristic impedance of an outer-layer PCB trace, or the width that gives a target impedance.',
  about:
    'A microstrip is a trace on the outer layer of a board over a solid ground plane. This uses the quasi-static model of Hammerstad and Jensen, including copper thickness, which is accurate to a fraction of a percent for widths from 0.01 to 100 times the dielectric height. It assumes a single isolated trace in air. Solder mask, nearby copper pours, and a second trace in a differential pair all lower the impedance, and FR-4 varies from about 4.0 to 4.7 between laminates. At many gigahertz, especially on thick boards, dispersion raises the effective permittivity. Confirm critical designs with your board maker’s stackup.',
  tags: [
    'microstrip',
    'controlled impedance',
    'pcb impedance',
    '50 ohm trace',
    'characteristic impedance',
    'transmission line',
    'hammerstad jensen',
    'effective dielectric constant',
    'what trace width for 50 ohms',
  ],
  equation:
    'u = W ÷ h\nZ air = (η₀ ÷ 2π) ln(F/u + √(1 + 4/u²)), F = 6 + (2π − 6) exp(−(30.666/u)^0.7528)\nε eff = (εr + 1)/2 + (εr − 1)/2 × (1 + 10/u)^(−ab)\nZ₀ = Z air ÷ √ε eff\nΔu₁ = (t/hπ) ln(1 + 4e (h/t) tanh²√(6.517u)); Δur = ½ (1 + sech √(εr − 1)) Δu₁\ndelay = √ε eff ÷ c',
  sources: [
    {
      title:
        'Hammerstad and Jensen, Accurate Models for Microstrip Computer-Aided Design, IEEE MTT-S Digest, 1980',
    },
    {
      title: 'Qucs Technical Papers, Single microstrip line',
      url: 'https://qucs.sourceforge.net/tech/node75.html',
    },
  ],
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'width',
      options: { width: 'Width for an impedance', impedance: 'Impedance of a width' },
    }),
    units: f.choice({
      label: 'Units',
      default: 'mm',
      options: { mm: 'Millimeters', mil: 'Mils' },
    }),
    target: f.number({
      label: 'Target impedance',
      unit: 'Ω',
      min: 5,
      max: 300,
      default: 50,
      when: { find: 'width' },
    }),
    width: f.optional(
      f.number({
        label: 'Trace width',
        unit: 'mm',
        min: 0.001,
        max: 10000,
        when: { find: 'impedance' },
        follows: mil,
      }),
    ),
    height: f.number({
      label: 'Dielectric height',
      unit: 'mm',
      min: 0.01,
      max: 100,
      follows: { units: { mil: { unit: 'mil', min: 0.5, max: 4000 } } },
      help: 'Distance from the trace down to the ground plane.',
    }),
    er: f.number({
      label: 'Dielectric constant (εr)',
      min: 1,
      max: 128,
      step: 0.1,
      default: 4.4,
      help: 'About 4.4 for FR-4, 3.66 for RO4350B, 9.8 for alumina.',
    }),
    thickness: f.number({
      label: 'Copper thickness',
      unit: 'mm',
      min: 0,
      max: 2,
      step: 0.005,
      default: 0.035,
      follows: { units: { mil: { unit: 'mil', max: 80, step: 0.1, default: 1.4 } } },
      help: '1 oz copper is 0.035 mm or 1.4 mil.',
    }),
    frequency: f.optional(
      f.number({
        label: 'Frequency',
        unit: 'GHz',
        min: 0.001,
        max: 300,
        help: 'Optional. Shows the wavelength along the trace.',
      }),
    ),
  },
  outputs: {
    traceWidth: f.number({ label: 'Trace width', unit: 'mm', decimals: 3, follows: mil }),
    impedance: f.number({ label: 'Characteristic impedance', unit: 'Ω', decimals: 2 }),
    effective: f.number({ label: 'Effective dielectric constant', decimals: 3 }),
    ratio: f.number({ label: 'Width to height ratio', decimals: 3 }),
    delay: f.number({
      label: 'Propagation delay',
      unit: 'ps/mm',
      decimals: 2,
      follows: { units: { mil: { unit: 'ps/in' } } },
    }),
    inductance: f.number({
      label: 'Inductance per length',
      unit: 'nH/mm',
      decimals: 3,
      follows: { units: { mil: { unit: 'nH/in' } } },
    }),
    capacitance: f.number({
      label: 'Capacitance per length',
      unit: 'pF/mm',
      decimals: 4,
      follows: { units: { mil: { unit: 'pF/in' } } },
    }),
    wavelength: f.optional(
      f.number({ label: 'Guided wavelength', unit: 'mm', decimals: 2, follows: mil }),
    ),
    quarter: f.optional(
      f.number({ label: 'Quarter wavelength', unit: 'mm', decimals: 2, follows: mil }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
  },
  headline: { find: { impedance: 'impedance' } },
  compute: ({ find, units, target, width, height, er, thickness, frequency }) => {
    const t = thickness / height;
    check(
      t <= 1,
      'The copper is thicker than the dielectric, which this model doesn’t cover.',
      'thickness',
    );
    let u: number;
    if (find === 'width') {
      const lo = Math.log(0.01);
      const hi = Math.log(100);
      const root = solve((s) => line(Math.exp(s), t, er).z - target, lo, hi);
      check(
        root !== null,
        `This stackup reaches only ${formatNumber(line(100, t, er).z, { decimals: 0 })} to ${formatNumber(line(0.01, t, er).z, { decimals: 0 })} Ω within the model’s range.`,
        'target',
      );
      u = Math.exp(root);
    } else {
      check(width !== null, 'Enter the trace width.', 'width');
      u = width / height;
      check(
        u >= 0.01 && u <= 100,
        'The width must be between 0.01 and 100 times the dielectric height.',
        'width',
      );
    }
    const { z, e } = line(u, t, er);
    const meters = units === 'mil' ? 0.0254 : 0.001;
    const seconds = (Math.sqrt(e) / C) * meters;
    const perUnit = units === 'mil' ? 2.54e-5 : 0.001;
    const wavelength = frequency === null ? null : C / (frequency * 1e9) / Math.sqrt(e) / perUnit;
    let note: string | null = null;
    if (t > u / 2) note = 'The copper is thick for this width, so expect less accuracy.';
    else if (frequency !== null && (frequency * 1e9 * height * perUnit * Math.sqrt(er)) / C > 0.05)
      note = 'The dielectric is thick at this frequency, so dispersion will shift the result.';
    return {
      traceWidth: u * height,
      impedance: z,
      effective: e,
      ratio: u,
      delay: seconds * 1e12,
      inductance: z * seconds * 1e9,
      capacitance: (seconds / z) * 1e12,
      wavelength,
      quarter: wavelength === null ? null : wavelength / 4,
      note,
    };
  },
  examples: [
    {
      title: '50 Ω on 1.6 mm FR-4',
      inputs: { height: 1.6 },
      outputs: { traceWidth: 3.01686039, impedance: 50, effective: 3.30247324 },
    },
    {
      title: '50 Ω on RO4350B at 2.4 GHz',
      inputs: { height: 0.508, er: 3.66, frequency: 2.4 },
      outputs: { traceWidth: 1.0734, effective: 2.806, quarter: 18.64 },
      tolerance: 0.005,
    },
    {
      title: '0.35 mm trace on a four-layer board',
      inputs: { find: 'impedance', width: 0.35, height: 0.2, er: 4.2 },
      outputs: { impedance: 51.2306754, effective: 3.0533063, delay: 5.82860311 },
    },
    {
      title: '50 Ω on 25 mil alumina',
      inputs: { units: 'mil', height: 25, er: 9.8 },
      outputs: { traceWidth: 22.9878481, effective: 6.31943482 },
    },
    {
      title: 'Infinitely thin 100 mil trace',
      inputs: { find: 'impedance', units: 'mil', width: 100, height: 62, er: 4.5, thickness: 0 },
      outputs: { impedance: 54.708228, effective: 3.35050892 },
    },
  ],
  refusals: [
    { inputs: { find: 'impedance', width: 50, height: 0.1 }, message: '0.01 and 100' },
    { inputs: { target: 300, height: 1 }, message: 'reaches only' },
  ],
});
