import { check, defineFormula, f } from 'formulast';
import { chargeOf, type System, shares, solvePh } from './balance';

interface Kind {
  label: string;
  base?: boolean;
  n: number;
  /** Fixed pKa values, most protonated form first. */
  pka?: number[];
  /** Charge of the most protonated form, when it isn't 0 for an acid or n for a base. */
  z0?: number;
  names?: string[];
}

const KINDS = {
  weakAcid: { label: 'Weak acid', n: 1 },
  strongAcid: { label: 'Strong acid (HCl, HNO₃)', n: 1 },
  diproticAcid: { label: 'Diprotic acid', n: 2 },
  triproticAcid: { label: 'Triprotic acid', n: 3 },
  weakBase: { label: 'Weak base', base: true, n: 1 },
  strongBase: { label: 'Strong base (NaOH, KOH)', base: true, n: 1 },
  dibasicBase: { label: 'Dibasic weak base', base: true, n: 2 },
  acetic: { label: 'Acetic acid (pKa 4.76)', n: 1, pka: [4.76], names: ['CH₃COOH', 'CH₃COO⁻'] },
  formic: { label: 'Formic acid (pKa 3.75)', n: 1, pka: [3.75], names: ['HCOOH', 'HCOO⁻'] },
  maleic: { label: 'Maleic acid (pKa 1.92, 6.23)', n: 2, pka: [1.92, 6.23] },
  carbonic: {
    label: 'Carbonic acid (pKa 6.35, 10.33)',
    n: 2,
    pka: [6.35, 10.33],
    names: ['H₂CO₃', 'HCO₃⁻', 'CO₃²⁻'],
  },
  phosphoric: {
    label: 'Phosphoric acid (pKa 2.15, 7.20, 12.35)',
    n: 3,
    pka: [2.15, 7.2, 12.35],
    names: ['H₃PO₄', 'H₂PO₄⁻', 'HPO₄²⁻', 'PO₄³⁻'],
  },
  citric: { label: 'Citric acid (pKa 3.13, 4.76, 6.40)', n: 3, pka: [3.13, 4.76, 6.4] },
  ammonia: { label: 'Ammonia (pKb 4.75)', base: true, n: 1, pka: [9.25], names: ['NH₄⁺', 'NH₃'] },
  carbonate: {
    label: 'Carbonate, Na₂CO₃ (pKb 3.67, 7.65)',
    base: true,
    n: 2,
    pka: [6.35, 10.33],
    z0: 0,
    names: ['H₂CO₃', 'HCO₃⁻', 'CO₃²⁻'],
  },
} satisfies Record<string, Kind>;
type KindId = keyof typeof KINDS;
const ids = Object.keys(KINDS) as KindId[];
const kindOf = (k: KindId): Kind => KINDS[k];
const custom = (n: number) =>
  ids.filter((k) => !kindOf(k).pka && !k.startsWith('strong') && kindOf(k).n >= n);
const perKind = <C>(make: (k: Kind) => C | undefined) => {
  const out: Record<string, C> = {};
  for (const k of ids) {
    const c = make(kindOf(k));
    if (c) out[k] = c;
  }
  return { analyte: out };
};

const GENERIC: Record<string, string[]> = {
  a1: ['HA', 'A⁻'],
  a2: ['H₂A', 'HA⁻', 'A²⁻'],
  a3: ['H₃A', 'H₂A⁻', 'HA²⁻', 'A³⁻'],
  b1: ['BH⁺', 'B'],
  b2: ['BH₂²⁺', 'BH⁺', 'B'],
};

/** Common indicators and the pH range over which they change color. */
const INDICATORS: [string, number, number][] = [
  ['Methyl orange', 3.1, 4.4],
  ['Bromocresol green', 3.8, 5.4],
  ['Methyl red', 4.4, 6.2],
  ['Bromothymol blue', 6.0, 7.6],
  ['Phenol red', 6.8, 8.4],
  ['Cresol red', 7.2, 8.8],
  ['Phenolphthalein', 8.2, 10.0],
  ['Thymolphthalein', 9.3, 10.5],
  ['Alizarin yellow R', 10.1, 12.0],
];

/**
 * Smallest pH jumps over ±1% of an equivalent for a sharp and for an approximate endpoint.
 * Constants 4 pKa units apart, the usual limit for telling two endpoints apart, give about 0.4.
 */
const SHARP = 1;
const USABLE = 0.35;

function indicatorFor(ph: number, jump: number): string | null {
  if (jump < USABLE) return null;
  let best: [string, number, number] | null = null;
  let gap = Infinity;
  for (const ind of INDICATORS) {
    const d = Math.abs((ind[1] + ind[2]) / 2 - ph);
    if (d < gap) [best, gap] = [ind, d];
  }
  if (!best || ph < best[1] - 0.5 || ph > best[2] + 0.5) return null;
  return `${best[0]} (pH ${best[1].toFixed(1)}–${best[2].toFixed(1)})`;
}

const ORDINAL = ['First', 'Second', 'Third'];
const NEAR = [0.0005, 0.001, 0.002, 0.004, 0.007, 0.01, 0.015, 0.02, 0.03, 0.05];

const pk = (i: number, help: string) =>
  f.number({
    label: `pKa${i}`,
    min: -2,
    max: 16,
    help,
    when: { analyte: custom(i) },
    follows: perKind((k) =>
      k.base && !k.pka
        ? {
            label: `pKb${i}`,
            help:
              i === 1
                ? 'pKb = 14 − pKa of the conjugate acid at 25 °C. Ammonia is 4.75.'
                : 'For the second proton the base takes up. Usually larger than pKb1.',
          }
        : undefined,
    ),
  });
const ph = (label: string, help?: string) =>
  f.number({ label, decimals: 2, ...(help ? { help } : {}) });
const ml = (label: string) => f.number({ label, unit: 'mL', decimals: 2 });

export default defineFormula({
  title: 'Titration curve',
  summary:
    'Plots pH against titrant volume and finds the equivalence points of an acid-base titration.',
  about:
    'Solves the full charge balance at every point, including the ions from water and dilution by the titrant, so it holds for very dilute and polyprotic cases where shortcut equations fail. Acids are titrated with a strong base and bases with a strong acid, each exchanging one proton per mole. Equivalence volumes are stoichiometric. The jump is the pH change from 1% of one equivalent before to 1% after. The suggested indicator is the one centered nearest the equivalence pH. Below a jump of 1 pH unit its endpoint is approximate, and below 0.35 none is suggested. Named compounds use approximate constants at 25 °C. Solutions are treated as ideal and closed, so concentrated solutions and open carbonate systems drift from this.',
  tags: [
    'titration',
    'titration curve',
    'equivalence point',
    'ph',
    'acid base',
    'diprotic acid',
    'charge balance',
    'indicator',
    'ph at equivalence point',
    'how much titrant do i need',
  ],
  equation:
    '[H⁺] + [M⁺] = [OH⁻] + [X⁻] + C·Σ i·αᵢ\nαᵢ = (Π Kaⱼ / [H⁺]ⁱ) ÷ Σₖ (Π Kaⱼ / [H⁺]ᵏ)\nVₑ = k·Cₐ·Vₐ ÷ Cₜ\nKa·Kb = Kw',
  sources: [
    { title: 'Harris, Quantitative Chemical Analysis, acid-base titrations' },
    { title: 'de Levie, Aqueous Acid-Base Equilibria and Titrations, Oxford University Press' },
    { title: 'CRC Handbook of Chemistry and Physics, dissociation constants at 25 °C' },
  ],
  inputs: {
    analyte: f.choice({
      label: 'Sample in the flask',
      default: 'weakAcid',
      options: Object.fromEntries(ids.map((k) => [k, kindOf(k).label])) as Record<KindId, string>,
    }),
    pk1: pk(1, 'pKa = −log₁₀(Ka). Acetic acid is 4.76.'),
    pk2: pk(2, 'For the second proton lost.'),
    pk3: pk(3, 'For the third proton lost.'),
    concentration: f.number({ label: 'Sample concentration', unit: 'mol/L', min: 1e-8, max: 5 }),
    volume: f.number({ label: 'Sample volume', unit: 'mL', min: 0.1, max: 10000 }),
    titrant: f.number({
      label: 'Titrant concentration',
      unit: 'mol/L',
      min: 1e-8,
      max: 5,
      help: 'Of a strong base such as NaOH.',
      follows: perKind((k) => (k.base ? { help: 'Of a strong acid such as HCl.' } : undefined)),
    }),
    added: f.optional(
      f.number({
        label: 'Read pH at volume added',
        unit: 'mL',
        min: 0,
        max: 1e6,
        help: 'Optional. Drag the point on the curve to move it.',
      }),
    ),
    target: f.optional(
      f.number({
        label: 'Volume needed to reach pH',
        min: -1,
        max: 16,
        help: 'Optional.',
      }),
    ),
    extent: f.number({
      label: 'Curve length',
      unit: '× equivalence',
      min: 1.1,
      max: 5,
      default: 1.6,
      advanced: true,
      help: 'Where the curve ends, as a multiple of the last equivalence volume.',
    }),
    titrantPk: f.optional(
      f.number({
        label: 'pKb of a weak titrant',
        min: -2,
        max: 16,
        advanced: true,
        help: 'Leave blank for a strong titrant.',
        follows: perKind((k) => (k.base ? { label: 'pKa of a weak titrant' } : undefined)),
      }),
    ),
    pkw: f.number({
      label: 'pKw of water',
      min: 11,
      max: 16,
      default: 14,
      advanced: true,
      help: '14.00 at 25 °C, about 13.26 at 50 °C.',
    }),
  },
  outputs: {
    equivalenceVolume: f.number({
      label: 'Equivalence volume',
      unit: 'mL',
      decimals: 2,
      follows: perKind((k) => (k.n > 1 ? { label: 'First equivalence volume' } : undefined)),
    }),
    equivalencePh: f.number({
      label: 'pH at equivalence',
      decimals: 2,
      follows: perKind((k) => (k.n > 1 ? { label: 'pH at first equivalence' } : undefined)),
    }),
    initialPh: ph('Initial pH'),
    halfPh: ph('pH at half equivalence'),
    secondVolume: f.optional(ml('Second equivalence volume')),
    secondPh: f.optional(ph('pH at second equivalence')),
    thirdVolume: f.optional(ml('Third equivalence volume')),
    thirdPh: f.optional(ph('pH at third equivalence')),
    phAtAdded: f.optional(ph('pH at the volume added')),
    volumeForTarget: f.optional(ml('Volume to reach the target pH')),
    targetNote: f.optional(f.text({ label: 'Target pH' })),
    indicator: f.text({ label: 'Suggested indicator' }),
    points: f.table({
      label: 'Key points',
      columns: {
        point: f.text({ label: 'Point' }),
        volume: ml('Added'),
        ph: ph('pH'),
        jump: f.optional(ph('pH jump')),
        indicator: f.optional(f.text({ label: 'Indicator' })),
      },
    }),
    curve: f.table({
      label: 'Titration curve',
      max: 300,
      columns: {
        volume: f.number({ label: 'Titrant added', unit: 'mL', decimals: 3 }),
        ph: ph('pH'),
        mark: f.optional(ph('Equivalence')),
      },
    }),
    species: f.grid({
      label: 'Share of each form',
      max: 300,
      of: f.number({ label: 'Share', decimals: 1 }),
    }),
  },
  chart: [
    {
      type: 'line',
      table: 'curve',
      title: 'Titration curve',
      x: 'volume',
      y: ['ph'],
      points: ['mark'],
      handles: [{ x: 'added', label: 'Volume added' }],
    },
    { type: 'line', table: 'species', title: 'Share of each form (%)', yRange: [0, 100] },
  ],
  compute: (i) => {
    const kind = kindOf(i.analyte);
    const base = !!kind.base;
    const kw = 10 ** -i.pkw;
    const n = kind.n;
    const strong = i.analyte === 'strongAcid' || i.analyte === 'strongBase';
    let sample: System;
    if (strong) sample = { ka: [], z0: 0, fixed: base ? 1 : -1 };
    else {
      let pka = kind.pka;
      if (!pka) {
        const given = [i.pk1, i.pk2, i.pk3].slice(0, n);
        const name = base ? 'pKb' : 'pKa';
        for (let k = 1; k < n; k++)
          check(
            given[k] >= given[k - 1],
            `${name}${k + 1} should be at least ${name}${k}. List the constants in increasing order.`,
            `pk${k + 1}`,
          );
        pka = base ? given.map((b) => i.pkw - b).reverse() : given;
      }
      const z0 = kind.z0 ?? (base ? n : 0);
      sample = { ka: pka.map((p) => 10 ** -p), z0, fixed: base ? n - z0 : 0 };
    }
    const titrant: System =
      i.titrantPk === null
        ? { ka: [], z0: 0, fixed: base ? -1 : 1 }
        : base
          ? { ka: [10 ** -i.titrantPk], z0: 0, fixed: 0 }
          : { ka: [10 ** (i.titrantPk - i.pkw)], z0: 1, fixed: 0 };

    const veq = (i.concentration * i.volume) / i.titrant;
    check(
      veq >= 0.001 && veq <= 1e6,
      'These amounts put equivalence outside 0.001 to 1,000,000 mL. Choose a titrant concentration closer to the sample’s.',
      'titrant',
    );
    const mix = (v: number) => {
      const total = i.volume + v;
      return {
        kw,
        parts: [
          { s: sample, c: (i.concentration * i.volume) / total },
          { s: titrant, c: (i.titrant * v) / total },
        ],
      };
    };
    let guess = i.pkw / 2;
    const at = (v: number) => {
      guess = solvePh(mix(v), guess);
      return guess;
    };

    const initialPh = at(0);
    const points: {
      point: string;
      volume: number;
      ph: number;
      jump: number | null;
      indicator: string | null;
    }[] = [{ point: 'Start', volume: 0, ph: initialPh, jump: null, indicator: null }];
    const eq: { v: number; ph: number; jump: number; ind: string | null }[] = [];
    for (let k = 1; k <= n; k++) {
      const pre = n > 1 ? `${ORDINAL[k - 1]} ` : '';
      const word = (w: string) => (pre ? pre + w : w[0].toUpperCase() + w.slice(1));
      const half = (k - 0.5) * veq;
      points.push({
        point: word('half equivalence'),
        volume: half,
        ph: at(half),
        jump: null,
        indicator: null,
      });
      const v = k * veq;
      const p = at(v);
      const jump = Math.abs(at(v + 0.01 * veq) - at(v - 0.01 * veq));
      const ind = indicatorFor(p, jump);
      eq.push({ v, ph: p, jump, ind });
      points.push({
        point: word('equivalence'),
        volume: v,
        ph: p,
        jump,
        indicator: ind && jump < SHARP ? `${ind}, approximate` : ind,
      });
    }
    let pick = -1;
    for (let k = 0; k < n; k++) if (eq[k].ind && (pick < 0 || eq[k].jump > eq[pick].jump)) pick = k;
    const indicator =
      pick < 0
        ? 'None; the jump is too gradual. Use a pH meter.'
        : n > 1
          ? `${eq[pick].ind} for the ${ORDINAL[pick].toLowerCase()} equivalence`
          : eq[pick].ind!;
    const rough = pick >= 0 && eq[pick].jump < SHARP;

    let volumeForTarget: number | null = null;
    let targetNote: string | null = null;
    if (i.target !== null) {
      const h = 10 ** -i.target;
      const w = h - kw / h;
      const a = w + i.concentration * chargeOf(sample, h);
      const b = w + i.titrant * chargeOf(titrant, h);
      const v = (-i.volume * a) / b;
      if (a === 0) volumeForTarget = 0;
      else if (b !== 0 && v > 0 && Number.isFinite(v) && v <= 1e9) volumeForTarget = v;
      else
        targetNote = (base ? i.target > initialPh : i.target < initialPh)
          ? `Already past that pH; the sample starts at ${initialPh.toFixed(2)}.`
          : 'No amount of this titrant reaches that pH.';
    }

    const end = Math.max(
      n * veq * i.extent,
      i.added !== null && i.added <= 20 * n * veq ? i.added : 0,
    );
    const xs: number[] = [];
    // A round spacing keeps the axis labels round.
    const mag = 10 ** Math.floor(Math.log10(end / 150));
    const gap = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((g) => end / g <= 150)!;
    for (let j = 0; j * gap < end - gap * 1e-6; j++) xs.push(Number((j * gap).toPrecision(12)));
    xs.push(end);
    for (const e of eq) {
      xs.push(e.v);
      for (const d of NEAR) xs.push(e.v - d * veq, e.v + d * veq);
    }
    if (i.added !== null && i.added <= end) xs.push(i.added);
    xs.sort((a, b) => a - b);
    const curve: { volume: number; ph: number; mark: number | null }[] = [];
    const names = kind.names ?? GENERIC[`${base ? 'b' : 'a'}${n}`];
    const rows: number[][] = [];
    guess = initialPh;
    const marks = new Map(eq.map((e) => [e.v, e.ph]));
    for (let j = 0; j < xs.length; j++) {
      const x = xs[j];
      const last = curve[curve.length - 1];
      if (last && x - last.volume < veq * 1e-7) {
        if (!marks.has(x)) continue;
        curve.pop();
        if (!strong) rows.pop();
      }
      const p = marks.get(x) ?? at(x);
      curve.push({ volume: x, ph: p, mark: marks.get(x) ?? null });
      if (!strong) rows.push([x, ...shares(sample, 10 ** -p).map((s) => 100 * s)]);
    }

    return {
      equivalenceVolume: veq,
      equivalencePh: eq[0].ph,
      initialPh,
      halfPh: points[1].ph,
      secondVolume: eq[1]?.v ?? null,
      secondPh: eq[1]?.ph ?? null,
      thirdVolume: eq[2]?.v ?? null,
      thirdPh: eq[2]?.ph ?? null,
      phAtAdded: i.added === null ? null : at(i.added),
      volumeForTarget,
      targetNote,
      indicator: rough ? `${indicator} (approximate; match against a reference color)` : indicator,
      points,
      curve,
      species: { columns: strong ? [] : ['Titrant added (mL)', ...names], rows },
    };
  },
  checks: {
    'pH moves one way along the curve': (o, i) => {
      const dir = kindOf(i.analyte).base ? -1 : 1;
      for (let j = 1; j < o.curve.length; j++)
        if (dir * (o.curve[j].ph - o.curve[j - 1].ph) < -1e-7)
          return `pH turns back at ${o.curve[j].volume} mL`;
      return true;
    },
    'Shares add to 100%': (o) =>
      o.species.rows.every((r) => Math.abs(r.slice(1).reduce((t, x) => t + x, 0) - 100) < 1e-6),
  },
  probes: [
    { analyte: 'phosphoric', extent: 5, titrantPk: 5, target: 7, added: 33 },
    { analyte: 'triproticAcid', pk1: -2, pk2: 7, pk3: 16, concentration: 5, titrant: 5, pkw: 16 },
    { analyte: 'strongAcid', concentration: 1e-8, titrant: 1e-8, pkw: 11 },
  ],
  examples: [
    {
      title: 'Acetic acid with NaOH',
      inputs: {
        analyte: 'weakAcid',
        pk1: 4.76,
        concentration: 0.1,
        volume: 25,
        titrant: 0.1,
        added: 10,
        target: 5,
      },
      outputs: {
        equivalenceVolume: 25,
        initialPh: 2.88286,
        halfPh: 4.76045,
        equivalencePh: 8.72954,
        phAtAdded: 4.58457,
        volumeForTarget: 15.8645,
      },
      tolerance: 0.0005,
    },
    {
      title: 'Strong acid with strong base',
      inputs: { analyte: 'strongAcid', concentration: 0.1, volume: 25, titrant: 0.1 },
      outputs: { initialPh: 1, halfPh: 1.47712, equivalencePh: 7, secondVolume: null },
      tolerance: 0.0001,
    },
    {
      title: 'Strong base with strong acid',
      inputs: { analyte: 'strongBase', concentration: 0.02, volume: 50, titrant: 0.1, added: 3 },
      outputs: { equivalenceVolume: 10, phAtAdded: 12.12082, equivalencePh: 7 },
      tolerance: 0.0001,
    },
    {
      title: 'Ammonia with HCl',
      inputs: { analyte: 'weakBase', pk1: 4.75, concentration: 0.1, volume: 25, titrant: 0.1 },
      outputs: { initialPh: 11.1221, halfPh: 9.24954, equivalencePh: 5.27546 },
      tolerance: 0.0001,
    },
    {
      title: 'Diprotic acid',
      inputs: {
        analyte: 'diproticAcid',
        pk1: 3,
        pk2: 8,
        concentration: 0.1,
        volume: 25,
        titrant: 0.1,
      },
      outputs: { initialPh: 2.02171, equivalencePh: 5.50432, secondVolume: 50, secondPh: 10.26025 },
      tolerance: 0.0001,
    },
    {
      title: 'Phosphoric acid',
      inputs: { analyte: 'phosphoric', concentration: 0.05, volume: 20, titrant: 0.1, extent: 1.3 },
      outputs: { equivalencePh: 4.71705, secondPh: 9.63557, thirdVolume: 30, thirdPh: 12.10533 },
      tolerance: 0.0001,
    },
    {
      title: 'Sodium carbonate with HCl',
      inputs: { analyte: 'carbonate', concentration: 0.05, volume: 25, titrant: 0.1 },
      outputs: {
        initialPh: 11.50029,
        equivalencePh: 8.33859,
        secondPh: 3.97695,
        indicator:
          'Methyl orange (pH 3.1–4.4) for the second equivalence (approximate; match against a reference color)',
      },
      tolerance: 0.0001,
    },
    {
      title: 'Triprotic acid with well-spaced constants',
      inputs: {
        analyte: 'triproticAcid',
        pk1: 2.5,
        pk2: 6.5,
        pk3: 10.5,
        concentration: 0.1,
        volume: 25,
        titrant: 0.2,
      },
      outputs: { initialPh: 1.78856, equivalencePh: 4.51026, secondPh: 8.49861, thirdPh: 11.53173 },
      tolerance: 0.0001,
    },
    {
      title: 'Dibasic weak base',
      inputs: {
        analyte: 'dibasicBase',
        pk1: 4.1,
        pk2: 6.9,
        concentration: 0.1,
        volume: 25,
        titrant: 0.1,
      },
      outputs: { initialPh: 11.4439, halfPh: 9.89999, equivalencePh: 8.49963, secondPh: 4.28889 },
      tolerance: 0.0001,
    },
    {
      title: 'Weak acid with ammonia at 50 °C',
      inputs: {
        analyte: 'weakAcid',
        pk1: 4,
        concentration: 0.1,
        volume: 25,
        titrant: 0.1,
        pkw: 13.26,
        titrantPk: 4.5,
      },
      outputs: { initialPh: 2.50687, halfPh: 4.00258, equivalencePh: 6.3803 },
      tolerance: 0.0001,
    },
  ],
  refusals: [
    {
      inputs: {
        analyte: 'diproticAcid',
        pk1: 8,
        pk2: 3,
        concentration: 0.1,
        volume: 25,
        titrant: 0.1,
      },
      message: 'increasing order',
    },
  ],
});
