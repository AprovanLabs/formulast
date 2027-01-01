import { check, defineFormula, f } from 'formulast';
import { GAL, M, measure, must, unitsInput } from '../_shared/measures';

const FLOW = measure('m³/h', 'gal/min', (GAL * 60) / 1000);

export default defineFormula({
  title: 'Pool volume',
  summary: 'Estimates how much water a pool holds and the pump flow needed to turn it over.',
  about:
    'Multiplies the water surface by the average depth. A simple average of the shallow and deep ends suits an even slope; if most of the floor is shallow, enter the lengths of the flat sections. Above-ground ovals have straight sides and hold more than a true ellipse. Kidney pools use the trade approximation of 0.45 × (A + B) × length. Steps, benches, and rounded corners take up some volume. Turnover is the time to pump the whole volume through the filter. Home pools often run 8 to 12 hours, and the CDC model code for most public pools allows 6 at most.',
  tags: [
    'pool volume',
    'swimming pool',
    'pool gallons',
    'turnover rate',
    'pool pump',
    'kidney pool',
    'above ground pool',
    'how many gallons is my pool',
  ],
  equation:
    'rectangle = L × W; round = π D² ÷ 4; ellipse = π L W ÷ 4\nstraight-sided oval = W (L − W) + π W² ÷ 4\nkidney = 0.45 × (A + B) × L\nvolume = area × average depth\nflow = volume ÷ turnover time',
  sources: [
    {
      title: 'Whatcom County Health, Common Pool Calculations',
      url: 'https://www.whatcomcounty.us/DocumentCenter/View/113400/Common-Pool-Calculations',
    },
    {
      title: 'CDC, 2024 Model Aquatic Health Code, Table 4.7.1.10',
      url: 'https://www.cdc.gov/model-aquatic-health-code/media/pdfs/2024/11/5th-Ed-MAHC-Code-508.pdf',
    },
  ],
  inputs: {
    units: unitsInput('m, L', 'ft, gal'),
    shape: f.choice({
      label: 'Shape',
      default: 'rect',
      options: {
        rect: 'Rectangle',
        round: 'Round',
        oval: 'Oval with straight sides',
        ellipse: 'Ellipse',
        kidney: 'Kidney',
      },
    }),
    length: M.m.need('Length or diameter', 0.5, 200),
    width: M.m.opt('Width', 0.5, 200, {
      when: { shape: ['rect', 'oval', 'ellipse', 'kidney'] },
      help: 'For a kidney pool, the widest point of the larger end.',
    }),
    widthB: M.m.opt('Width of the smaller end', 0.5, 200, { when: { shape: 'kidney' } }),
    shallow: M.m.need('Depth at the shallow end', 0.1, 20),
    deep: M.m.opt('Depth at the deep end', 0.1, 20, { help: 'Leave blank for a flat floor.' }),
    flatShallow: M.m.def('Length of flat shallow section', 0, 0, 0, 200, {
      when: { shape: 'rect' },
      advanced: true,
    }),
    flatDeep: M.m.def('Length of flat deep section', 0, 0, 0, 200, {
      when: { shape: 'rect' },
      advanced: true,
    }),
    turnover: f.number({ label: 'Turnover time', unit: 'h', min: 0.25, max: 48, default: 8 }),
  },
  outputs: {
    volume: M.liters.out('Water volume', 0),
    other: measure('gal', 'm³', 1).out('Volume in US gallons', 0, {
      usLabel: 'Volume in cubic meters',
      decimals: 1,
    }),
    flow: FLOW.out('Pump flow for turnover', 1),
    depth: M.m.out('Average depth', 2),
    area: M.area.out('Surface area', 1),
  },
  compute: (i) => {
    const u = i.units;
    const m = (v: number) => M.m.si(v, u);
    const l = m(i.length);
    const w = i.shape === 'round' ? l : m(must(i.width, 'width', 'width'));
    let area = l * w;
    if (i.shape === 'round' || i.shape === 'ellipse') area = (Math.PI * l * w) / 4;
    if (i.shape === 'oval') {
      check(w <= l, 'The length must be at least the width.', 'length');
      area = w * (l - w) + (Math.PI * w * w) / 4;
    }
    if (i.shape === 'kidney')
      area = 0.45 * (w + m(must(i.widthB, 'widthB', 'width of the smaller end'))) * l;
    const s = m(i.shallow);
    const d = i.deep === null ? s : m(i.deep);
    check(d >= s, 'The deep end must be at least as deep as the shallow end.', 'deep');
    const fs = m(i.flatShallow);
    const fd = m(i.flatDeep);
    check(fs + fd <= l + 1e-9, 'The flat sections are longer than the pool.', 'flatShallow');
    const depth = (fs * s + fd * d + (Math.max(0, l - fs - fd) * (s + d)) / 2) / l;
    const v = area * depth;
    return {
      volume: M.liters.show(v * 1000, u),
      other: u === 'imperial' ? v : (v * 1000) / GAL,
      flow: FLOW.show(v / i.turnover, u),
      depth: M.m.show(depth, u),
      area: M.area.show(area, u),
    };
  },
  examples: [
    {
      title: '32 × 16 ft pool sloping 3 to 8 ft',
      inputs: { units: 'imperial', length: 32, width: 16, shallow: 3, deep: 8 },
      // 2816 ft³ × 1728/231
      outputs: { volume: 21065.14, depth: 5.5, flow: 43.8857 },
      tolerance: 0.01,
    },
    {
      title: '24 ft round above-ground pool',
      inputs: { units: 'imperial', shape: 'round', length: 24, shallow: 4 },
      outputs: { volume: 13536.43, area: 452.389 },
      tolerance: 0.01,
    },
    {
      title: 'Kidney pool',
      inputs: {
        units: 'imperial',
        shape: 'kidney',
        length: 30,
        width: 16,
        widthB: 8,
        shallow: 3.5,
        deep: 5,
      },
      outputs: { area: 324, volume: 10300.68 },
      tolerance: 0.01,
    },
    {
      title: 'Straight-sided oval',
      inputs: { shape: 'oval', length: 8, width: 4, shallow: 1.2, turnover: 6 },
      outputs: { area: 28.5664, volume: 34279.6, flow: 5.71327 },
      tolerance: 0.1,
    },
    {
      title: 'Ellipse',
      inputs: { shape: 'ellipse', length: 10, width: 5, shallow: 1.5 },
      outputs: { volume: 58904.9, other: 15561.0 },
      tolerance: 0.1,
    },
    {
      title: 'Long shallow end',
      inputs: { length: 10, width: 5, shallow: 1, deep: 2, flatShallow: 5, flatDeep: 2 },
      // (5 + 4 + 4.5)/10
      outputs: { depth: 1.35, volume: 67500, flow: 8.4375 },
    },
  ],
  refusals: [
    { inputs: { length: 10, width: 5, shallow: 2, deep: 1 }, message: 'deep end' },
    { inputs: { shape: 'kidney', length: 10, width: 5, shallow: 1 }, message: 'smaller end' },
  ],
});
