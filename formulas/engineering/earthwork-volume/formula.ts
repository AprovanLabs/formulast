import { check, defineFormula, f } from 'formulast';
import { num, out, units, us } from '../_shared/fields';

const vol = (label: string) => out(label, 'm³', { decimals: 1, follows: us('yd³') });

export default defineFormula({
  title: 'Earthwork volume',
  summary: 'Totals cut and fill between cross sections and tracks the running earthwork balance.',
  about:
    'The average end area method multiplies the mean of two neighboring cross-section areas by the distance between them. It reads a little high where a section tapers to nothing. Cut is measured in place and fill as compacted. Shrinkage is the share of in-place volume lost when cut is compacted into fill, often 10 to 25% for common earth; enter a negative value for rock that bulks. Swell is the gain when cut is loosened for hauling. The mass diagram accumulates cut minus the in-place volume the fill consumes, so a falling end means borrow.',
  tags: [
    'earthwork',
    'cut and fill',
    'average end area',
    'mass haul',
    'cross sections',
    'shrinkage',
    'swell factor',
    'surveying',
    'road design',
    'how much cut and fill',
  ],
  equation:
    'V = L × (A₁ + A₂) ÷ 2\nfill in bank measure = fill ÷ (1 − shrinkage)\nloose cut = cut × (1 + swell)\nmass ordinate = Σ (cut − fill in bank measure)',
  sources: [
    { title: 'Ghilani and Wolf, Elementary Surveying, chapter on volumes' },
    { title: 'Caterpillar Performance Handbook, material density tables' },
  ],
  inputs: {
    units,
    sections: f.table({
      label: 'Cross sections',
      min: 2,
      max: 200,
      columns: {
        at: num('Station distance', 'm', -1e6, 1e7, { follows: us('ft') }),
        cut: num('Cut area', 'm²', 0, 1e6, { default: 0, follows: us('ft²') }),
        fill: num('Fill area', 'm²', 0, 1e6, { default: 0, follows: us('ft²') }),
      },
    }),
    shrink: f.percent({ label: 'Shrinkage, bank to compacted', min: -50, max: 60, default: 15 }),
    swell: f.percent({ label: 'Swell, bank to loose', min: 0, max: 100, default: 25 }),
  },
  outputs: {
    balance: out('Net excess (+) or shortfall (−), bank', 'm³', {
      decimals: 1,
      follows: us('yd³'),
    }),
    cutTotal: vol('Total cut, bank'),
    fillTotal: vol('Total fill, compacted'),
    fillBank: vol('Cut needed for the fill, bank'),
    loose: vol('Total cut, loose'),
    verdict: f.text({ label: 'Balance' }),
    length: out('Length covered', 'm', { decimals: 1, follows: us('ft') }),
    spans: f.table({
      label: 'Volumes by station',
      columns: {
        at: out('Station distance', 'm', { decimals: 1, follows: us('ft') }),
        cut: vol('Cut'),
        fill: vol('Fill'),
        mass: vol('Mass ordinate'),
      },
    }),
  },
  chart: { type: 'line', table: 'spans', x: 'at', y: ['mass'], title: 'Mass diagram' },
  compute: ({ units: u, sections, shrink, swell }) => {
    const k = u === 'us' ? 1 / 27 : 1;
    const keep = 1 - shrink / 100;
    let cutTotal = 0;
    let fillTotal = 0;
    let mass = 0;
    const spans = [{ at: sections[0].at, cut: 0, fill: 0, mass: 0 }];
    for (let i = 1; i < sections.length; i++) {
      const [a, b] = [sections[i - 1], sections[i]];
      const l = b.at - a.at;
      check(l > 0, `Row ${i + 1}: stations must increase down the table.`, 'sections');
      const cut = ((l * (a.cut + b.cut)) / 2) * k;
      const fill = ((l * (a.fill + b.fill)) / 2) * k;
      cutTotal += cut;
      fillTotal += fill;
      mass += cut - fill / keep;
      spans.push({ at: b.at, cut, fill, mass });
    }
    const fillBank = fillTotal / keep;
    const balance = cutTotal - fillBank;
    const even = Math.abs(balance) <= 1e-9 * Math.max(1, cutTotal);
    return {
      balance: even ? 0 : balance,
      cutTotal,
      fillTotal,
      fillBank,
      loose: cutTotal * (1 + swell / 100),
      verdict: even ? 'Balanced' : balance > 0 ? 'Excess material to waste' : 'Borrow needed',
      length: sections[sections.length - 1].at - sections[0].at,
      spans,
    };
  },
  examples: [
    {
      title: 'Road through a rise and a dip',
      inputs: {
        sections: [
          { at: 0, cut: 0, fill: 4 },
          { at: 20, cut: 12, fill: 0 },
          { at: 40, cut: 25, fill: 0 },
          { at: 60, cut: 8, fill: 6 },
          { at: 80, cut: 0, fill: 22 },
          { at: 100, cut: 0, fill: 10 },
        ],
      },
      outputs: {
        cutTotal: 900,
        fillTotal: 700,
        fillBank: 823.529412,
        balance: 76.470588,
        loose: 1125,
      },
    },
    {
      title: 'Two stations 100 ft apart',
      inputs: {
        units: 'us',
        shrink: 20,
        swell: 30,
        sections: [
          { at: 1000, cut: 54, fill: 0 },
          { at: 1100, cut: 108, fill: 27 },
        ],
      },
      outputs: { cutTotal: 300, fillTotal: 50, fillBank: 62.5, balance: 237.5, loose: 390 },
    },
    {
      title: 'Rock cut that bulks',
      inputs: {
        shrink: -25,
        swell: 50,
        sections: [
          { at: 0, cut: 10, fill: 12.5 },
          { at: 50, cut: 10, fill: 12.5 },
        ],
      },
      outputs: { balance: 0, verdict: 'Balanced', loose: 750 },
    },
  ],
  refusals: [{ inputs: { sections: [{ at: 10 }, { at: 5 }] }, message: 'increase' }],
});
