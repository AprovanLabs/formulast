import { defineFormula, f, sum } from 'formulast';
import { ACRE, FT, GAL, num, out, units, us } from '../_shared/fields';

export default defineFormula({
  title: 'Stormwater runoff',
  summary: 'Estimates peak runoff from a small catchment with the rational method.',
  about:
    'The rational method gives the peak flow that storm drains and small culverts are sized for. Use the rainfall intensity for a storm as long as the catchment’s time of concentration, read from local intensity–duration–frequency data. Split mixed ground into parts and their coefficients are averaged by area. Typical coefficients are 0.7 to 0.95 for roofs and pavement and 0.05 to 0.35 for lawns. The method suits catchments up to roughly 80 hectares (200 acres) and gives no runoff volume or hydrograph. Results use the exact unit conversion, which is about 0.8% above the rounded US form Q = CiA.',
  tags: [
    'rational method',
    'stormwater',
    'peak runoff',
    'runoff coefficient',
    'drainage',
    'storm drain',
    'hydrology',
    'hydraulics',
    'how much stormwater runoff',
  ],
  equation:
    'C = Σ(Cᵢ × Aᵢ) ÷ ΣAᵢ\nQ (m³/s) = C × i (mm/h) × A (ha) ÷ 360\nQ (ft³/s) = 1.008 × C × i (in/h) × A (acres)',
  sources: [
    { title: 'FHWA, Urban Drainage Design Manual, HEC-22, section on the rational method' },
    {
      title: 'ASCE and WEF, Design and Construction of Urban Stormwater Management Systems (1992)',
    },
  ],
  inputs: {
    units,
    intensity: num('Rainfall intensity', 'mm/h', 0.1, 1000, {
      follows: us('in/h', { min: 0.01, max: 40 }),
    }),
    parts: f.table({
      label: 'Catchment surfaces',
      min: 1,
      max: 30,
      columns: {
        name: f.text({ label: 'Surface', maxLength: 40, default: 'Surface' }),
        area: num('Area', 'ha', 0.0001, 1e4, { follows: us('acres') }),
        c: num('Runoff coefficient C', '', 0, 1, { step: 0.05 }),
      },
    }),
  },
  outputs: {
    peak: out('Peak runoff', 'm³/s', { follows: us('ft³/s') }),
    smaller: out('Peak runoff in smaller units', 'L/s', {
      decimals: 1,
      follows: us('US gal/min', { decimals: 0 }),
    }),
    composite: out('Composite runoff coefficient', '', { decimals: 3 }),
    total: out('Total area', 'ha', { follows: us('acres') }),
    effective: out('Effective impervious area C × A', 'ha', { follows: us('acres') }),
    warning: f.optional(f.text({ label: 'Note' })),
    shares: f.table({
      label: 'Contribution by surface',
      columns: {
        name: f.text({ label: 'Surface' }),
        flow: out('Runoff', 'm³/s', { follows: us('ft³/s') }),
        share: f.percent({ label: 'Share', decimals: 1 }),
      },
    }),
  },
  compute: ({ units: u, intensity, parts }) => {
    const imp = u === 'us';
    const total = sum(parts.map((p) => p.area));
    const effective = sum(parts.map((p) => p.area * p.c));
    // m³/s per unit of intensity × C × A
    const per = imp ? (0.0254 / 3600) * ACRE : (0.001 / 3600) * 1e4;
    const show = imp ? 1 / FT ** 3 : 1;
    const q = intensity * effective * per;
    return {
      peak: q * show,
      smaller: imp ? ((q * 1000) / GAL) * 60 : q * 1000,
      composite: effective / total,
      total,
      effective,
      warning:
        (imp ? (total * ACRE) / 1e4 : total) > 81
          ? 'This catchment is larger than the 80 ha (200 acres) usually advised for the rational method.'
          : null,
      shares:
        parts.length > 1
          ? parts.map((p) => ({
              name: p.name,
              flow: intensity * p.area * p.c * per * show,
              share: effective > 0 ? (100 * p.area * p.c) / effective : 0,
            }))
          : [],
    };
  },
  examples: [
    {
      title: 'Mixed commercial site',
      inputs: {
        intensity: 75,
        parts: [
          { name: 'Roofs', area: 0.8, c: 0.9 },
          { name: 'Parking', area: 1.5, c: 0.85 },
          { name: 'Lawn', area: 1.2, c: 0.2 },
        ],
      },
      outputs: { peak: 0.465625, composite: 0.638571429, total: 3.5 },
    },
    {
      title: 'Ten acres in US units',
      inputs: { units: 'us', intensity: 4, parts: [{ name: 'Site', area: 10, c: 0.5 }] },
      outputs: { peak: 20.1666667, smaller: 9051.42857 },
    },
    {
      title: 'One hectare at 36 mm/h',
      inputs: { intensity: 36, parts: [{ name: 'Roof', area: 1, c: 1 }] },
      outputs: { peak: 0.1, smaller: 100 },
    },
  ],
});
