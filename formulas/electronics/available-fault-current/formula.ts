import { check, defineFormula, f } from 'formulast';
import { AWG_SIZES, M_PER_FT, METAL_OPTIONS, METRIC_SIZES, resistivity } from '../_shared/circuits';

const SIZES = [...AWG_SIZES, ...METRIC_SIZES];
const AREA: Record<string, number> = Object.fromEntries(SIZES.map((s) => [s.key, s.area]));

export default defineFormula({
  title: 'Available fault current',
  summary:
    'Estimates short-circuit current at a transformer secondary and along the cable runs after it.',
  about:
    'Uses the point-to-point method from Eaton Bussmann to find the bolted, symmetrical RMS fault current that breakers and panels must withstand. With no utility figure the supply is taken as unlimited, which gives the highest result. Cable runs are listed in order from the transformer. Without an entered impedance, a run uses the conductor’s DC resistance at 20 °C and ignores reactance, which overstates current at the end of large cables. Motor contribution is added at every point. Line-to-neutral faults on center-tapped transformers start 1.5 times higher. The method is approximate and isn’t a substitute for a full short-circuit or arc-flash study.',
  tags: [
    'fault current',
    'short circuit current',
    'point to point method',
    'available fault current',
    'interrupting rating',
    'aic',
    'transformer impedance',
    'bussmann',
    'how to find fault current',
  ],
  equation:
    'I fl = kVA × 1000 ÷ (√3 × V) (÷ V for single phase)\nI sc = I fl × 100 ÷ %Z\nwith utility: 1/I sc = %Z ÷ (100 I fl) + 1/I utility\nf = k × Z run × I ÷ (n × V), k = √3 or 2\nI end = I ÷ (1 + f)\nmotors add 4 × their full-load current',
  sources: [
    {
      title: 'Eaton Bussmann, Short Circuit Current Calculations (point-to-point method)',
      url: 'https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/fuses/solution-center/bus-ele-tech-lib-short-circuit-current-calculations.pdf',
    },
    { title: 'NBS Handbook 100, Copper Wire Tables (1966)' },
  ],
  caution:
    'A rough estimate for planning. Equipment ratings, arc-flash labels, and code compliance need a short-circuit study by a qualified engineer using utility data.',
  inputs: {
    system: f.choice({
      label: 'System and fault',
      default: 'three',
      options: {
        three: 'Three phase',
        single: 'Single phase, line to line',
        neutral: 'Single phase center tap, line to neutral',
      },
    }),
    kva: f.number({ label: 'Transformer rating', unit: 'kVA', min: 1, max: 100000 }),
    voltage: f.number({
      label: 'Secondary voltage',
      unit: 'V',
      min: 50,
      max: 50000,
      help: 'Line to line. Enter 240 for a 120/240 V transformer.',
    }),
    impedance: f.percent({
      label: 'Transformer impedance',
      min: 0.5,
      max: 30,
      step: 0.1,
      help: 'The %Z on the nameplate.',
    }),
    units: f.choice({
      label: 'Units for cable runs',
      default: 'ft',
      options: { ft: 'Feet', m: 'Meters' },
    }),
    runs: f.table({
      label: 'Cable runs downstream',
      max: 10,
      default: [],
      columns: {
        length: f.number({
          label: 'One-way length',
          unit: 'ft',
          min: 0.1,
          max: 50000,
          follows: { units: { m: { unit: 'm' } } },
        }),
        size: f.choice({
          label: 'Conductor',
          options: {
            ...Object.fromEntries(SIZES.map((s) => [s.key, s.name])),
            given: 'Use entered impedance',
          } as Record<string, string>,
        }),
        sets: f.integer({ label: 'Parallel sets', min: 1, max: 20, default: 1 }),
        z: f.optional(
          f.number({
            label: 'Impedance',
            unit: 'Ω/1000 ft',
            min: 0.001,
            max: 100,
            follows: { units: { m: { unit: 'Ω/km' } } },
            help: 'Per conductor. Replaces the estimate for the chosen size.',
          }),
        ),
      },
    }),
    metal: f.choice({ label: 'Conductor metal', default: 'copper', options: METAL_OPTIONS }),
    motors: f.number({
      label: 'Total motor full-load current',
      unit: 'A',
      min: 0,
      max: 100000,
      default: 0,
    }),
    utility: f.optional(
      f.number({
        label: 'Utility fault level',
        unit: 'MVA',
        min: 0.1,
        max: 1e6,
        advanced: true,
        help: 'Short-circuit power available at the primary. Blank means unlimited.',
      }),
    ),
    tolerance: f.percent({
      label: 'Impedance reduction for tolerance',
      min: 0,
      max: 30,
      default: 0,
      advanced: true,
      help: 'UL 1561 transformers of 25 kVA and up may be 10% under nameplate impedance. Enter 10 for the worst case.',
    }),
    motorFactor: f.number({
      label: 'Motor contribution multiple',
      unit: '×',
      min: 0,
      max: 10,
      default: 4,
      advanced: true,
    }),
  },
  outputs: {
    fault: f.number({ label: 'Fault current at the end', unit: 'A', decimals: 0 }),
    source: f.number({ label: 'Fault current at the transformer', unit: 'A', decimals: 0 }),
    fullLoad: f.number({ label: 'Transformer full-load current', unit: 'A', decimals: 1 }),
    contribution: f.optional(
      f.number({ label: 'Included motor contribution', unit: 'A', decimals: 0 }),
    ),
    points: f.table({
      label: 'Along the way',
      columns: {
        distance: f.number({
          label: 'Distance',
          unit: 'ft',
          follows: { units: { m: { unit: 'm' } } },
        }),
        factor: f.number({ label: 'f factor', decimals: 4 }),
        multiplier: f.number({ label: 'Multiplier M', decimals: 4 }),
        amps: f.number({ label: 'Fault current', unit: 'A', decimals: 0 }),
      },
    }),
  },
  compute: (x) => {
    const three = x.system === 'three';
    const fla = (x.kva * 1000) / (x.voltage * (three ? Math.sqrt(3) : 1));
    const zpu = (x.impedance / 100) * (1 - x.tolerance / 100);
    const supply = x.utility === null ? 0 : x.kva / (x.utility * 1000);
    let i = fla / (zpu + supply);
    let v = x.voltage;
    if (x.system === 'neutral') {
      i *= 1.5;
      v /= 2;
    }
    const k = three ? Math.sqrt(3) : 2;
    const extra = x.motors * x.motorFactor;
    const source = i + extra;
    const perUnit = x.units === 'ft' ? M_PER_FT : 1;
    let distance = 0;
    const points = x.runs.map((r) => {
      check(
        r.z !== null || r.size !== 'given',
        'Choose a conductor size or enter an impedance for each run.',
        'runs',
      );
      const ohms =
        r.z !== null
          ? (r.z * r.length) / 1000
          : (resistivity(x.metal, 20) * r.length * perUnit) / AREA[r.size];
      const factor = (k * ohms * i) / (r.sets * v);
      const multiplier = 1 / (1 + factor);
      i *= multiplier;
      distance += r.length;
      return { distance, factor, multiplier, amps: i + extra };
    });
    return {
      fault: i + extra,
      source,
      fullLoad: fla,
      contribution: extra > 0 ? extra : null,
      points,
    };
  },
  examples: [
    {
      title: 'Bussmann 1500 kVA example',
      inputs: {
        kva: 1500,
        voltage: 480,
        impedance: 3.5,
        runs: [
          { length: 25, size: 'kcmil500', sets: 6, z: 0.0450755 },
          { length: 50, size: 'kcmil500', z: 0.0450755 },
        ],
        motors: 1804,
      },
      outputs: { fullLoad: 1804, fault: 42661, points: [{ amps: 57019 }, { amps: 42661 }] },
      tolerance: 15,
    },
    {
      title: '75 kVA single phase, line to line',
      inputs: {
        system: 'single',
        kva: 75,
        voltage: 240,
        impedance: 1.4,
        runs: [{ length: 25, size: 'given', z: 0.0450755 }],
      },
      outputs: { source: 22322, fault: 18453 },
      tolerance: 2,
    },
    {
      title: '75 kVA single phase, line to neutral',
      inputs: {
        system: 'neutral',
        kva: 75,
        voltage: 240,
        impedance: 1.4,
        runs: [{ length: 25, size: 'given', z: 0.0450755 }],
      },
      outputs: { source: 33483, fault: 20555 },
      tolerance: 2,
    },
    {
      title: '1000 kVA at 400 V with a utility limit',
      inputs: {
        kva: 1000,
        voltage: 400,
        impedance: 6,
        utility: 500,
        units: 'm',
        runs: [{ length: 50, size: 'mm95' }],
      },
      outputs: { fullLoad: 1443.37567, source: 23280.2528, fault: 12158.3195 },
    },
    {
      title: 'Bussmann 225 kVA with a limited supply',
      inputs: { kva: 225, voltage: 208, impedance: 1.2, utility: 24.9906 },
      outputs: { fault: 29731 },
      tolerance: 10,
    },
  ],
  refusals: [
    {
      inputs: { kva: 100, voltage: 480, impedance: 4, runs: [{ length: 10, size: 'given' }] },
      message: 'impedance for each run',
    },
  ],
});
