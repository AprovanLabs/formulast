import { check, defineFormula, f } from 'formulast';
import { SPECIES, type Species, speciesOptions } from '../_shared/handbook-species';
import {
  handbook,
  MM_PER_IN,
  maybe,
  maybeOut,
  need,
  sized,
  sizedOut,
  unitsInput,
} from '../_shared/shop-units';

const GPA_PER_MPSI = 6.894757;
const KG_PER_LB = 0.45359237;
const M_PER_FT = 0.3048;
const LB_PER_IN3 = 62.43 / 1728; // water

// Wood Handbook Table 12–1: name, modulus (10⁶ psi), specific gravity. Ranges use midpoints.
const PANELS = {
  plywood: ['Plywood', 1.125, 0.5],
  mdf: ['MDF', 0.52, 0.8],
  particleboard: ['Particleboard', 0.5, 0.7],
  osb: ['OSB', 0.775, 0.65],
} as const;
type Panel = keyof typeof PANELS;
const panelOptions = Object.fromEntries(
  Object.entries(PANELS).map(([k, p]) => [k, p[0]]),
) as Record<Panel, string>;

/** Modulus in psi and weight in lb/in³. */
function stock(m: Species | Panel): [number, number] {
  if (m in PANELS) {
    const [, e, g] = PANELS[m as Panel];
    return [e * 1e6, g * LB_PER_IN3];
  }
  const [, , , e, g] = SPECIES[m as Species];
  return [e * 1e6, g * 1.12 * LB_PER_IN3];
}

const CREEP = { dry: 1.5, double: 2, none: 1 };
const MODULUS: [string, string] = ['million psi', 'GPa'];
const PER: [string, string] = ['lb/ft', 'kg/m'];

export default defineFormula({
  title: 'Shelf sag',
  summary:
    'Estimates how far a wooden shelf sags over time, by species, thickness, and edging, and the longest span that stays flat.',
  about:
    'Models a shelf supported at both ends and adds its own weight to the load. Stiffness comes from Wood Handbook averages for clear, dry wood; real boards often differ by 20% or more. Panels use the midpoint of the handbook’s ranges, and the cautious creep setting suits them better. Edging is a strip glued along the front, flush with the top, and counted as part of the shelf depth. The long-term limit of 0.03 in per foot (2.5 mm per m) is about where sag becomes visible. Fixed ends assume the joints can’t rotate at all, which real shelves rarely achieve.',
  tags: [
    'shelf sag',
    'bookshelf',
    'sagulator',
    'shelf span',
    'shelf deflection',
    'creep',
    'shelf edging',
    'how far can a shelf span',
    'will my shelf sag',
  ],
  equation:
    'δ = k × W × L³ ÷ EI\nk = 5/384 (uniform) or 1/48 (center); 1/384 or 1/192 with fixed ends\nEI = E × b × t³ ÷ 12, or the combined stiffness with edging\nlong-term sag = δ × creep factor',
  sources: [
    handbook('Table 5–3b, Table 12–1, and creep in Ch. 5'),
    handbook('Ch. 9, Table 9–1 and creep deflections'),
    {
      title: 'WoodBin, The Sagulator (visible sag and typical loads)',
      url: 'https://woodbin.com/calcs/sagulator/',
    },
  ],
  caution:
    'An estimate for appearance only. It doesn’t check whether the shelf, pins, brackets, or wall fixings can safely carry the load. Don’t use it for structural work or anything people stand or sit on.',
  inputs: {
    units: unitsInput(),
    span: sized('Span between supports', [6, 240], [150, 6000]),
    material: f.choice<Species | Panel | 'custom'>({
      label: 'Shelf material',
      options: { ...speciesOptions, ...panelOptions, custom: 'Other (enter stiffness)' },
      default: 'redOak',
    }),
    customModulus: maybe('Modulus of elasticity', [0.05, 50], [0.3, 350], {
      in: MODULUS,
      when: { material: 'custom' },
      help: 'From the maker’s data sheet. The shelf’s own weight is left out for custom materials.',
    }),
    thickness: sized('Thickness', [0.2, 6, 0.75], [5, 150, 19]),
    depth: sized('Depth, front to back', [2, 48, 11.25], [50, 1200, 280], {
      help: 'Including any edging.',
    }),
    load: sized('Load per length', [0.1, 500, 25], [0.1, 750, 37], {
      in: PER,
      help: 'A full bookshelf is about 20 to 40 lb/ft (30 to 60 kg/m).',
    }),
    loadAt: f.choice({
      label: 'Load placement',
      options: { uniform: 'Spread evenly', center: 'Same total weight at the center' },
      default: 'uniform',
    }),
    support: f.choice({
      label: 'Supports',
      options: { floating: 'Resting on pins or cleats', fixed: 'Fixed rigidly at both ends' },
      default: 'floating',
    }),
    creep: f.choice({
      label: 'Creep over time',
      options: {
        dry: '1.5× (usual allowance for dry wood)',
        double: '2× (cautious)',
        none: '1× (no creep)',
        custom: 'Custom factor',
      },
      default: 'dry',
    }),
    customCreep: f.optional(
      f.number({
        label: 'Creep factor',
        unit: '×',
        min: 1,
        max: 6,
        when: { creep: 'custom' },
        help: 'Long-term sag divided by initial sag.',
      }),
    ),
    edging: f.boolean({ label: 'Add front edging', default: false }),
    edgeMaterial: f.choice<Species>({
      label: 'Edging species',
      options: speciesOptions,
      default: 'redOak',
      when: { edging: true },
    }),
    edgeHeight: sized('Edging height', [0.2, 12, 1.5], [5, 300, 38], {
      when: { edging: true },
      help: 'Overall height of the strip, top to bottom.',
    }),
    edgeThickness: sized('Edging thickness', [0.1, 4, 0.75], [2, 100, 19], {
      when: { edging: true },
      help: 'Front to back.',
    }),
  },
  outputs: {
    longTerm: sizedOut('Long-term sag'),
    initial: sizedOut('Initial sag'),
    perLength: sizedOut('Long-term sag per length', { in: ['in/ft', 'mm/m'] }),
    verdict: f.text({ label: 'Appearance' }),
    maxSpan: sizedOut('Longest span within the limit', {
      help: 'Keeps long-term sag at or under 1/400 of the span with the same load per length.',
    }),
    maxLoad: sizedOut('Most load within the limit', { in: PER }),
    totalLoad: sizedOut('Total load on the shelf', { in: ['lb', 'kg'] }),
    selfWeight: maybeOut('Weight of the shelf', { in: ['lb', 'kg'] }),
    saved: f.optional(f.percent({ label: 'Sag saved by edging', decimals: 0 })),
    modulus: sizedOut('Modulus of elasticity used', { in: MODULUS }),
  },
  compute: (i) => {
    const us = i.units === 'imperial';
    const len = us ? 1 : 1 / MM_PER_IN; // input → in
    const per = us ? 1 / 12 : M_PER_FT / KG_PER_LB / 12; // input → lb/in
    const mass = us ? 1 : KG_PER_LB; // lb → output
    const stiff = us ? 1 : GPA_PER_MPSI; // million psi → output
    const [L, t, b, q] = [i.span * len, i.thickness * len, i.depth * len, i.load * per];
    const custom = i.material === 'custom';
    const [E, rho] =
      i.material === 'custom'
        ? [(need(i.customModulus, 'customModulus', 'modulus of elasticity') / stiff) * 1e6, 0]
        : stock(i.material);
    const creep =
      i.creep === 'custom' ? need(i.customCreep, 'customCreep', 'creep factor') : CREEP[i.creep];

    const plainEI = (E * b * t ** 3) / 12;
    const plainSelf = rho * b * t;
    let EI = plainEI;
    let self = plainSelf;
    if (i.edging) {
      const [h, w] = [i.edgeHeight * len, i.edgeThickness * len];
      check(h >= t - 1e-9, 'Make the edging at least as tall as the shelf is thick.', 'edgeHeight');
      check(w < b / 2, 'The edging must be thinner than half the shelf depth.', 'edgeThickness');
      const [E2, rho2] = stock(i.edgeMaterial);
      const parts = [
        { e: E, w: b - w, h: t },
        { e: E2, w, h },
      ];
      const ea = parts.reduce((s, p) => s + p.e * p.w * p.h, 0);
      const yc = parts.reduce((s, p) => s + (p.e * p.w * p.h * p.h) / 2, 0) / ea;
      EI = parts.reduce(
        (s, p) => s + p.e * ((p.w * p.h ** 3) / 12 + p.w * p.h * (p.h / 2 - yc) ** 2),
        0,
      );
      self = rho * (b - w) * t + rho2 * w * h;
    }
    const fixed = i.support === 'fixed';
    const ku = fixed ? 1 / 384 : 5 / 384;
    const kq = i.loadAt === 'center' ? (fixed ? 1 / 192 : 1 / 48) : ku;
    const sag = (x: number, load: number, own: number, ei: number) =>
      ((kq * load + ku * own) * x ** 4) / ei;
    const limit = 1 / 400;

    const initial = sag(L, q, self, EI);
    const longTerm = initial * creep;
    const ratio = longTerm / L;
    // Sag grows with L⁴, so the span that meets the limit follows directly.
    const maxSpan = L * Math.cbrt(limit / ratio);
    const room = (limit * L) / creep - sag(L, 0, self, EI);
    const maxLoad = Math.max(0, (room * EI) / (kq * L ** 4));
    return {
      longTerm: longTerm / len,
      initial: initial / len,
      perLength: ratio * (us ? 12 : 1000),
      verdict: ratio <= limit * (1 + 1e-9) ? 'Hard to notice' : 'Likely noticeable',
      maxSpan: maxSpan / len,
      maxLoad: maxLoad / per,
      totalLoad: q * L * mass,
      selfWeight: custom && !i.edging ? null : self * L * mass,
      saved: i.edging ? (1 - initial / sag(L, q, plainSelf, plainEI)) * 100 : null,
      modulus: (E / 1e6) * stiff,
    };
  },
  examples: [
    {
      title: '32 in red oak bookshelf',
      inputs: { span: 32 },
      outputs: {
        longTerm: 0.065393,
        initial: 0.043596,
        maxSpan: 34.224,
        maxLoad: 31.161,
        totalLoad: 66.667,
        selfWeight: 6.883,
      },
      tolerance: 0.01,
    },
    {
      title: 'Plywood shelf with oak edging',
      inputs: { span: 42, material: 'plywood', edging: true },
      outputs: {
        longTerm: 0.132618,
        initial: 0.088412,
        maxSpan: 38.855,
        maxLoad: 19.366,
        totalLoad: 87.5,
        selfWeight: 7.179,
      },
      tolerance: 0.01,
    },
    {
      title: 'Metric pine shelf with fixed ends',
      inputs: {
        units: 'metric',
        span: 900,
        material: 'whitePine',
        support: 'fixed',
        creep: 'double',
      },
      outputs: {
        longTerm: 0.957254,
        initial: 0.478627,
        maxSpan: 1196.633,
        maxLoad: 89.784,
        totalLoad: 33.3,
        selfWeight: 1.877,
      },
      tolerance: 0.05,
    },
    {
      title: 'MDF with custom creep and center load',
      inputs: { span: 30, material: 'mdf', loadAt: 'center', creep: 'custom', customCreep: 3 },
      outputs: {
        longTerm: 0.550339,
        initial: 0.183446,
        maxSpan: 15.438,
        maxLoad: 1.827,
        totalLoad: 62.5,
        selfWeight: 7.316,
      },
      tolerance: 0.01,
    },
    {
      title: 'Custom material, no creep',
      inputs: { span: 36, material: 'custom', customModulus: 1, creep: 'none' },
      outputs: {
        longTerm: 0.1152,
        initial: 0.1152,
        maxSpan: 33.156,
        maxLoad: 19.531,
        totalLoad: 75,
        selfWeight: null,
      },
      tolerance: 0.01,
    },
    {
      title: 'Metric custom material with edging',
      inputs: {
        units: 'metric',
        span: 1000,
        material: 'custom',
        customModulus: 8,
        edging: true,
        edgeMaterial: 'hardMaple',
      },
      outputs: {
        longTerm: 2.428565,
        initial: 1.619043,
        maxSpan: 1009.71,
        maxLoad: 38.103,
        totalLoad: 37,
        selfWeight: 0.509,
      },
      tolerance: 0.05,
    },
  ],
  refusals: [
    { inputs: { span: 36, material: 'custom' }, message: 'modulus' },
    { inputs: { span: 36, edging: true, edgeHeight: 0.5 }, message: 'at least as tall' },
  ],
});
