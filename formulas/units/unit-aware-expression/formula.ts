import { check, defineFormula, f, formatNumber, Refused, refuse } from 'formulast';
import { noDims, parseUnit, sameDims, unitNamed } from 'formulast/lib/units';
import { clip, convertTo, type Q, readUnit, run } from './engine';
import { baseName, formulaOf, inShown, isPlain, kindOf, pretty, type Shown, siOf } from './kinds';

const BANNED = [
  '__proto__',
  'constructor',
  'prototype',
  'and',
  'or',
  'not',
  'if',
  'of',
  'to',
  'in',
  'per',
  'as',
  'into',
];
const tidy = (x: number) => Number(x.toPrecision(13)) + 0;

function digits(x: number, n: number): string {
  const a = Math.abs(x);
  if (a === 0) return '0';
  if (a >= 1e15 || a < 1e-6)
    return x
      .toExponential(n - 1)
      .replace(/\.?0+e/, 'e')
      .replace('e+', 'e');
  const r = Number(x.toPrecision(n));
  const places = Math.max(0, Math.min(12, n - 1 - Math.floor(Math.log10(Math.abs(r)))));
  const t = formatNumber(r, { decimals: places });
  return t.includes('.') ? t.replace(/\.?0+$/, '') : t;
}

function show(x: number, unit: string, n: number): string {
  if (!unit) return digits(x, n);
  if (unit === '%' || unit === '°') return digits(x, n) + unit;
  if (unit === '$' || unit.startsWith('$/')) {
    const t =
      Math.abs(x) < 1e15 && Math.abs(x) >= 0.01
        ? formatNumber(Math.abs(x), { decimals: 2 })
        : digits(Math.abs(x), n);
    return `${x < 0 ? '-' : ''}$${x === 0 ? '0.00' : t}${unit.slice(1)}`;
  }
  if (unit.startsWith('1/')) return `${digits(x, n)}/${unit.slice(2)}`;
  return `${digits(x, n)} ${unit}`;
}

const named = (c: string): Shown => {
  const one = unitNamed(c);
  const u = one ?? parseUnit(c)!;
  return { factor: u.factor, dims: u.dims, offset: one?.offset, name: pretty(c) };
};

const US =
  /(^|[·/(])(in|ft|yd|mi|lb|oz|ton|gal|qt|pt|cup|fl oz|tbsp|tsp|acre|mph|lbf|psi|hp|BTU|inHg|°F)(?![a-zA-Z])/;

/** The most readable unit among candidates. */
function nicest(v: number, list: string[]): Shown | null {
  let best: Shown | null = null;
  let score = Infinity;
  for (const c of list) {
    const u = named(c);
    const x = Math.abs(inShown(v, u));
    if (!(x > 0)) continue;
    const s =
      x >= 1 && x < 1000
        ? u.factor === 1
          ? -1
          : list.indexOf(c) / 10
        : Math.abs(Math.log10(x) - 1.5) + 1;
    if (s < score) [best, score] = [u, s];
  }
  return best;
}

export default defineFormula({
  title: 'Unit-aware expression',
  summary:
    'Evaluates arithmetic that mixes units, names the kind of quantity, and catches mismatches.',
  about:
    'Type a calculation with units attached, such as 3 ft * 20 in to m² or 1.5 kW * 3 h * $0.16/kWh. Each quantity is tracked through the arithmetic, so adding a length to a time or converting a mass to a volume is refused with an explanation. End with "to" and a unit to choose how the answer reads; otherwise it keeps the units you used. Write 5 ft 3 in, 200 sq ft, 60 km per h, or 8 L/100 km. Fuel economy converts between mi/gal and L/100 km. Subtracting two temperatures gives a difference, and adding to one shifts it. Gallons, cups, and tons are US measures, and a year is 365.2425 days. Converting between bare C, F, and K, as in 100 C to F, reads them as temperatures. Elsewhere C means coulomb and F farad, so write °C and °F.',
  tags: [
    'unit calculator',
    'dimensional analysis',
    'convert mixed units',
    'calculate with units',
    'unit conversion',
    'what is the dimension of',
    'how to convert compound units',
    'si units',
    'physics calculator',
  ],
  equation:
    'value in unit = (SI value − offset) ÷ unit factor\nL length · M mass · T time · I current · Θ temperature · N amount · J luminous intensity',
  sources: [
    {
      title: 'BIPM, The International System of Units (SI Brochure), 9th edition',
      url: 'https://www.bipm.org/en/publications/si-brochure',
    },
    {
      title: 'NIST Special Publication 811, Guide for the Use of the International System of Units',
      url: 'https://www.nist.gov/pml/special-publication-811',
    },
  ],
  inputs: {
    expression: f.text({
      label: 'Expression',
      maxLength: 400,
      help: 'For example 3 ft * 20 in to m², 250 mi / 4.5 h to km/h, or 98.6 °F to °C.',
    }),
    target: f.optional(
      f.text({
        label: 'Show in unit',
        maxLength: 60,
        help: 'Optional. Overrides a unit after "to".',
      }),
    ),
    variables: f.optional(
      f.text({
        label: 'Variables',
        multiline: true,
        maxLength: 600,
        advanced: true,
        help: 'Named quantities, one per line or split by semicolons, such as width = 12 ft; depth = 4 in.',
      }),
    ),
    system: f.choice({
      label: 'Preferred units',
      options: { auto: 'As written', metric: 'Metric', us: 'US customary', si: 'SI' },
      default: 'auto',
      advanced: true,
      help: 'Used when no target unit is given.',
    }),
    precision: f.integer({
      label: 'Significant digits',
      min: 2,
      max: 12,
      default: 6,
      advanced: true,
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    dimension: f.text({ label: 'Quantity' }),
    alternatives: f.table({
      label: 'In other units',
      columns: {
        unit: f.text({ label: 'Unit' }),
        value: f.number({ label: 'Value' }),
      },
    }),
    value: f.hidden(f.number({ label: 'Value' })),
    unit: f.hidden(f.optional(f.text({ label: 'Unit' }))),
    si: f.optional(f.text({ label: 'In SI units' })),
    siValue: f.hidden(f.number({ label: 'SI value' })),
    siUnit: f.hidden(f.text({ label: 'SI unit' })),
    base: f.optional(f.text({ label: 'SI base units' })),
    formula: f.text({
      label: 'Dimensional formula',
      help: 'L length, M mass, T time, I current, Θ temperature, N amount, J luminous intensity.',
    }),
    read: f.text({ label: 'Read as' }),
    exponents: f.hidden(f.json({ label: 'Dimension exponents', shape: 'object' })),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ expression, target, variables, system, precision }) => {
    const vars = new Map<string, Q>();
    const bare = new Set<string>();
    for (const part of (variables ?? '').split(/[;\n]+/)) {
      if (!part.trim()) continue;
      const m = /^\s*([A-Za-z_]\w{0,23})\s*=\s*(.+)$/.exec(part);
      if (!m) return refuse('Write variables like width = 12 ft; depth = 4 in.', 'variables');
      check(!BANNED.includes(m[1]), `"${m[1]}" can't be used as a name.`, 'variables');
      check(!vars.has(m[1]), `${m[1]} is given twice.`, 'variables');
      check(vars.size < 12, 'Give at most 12 variables.', 'variables');
      const r = run(m[2], vars, 'variables');
      check(Number.isFinite(r.q.v), `${m[1]} has no finite value.`, 'variables');
      vars.set(m[1], r.q);
      for (const w of r.degrees) bare.add(w);
    }
    const r = run(expression, vars, 'expression', target ?? '');
    for (const w of r.degrees) bare.add(w);
    let q = r.q;
    let read = r.read;
    check(
      Number.isFinite(q.v),
      'That has no finite result. Check for division by zero or the root of a negative.',
      'expression',
    );
    if (target?.trim()) {
      const u = readUnit(r.outer, 'target');
      try {
        q = convertTo(q, u);
      } catch (err) {
        if (err instanceof Refused) refuse(err.message, 'target');
        throw err;
      }
      read += ` → ${u.name}`;
    }
    const fixed = r.converted || !!target?.trim();
    const kind = kindOf(q.d);
    const siName = siOf(q.d);
    const si: Shown = { name: siName, factor: 1, dims: q.d };
    const temp = kind?.name === 'Temperature';
    const angle = isPlain(q.d) && !!q.u && !['%', 'ppm'].includes(q.u.name);

    let u: Shown = q.u ?? si;
    if (!fixed && kind && !isPlain(q.d)) {
      if (system === 'si') u = si;
      else if (temp) {
        if (system === 'us' || system === 'metric') {
          const w = named(system === 'us' ? '°F' : '°C');
          u = q.abs || u.name === 'K' ? w : { ...w, offset: undefined };
        }
      } else if (system === 'metric' || system === 'us') {
        const list = system === 'us' && kind.us.length ? kind.us : kind.metric;
        if (!list.some((c) => pretty(c) === u.name)) u = nicest(q.v, list) ?? named(list[0]);
      } else if (!q.u) u = nicest(q.v, kind.metric.slice(0, 5)) ?? si;
      else {
        // 135,000 Wh reads better as 135 kWh.
        const x = Math.abs(inShown(q.v, u));
        const fam = /^(?:[pnumµkMGT])?(W|Wh|J|N|Pa|Hz|V|A|Ω|F|H|eV|g|m|L|Ah|B|bps)$/.exec(u.name);
        if (fam && x > 0 && (x >= 1000 || x < 0.1) && r.derived) {
          const kin = kind.metric.filter(
            (c) => c.endsWith(fam[1]) && c.length <= fam[1].length + 1,
          );
          const w = nicest(q.v, kin);
          if (w && Math.abs(inShown(q.v, w)) >= 1 && Math.abs(inShown(q.v, w)) < 1000) u = w;
        }
      }
    }
    const raw = inShown(q.v, u);
    const value = Math.abs(raw) < 1e-12 && (u.offset || temp) ? 0 : tidy(raw);
    check(Number.isFinite(value), 'The result is too large to show in that unit.', 'expression');

    const cands: Shown[] = [];
    const delta = temp && !q.abs && u.name !== 'K';
    if (kind) {
      const list = US.test(u.name) ? [...kind.us, ...kind.metric] : [...kind.metric, ...kind.us];
      for (const c of list) {
        const w = named(c);
        cands.push(delta ? { ...w, offset: undefined } : w);
      }
    } else if (angle) cands.push(...['°', 'rad', 'rev'].map(named));
    else if (isPlain(q.d))
      cands.push(
        { name: '', factor: 1, dims: noDims() },
        { name: '%', factor: 0.01, dims: noDims() },
      );

    // Lead with units that give readable numbers, keeping a mix of systems.
    const off = (w: Shown) => {
      const x = Math.abs(inShown(q.v, w));
      return temp || !(x > 0) ? 0 : x >= 0.1 && x < 1e4 ? 0 : x >= 0.001 && x < 1e6 ? 1 : 2;
    };
    cands.sort((p, w) => off(p) - off(w));
    const alternatives: { value: number; unit: string }[] = [];
    const seen = [u];
    for (const w of cands) {
      if (
        seen.some(
          (s) =>
            s.name === w.name ||
            (Math.abs(s.factor / w.factor - 1) < 1e-12 && (s.offset ?? 0) === (w.offset ?? 0)),
        )
      )
        continue;
      const x = tidy(inShown(q.v, w));
      if (!Number.isFinite(x)) continue;
      seen.push(w);
      alternatives.push({ value: x, unit: w.name || '(none)' });
    }
    // Fuel use reads both ways.
    const fuel = kind?.name === 'Area' && /\/|per/.test(u.name) && q.v > 0;
    const perLen = sameDims(q.d, parseUnit('1/m^2')!.dims) && /\//.test(u.name) && q.v > 0;
    if (fuel || perLen) {
      alternatives.length = 0;
      for (const c of ['km/L', 'mi/gal', 'L/100 km']) {
        const w = readUnit(c, 'expression');
        if (w.name === u.name) continue;
        const x = tidy(inShown(sameDims(w.dims, q.d) ? q.v : 1 / q.v, w));
        alternatives.push({ value: x, unit: w.name || '(none)' });
      }
    }

    const keys = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd', 'bit', 'money'];
    const exponents: Record<string, number> = {};
    q.d.forEach((k, i) => {
      if (k) exponents[keys[i]] = Number(k.toFixed(6));
    });
    const base = baseName(q.d);
    const logic =
      ['<', '<=', '>', '>=', '==', '!=', 'and', 'or', 'not'].includes(r.ast.op) && !fixed;
    const notes: string[] = [];
    if (bare.size) {
      const ws = [...bare].sort();
      const said = ws.map((w) => `${w} as °${w}`).join(' and ');
      notes.push(
        `Read ${said}, since this converts between temperatures. Elsewhere ${ws.map((w) => (w === 'C' ? 'C means coulomb' : 'F means farad')).join(' and ')}.`,
      );
    }
    if (delta) notes.push('This is a temperature difference.');
    if (temp && q.v < 0 && (q.abs || u.name === 'K')) notes.push('This is below absolute zero.');
    if (/(^|[^\w°])[CF]\b/.test(expression) && !temp && q.d[3] !== 0)
      notes.push('C means coulomb and F farad. Write °C or °F for temperature.');
    if (kind?.name === 'Energy' && /·/.test(u.name) && /N|lbf|kgf/.test(u.name))
      notes.push('Torque and energy share dimensions.');

    return {
      result: logic ? (value ? 'True' : 'False') : show(value, u.name, precision),
      dimension:
        fuel || perLen
          ? 'Fuel economy'
          : kind
            ? kind.name
            : isPlain(q.d)
              ? logic
                ? 'Truth value'
                : angle
                  ? 'Angle'
                  : 'Dimensionless'
              : 'Compound quantity',
      alternatives: logic ? [] : alternatives.slice(0, 10),
      value,
      unit: u.name ? clip(u.name, 100) : null,
      si: perLen || (u.name === siName && !u.offset) ? null : show(tidy(q.v), siName, precision),
      siValue: q.v,
      siUnit: siName || '1',
      base: base && base !== siName ? base : null,
      formula: formulaOf(q.d),
      read: clip(read, 1000),
      exponents,
      note: notes.length ? notes.join(' ') : null,
    };
  },
  checks: {
    'Alternatives are distinct': (o) =>
      new Set(o.alternatives.map((a) => a.unit)).size === o.alternatives.length,
    'A plain number has no exponents': (o) =>
      o.dimension !== 'Dimensionless' || Object.keys(o.exponents as object).length === 0,
  },
  probes: [
    { expression: `${'1 km + '.repeat(50)}1 m` },
    { expression: '1e300 km * 1e300 km' },
    { expression: '1e-300 m to ly' },
    { expression: '3 kg^7 * 2 s^5 / (4 A)^3 * 1 mol' },
    { expression: 'a * b', variables: 'a = 3 m; b = a^2' },
  ],
  refusals: [
    { inputs: { expression: '5 kg + 3 m' }, message: "Can't add mass (kg) and length (m)" },
    { inputs: { expression: '10 km to L' }, message: "Can't convert length (km) to volume (L)" },
  ],
  examples: [
    {
      title: 'Area from mixed units',
      inputs: { expression: '3 ft * 20 in to m²' },
      outputs: { value: 0.4645152, unit: 'm²', dimension: 'Area', formula: 'L²' },
    },
    {
      title: 'Monthly heater use',
      inputs: { expression: '1500 W * 3 h * 30' },
      outputs: { value: 135, unit: 'kWh', dimension: 'Energy' },
    },
    {
      title: 'Average road speed',
      inputs: { expression: '250 mi / 4.5 h to km/h' },
      outputs: { value: 89.408, unit: 'km/h' },
    },
    {
      title: 'Body temperature',
      inputs: { expression: '98.6 °F to °C' },
      outputs: { value: 37, unit: '°C' },
    },
    {
      title: 'Pressure under a load',
      inputs: { expression: '500 N / 20 cm^2', target: 'psi' },
      outputs: { value: 36.259434432552304 },
    },
    {
      title: 'Download time',
      inputs: { expression: '5 GB / 100 Mbps to min' },
      outputs: { value: 6.666666666666668 },
    },
    {
      title: 'Concrete slab with variables',
      inputs: {
        expression: 'len * width * depth to yd^3',
        variables: 'len = 12 ft\nwidth = 10 ft\ndepth = 4 in',
      },
      outputs: { value: 1.4814814814814814, unit: 'yd³' },
    },
    {
      title: 'Fuel economy',
      inputs: { expression: '100 km / 8 L to mi/gal' },
      outputs: { value: 29.401822916666653, dimension: 'Fuel economy' },
    },
    {
      title: 'Kinetic energy of a car',
      inputs: { expression: '0.5 * 1200 kg * (27 m/s)^2 to kJ' },
      outputs: { value: 437.4 },
    },
    {
      title: 'Cost of a trip',
      inputs: { expression: '$0.655/mi * 240 mi' },
      outputs: { result: '$157.20', value: 157.2 },
    },
  ],
});
