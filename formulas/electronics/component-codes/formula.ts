import { check, defineFormula, f, formatNumber, refuse } from 'formulast';
import { eng, MANTISSAS } from '../_shared/circuits';

const E96 = MANTISSAS.e96.map((m) => Math.round(m * 100));
const EIA: Record<string, number> = { Z: -3, Y: -2, S: -2, X: -1, A: 0, B: 1, C: 2, D: 3, E: 4 };
const RKM: Record<string, number> = { L: -3, R: 0, K: 3, M: 6, G: 9 };
// Capacitance multipliers relative to one picofarad.
const CAP_RKM: Record<string, number> = { R: 0, P: 0, N: 3, U: 6 };

const TOL: Record<string, [number, number]> = {
  B: [0.1, 0.1],
  C: [0.25, 0.25],
  D: [0.5, 0.5],
  F: [1, 1],
  G: [2, 2],
  J: [5, 5],
  K: [10, 10],
  M: [20, 20],
  Q: [10, 30],
  S: [20, 50],
  T: [10, 50],
  Z: [20, 80],
};
const TOL_LETTERS = Object.keys(TOL).join('');

const scaled = (digits: string, exp: number) => Number(`${digits}e${exp}`);
const clean = (v: number) => Number(v.toPrecision(10));
const bad = (message: string): never => refuse(message, 'code');

interface Decoded {
  value: number;
  scheme: string;
  reading: string;
  tol?: string;
}

function point(code: string, table: Record<string, number>): Decoded | null {
  const m = new RegExp(`^(\\d{0,4})([${Object.keys(table).join('')}])(\\d{0,4})$`).exec(code);
  if (!m || !(m[1] || m[3])) return null;
  const digits = `${m[1] || '0'}.${m[3] || '0'}`;
  return {
    value: scaled(digits, table[m[2]]),
    scheme: 'Letter as decimal point',
    reading: `${digits} × 10^${table[m[2]]}`,
  };
}

function resistor(code: string): Decoded {
  if (/^0{1,4}$/.test(code)) return { value: 0, scheme: 'Zero-ohm jumper', reading: '0 Ω' };
  let m = /^(\d{2,3})(\d)$/.exec(code);
  if (m) {
    const four = m[1].length === 3;
    check(m[1][0] !== '0', 'Digit codes start with 1 to 9. Check the marking.', 'code');
    check(
      Number(m[2]) <= (four ? 6 : 7),
      'That multiplier digit is too large for a resistor. Check the marking.',
      'code',
    );
    return {
      value: scaled(m[1], Number(m[2])),
      scheme: four ? 'Four-digit code' : 'Three-digit code',
      reading: `${m[1]} × 10^${m[2]} Ω`,
    };
  }
  m = /^(\d{2})([A-Z])$/.exec(code);
  if (m) {
    const n = Number(m[1]);
    const letter = m[2];
    const inRange = n >= 1 && n <= 96;
    if (inRange && letter === 'R')
      bad(
        `${code} can mean ${n} Ω, or ${clean(E96[n - 1] / 10)} Ω in the EIA-96 code. Measure the part or check its datasheet.`,
      );
    if (letter === 'H')
      bad(
        'Makers disagree on H in EIA-96 codes: some mean ×10 and others ×10^7. Measure the part.',
      );
    if (letter === 'F' || letter === 'G')
      bad(`Makers don’t agree on what ${letter} means after two digits. Check the datasheet.`);
    if (EIA[letter] !== undefined) {
      check(inRange, 'EIA-96 codes run from 01 to 96.', 'code');
      return {
        value: scaled(String(E96[n - 1]), EIA[letter]),
        scheme: 'EIA-96 code (1%)',
        reading: `${m[1]} → ${E96[n - 1]}, ${letter} → × 10^${EIA[letter]}`,
      };
    }
  }
  return point(code, RKM) ?? bad('Enter a resistor code such as 472, 1002, 4R7, 4K7, or 01C.');
}

function capacitor(raw: string): Decoded {
  const code = raw.replace(/[µμ]/g, 'U').toUpperCase();
  const micro = /^0?\.(\d{1,4})([A-Z]?)$/.exec(code);
  let d: Decoded | null = null;
  let tol = '';
  const m = new RegExp(`^([1-9]\\d?)(\\d)?([${TOL_LETTERS}]?)$`).exec(code);
  if (micro) {
    d = {
      value: scaled(`0.${micro[1]}`, 6),
      scheme: 'Decimal in microfarads',
      reading: `0.${micro[1]} µF`,
    };
    tol = micro[2];
  } else if (m) {
    tol = m[3];
    if (m[2] === undefined)
      d = { value: Number(m[1]), scheme: 'Plain picofarads', reading: `${m[1]} pF` };
    else {
      const z = Number(m[2]);
      const exp = z === 8 ? -2 : z === 9 ? -1 : z;
      d = {
        value: scaled(m[1], exp),
        scheme: 'Three-digit picofarad code',
        reading: `${m[1]} × 10^${exp} pF`,
      };
    }
  } else {
    const p = new RegExp(`^(\\d{0,4}[RPNU]\\d{0,4})([${TOL_LETTERS}]?)$`).exec(code);
    if (p) {
      d = point(p[1], CAP_RKM);
      tol = p[2];
      if (d) d.reading += ' pF';
    }
  }
  check(d, 'Enter a capacitor code such as 104, 473K, 47, 2R2, 4n7, or .01.', 'code');
  check(d.value > 0, 'That code gives zero capacitance. Check the marking.', 'code');
  if (tol) {
    check(TOL[tol], `The tolerance letter ${tol} isn’t one of the common ones.`, 'code');
    d.tol = tol;
  }
  return d;
}

/** Splits a value into `n` significant digits and a power of ten, or null if it needs more. */
function split(value: number, n: number): [number, number] | null {
  const [mant, e] = value.toExponential(n - 1).split('e');
  if (Math.abs(Number(`${mant}e${e}`) / value - 1) > 1e-9) return null;
  return [Number(mant.replace('.', '')), Number(e) - (n - 1)];
}

function withPoint(value: number, n: number, letter: string, scale: number) {
  const text = String(clean(value / scale));
  const [whole, frac = ''] = text.split('.');
  const head = whole === '0' ? '' : whole;
  return `${head}${letter}${frac.padEnd(Math.max(0, n - 1 - head.length), '0')}`;
}

function encodeResistor(v: number) {
  if (v === 0) return { three: '000', four: '0000', eia: null };
  const a = split(v, 2);
  const b = split(v, 3);
  let three: string | null = null;
  let four: string | null = null;
  if (a) {
    if (a[1] >= 0 && a[1] <= 7) three = `${a[0]}${a[1]}`;
    else if (v >= 0.1 && v < 10) three = withPoint(v, 3, 'R', 1);
  }
  if (b) {
    if (b[1] >= 0 && b[1] <= 6) four = `${b[0]}${b[1]}`;
    else if (v >= 0.01 && v < 100) four = withPoint(v, 4, 'R', 1);
  }
  const i = b ? E96.indexOf(b[0]) : -1;
  const letter = b ? 'ZYXABCDE'[b[1] + 3] : undefined;
  const eia = i >= 0 && letter ? `${String(i + 1).padStart(2, '0')}${letter}` : null;
  return { three, four, eia };
}

function encodeCapacitor(v: number) {
  const a = split(v, 2);
  if (!a || a[1] < -2 || a[1] > 7) return null;
  return `${a[0]}${a[1] < 0 ? a[1] + 10 : a[1]}`;
}

export default defineFormula({
  title: 'Component codes',
  summary:
    'Decodes the markings on surface-mount resistors and ceramic capacitors, or finds the code for a value.',
  about:
    'In the usual digit codes the last digit is the number of zeros, so 103 is 10 kΩ on a resistor and 10 nF on a capacitor, where values are in picofarads. Capacitor codes ending in 8 or 9 multiply by 0.01 or 0.1. An R stands in for a decimal point, as do K, M, p, n, and u. Small 1% resistors often use the EIA-96 code, two digits and a letter. A letter after a capacitor code gives its tolerance; below 10 pF, B, C, and D are in picofarads. Makers vary, especially for unusual EIA-96 letters and two-character capacitor codes, which aren’t covered. Measure the part when in doubt.',
  tags: [
    'smd resistor code',
    'capacitor code',
    'eia-96',
    'smd code',
    'ceramic capacitor marking',
    'chip resistor',
    '104 capacitor',
    'rkm code',
    'what does 104 mean',
  ],
  equation:
    'XYZ → XY × 10^Z (Ω, or pF for capacitors)\nWXYZ → WXY × 10^Z Ω\ncapacitors: Z = 8 → × 0.01; Z = 9 → × 0.1\nEIA-96: code 01–96 picks an E96 value from 100 to 976\nZ ×0.001, Y or S ×0.01, X ×0.1, A ×1, B ×10, C ×100, D ×1000, E ×10000',
  sources: [
    {
      title: 'Bourns, CR Series Thick Film Chip Resistors datasheet',
      url: 'https://www.bourns.com/docs/product-datasheets/cr.pdf',
    },
    {
      title: 'TT Electronics, TN004 Methods for Marking Values on Resistors',
      url: 'https://www.ttelectronics.com/TTElectronics/media/ProductFiles/ApplicationNotes/TN004-Methods-for-Marking-Values-on-Resistors.pdf',
    },
    {
      title: 'KEMET, C0G Dielectric Surface Mount Multilayer Ceramic Chip Capacitors (C1003)',
      url: 'https://content.kemet.com/datasheets/KEM_C1003_C0G_SMD.pdf',
    },
    { title: 'IEC 60062, Marking codes for resistors and capacitors' },
  ],
  inputs: {
    part: f.choice({
      label: 'Component',
      default: 'resistor',
      options: { resistor: 'Resistor', capacitor: 'Capacitor' },
    }),
    mode: f.choice({
      label: 'Direction',
      default: 'decode',
      options: { decode: 'Code to value', encode: 'Value to code' },
    }),
    code: f.optional(
      f.text({
        label: 'Code on the part',
        maxLength: 12,
        when: { mode: 'decode' },
        help: 'For example 103, 4422, 4R7, or 10C.',
        follows: { part: { capacitor: { help: 'For example 104, 473K, 229, 2R2, or 4n7.' } } },
      }),
    ),
    value: f.optional(
      f.number({
        label: 'Resistance',
        unit: 'Ω',
        min: 0,
        max: 1e9,
        when: { mode: 'encode' },
        follows: {
          part: { capacitor: { label: 'Capacitance', unit: 'pF', min: 0.1, max: 1e9 } },
        },
      }),
    ),
  },
  outputs: {
    result: f.text({ label: 'Value', follows: { mode: { encode: { label: 'Code' } } } }),
    ohms: f.optional(f.number({ label: 'Resistance', unit: 'Ω' })),
    pf: f.optional(f.number({ label: 'Capacitance', unit: 'pF' })),
    uf: f.optional(f.number({ label: 'Capacitance in microfarads', unit: 'µF' })),
    scheme: f.optional(f.text({ label: 'Code type' })),
    reading: f.optional(f.text({ label: 'How it reads' })),
    tolerance: f.optional(f.text({ label: 'Tolerance' })),
    range: f.optional(f.text({ label: 'Allowed range' })),
    three: f.optional(f.text({ label: 'Three-character code' })),
    four: f.optional(f.text({ label: 'Four-character code' })),
    eia: f.optional(f.text({ label: 'EIA-96 code' })),
  },
  compute: ({ part, mode, code, value }) => {
    const none = {
      ohms: null,
      pf: null,
      uf: null,
      scheme: null,
      reading: null,
      tolerance: null,
      range: null,
      three: null,
      four: null,
      eia: null,
    };
    if (mode === 'encode') {
      check(value !== null, 'Enter the value to encode.', 'value');
      if (part === 'capacitor') {
        const c = encodeCapacitor(value);
        check(c, 'Capacitor codes hold two significant digits. Try a standard value.', 'value');
        return { ...none, result: c, pf: value, uf: clean(value / 1e6) };
      }
      const codes = encodeResistor(value);
      const best = codes.three ?? codes.four ?? codes.eia;
      check(
        best,
        'No standard code fits this value. Try a standard value with up to three digits.',
        'value',
      );
      return { ...none, ...codes, result: best, ohms: value };
    }
    const text = (code ?? '').replace(/\s+/g, '');
    check(text, 'Enter the code printed on the part.', 'code');
    if (part === 'resistor') {
      const d = resistor(text.toUpperCase());
      return {
        ...none,
        result: eng(d.value, 'Ω'),
        ohms: d.value,
        scheme: d.scheme,
        reading: d.reading,
      };
    }
    const d = capacitor(text);
    const farads = (p: number) => eng(p * 1e-12, 'F');
    let tolerance: string | null = null;
    let range: string | null = null;
    if (d.tol) {
      const [lo, hi] = TOL[d.tol];
      const absolute = d.value < 10 && 'BCD'.includes(d.tol);
      const unit = absolute ? ' pF' : '%';
      tolerance = lo === hi ? `±${formatNumber(lo)}${unit}` : `−${lo}% / +${hi}%`;
      const down = absolute ? lo : (d.value * lo) / 100;
      const up = absolute ? hi : (d.value * hi) / 100;
      range = `${farads(Math.max(0, d.value - down))} to ${farads(d.value + up)}`;
    }
    return {
      ...none,
      result: farads(d.value),
      pf: d.value,
      uf: clean(d.value / 1e6),
      scheme: d.scheme,
      reading: d.reading,
      tolerance,
      range,
    };
  },
  examples: [
    {
      title: 'Three-digit resistor 103',
      inputs: { code: '103' },
      outputs: { ohms: 10000, result: '10 kΩ' },
    },
    { title: 'Four-digit resistor 4422', inputs: { code: '4422' }, outputs: { ohms: 44200 } },
    { title: 'EIA-96 resistor 10C', inputs: { code: '10C' }, outputs: { ohms: 12400 } },
    { title: 'Decimal point in 34R8', inputs: { code: '34R8' }, outputs: { ohms: 34.8 } },
    {
      title: 'Capacitor 473K',
      inputs: { part: 'capacitor', code: '473K' },
      outputs: { pf: 47000, result: '47 nF', tolerance: '±10%', range: '42.3 nF to 51.7 nF' },
    },
    {
      title: 'Small capacitor 229C',
      inputs: { part: 'capacitor', code: '229C' },
      outputs: { pf: 2.2, tolerance: '±0.25 pF' },
    },
    {
      title: 'Code for a 1.15 kΩ resistor',
      inputs: { mode: 'encode', value: 1150 },
      outputs: { result: '1151', four: '1151', eia: '07B', three: null },
    },
    {
      title: 'Code for a 4.7 Ω resistor',
      inputs: { mode: 'encode', value: 4.7 },
      outputs: { three: '4R7', four: '4R70' },
    },
    {
      title: 'Code for a 0.5 pF capacitor',
      inputs: { part: 'capacitor', mode: 'encode', value: 0.5 },
      outputs: { result: '508' },
    },
  ],
  refusals: [
    { inputs: { code: '10R' }, message: 'can mean' },
    { inputs: { code: '97C' }, message: '01 to 96' },
    { inputs: { part: 'capacitor', code: 'A5' }, message: 'capacitor code' },
  ],
});
