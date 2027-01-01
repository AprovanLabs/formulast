import { check, defineFormula, f } from 'formulast';
import { maybe, num, opt, out } from '../_shared/fields';
import { inFeet, lengthUnit, ROAD_CAUTION, station, stations } from '../_shared/survey';

const res = (label: string) => out(label, 'm', { decimals: 3, follows: inFeet });
const opt3 = (label: string) => maybe(label, 'm', { decimals: 3, follows: inFeet });

export default defineFormula({
  title: 'Vertical curve',
  summary: 'Gives elevations along a parabolic vertical curve and locates its high or low point.',
  about:
    'An equal-tangent parabolic curve eases the change between two grades that meet at the PVI. Grades are positive uphill in the direction of stationing, and lengths are measured horizontally. The high point of a crest or low point of a sag falls on the curve only when the grades have opposite signs. K is the length needed for each 1% change in grade, the measure design manuals use to set minimum curve lengths for sight distance.',
  tags: [
    'vertical curve',
    'parabolic curve',
    'crest curve',
    'sag curve',
    'k value',
    'high point',
    'road design',
    'surveying',
    'where is the low point',
  ],
  equation:
    'A = g₂ − g₁, r = A ÷ L\ny(x) = y BVC + g₁ x + r x² ÷ 2\nturning point x = −g₁ ÷ r\nmiddle offset e = A L ÷ 8\nK = L ÷ |A| (A in percent)',
  sources: [
    {
      title: 'TxDOT Roadway Design Manual, vertical alignment',
      url: 'https://www.txdot.gov/manuals/des/rdw/index.html',
    },
    { title: 'Ghilani and Wolf, Elementary Surveying, chapter on vertical curves' },
  ],
  caution: ROAD_CAUTION,
  inputs: {
    unit: lengthUnit,
    g1: f.percent({ label: 'Entering grade g₁', min: -30, max: 30, step: 0.1 }),
    g2: f.percent({ label: 'Leaving grade g₂', min: -30, max: 30, step: 0.1 }),
    length: num('Curve length', 'm', 1, 1e4, { follows: inFeet }),
    pvi: num('PVI station', 'm', 0, 1e7, {
      follows: inFeet,
      help: 'As a plain distance: 1250 for 1+250 or 12+50.',
    }),
    elevation: num('PVI elevation', 'm', -1e4, 1e5, { follows: inFeet }),
    every: num('Station interval', 'm', 0.1, 1e4, {
      default: 20,
      follows: { unit: { ft: { unit: 'ft', default: 50 } } },
    }),
    query: opt('Elevation at station', 'm', 0, 1e7, {
      follows: inFeet,
      help: 'Optional station on the curve.',
    }),
  },
  outputs: {
    turnElev: opt3('Elevation of high or low point'),
    turnAt: f.optional(f.text({ label: 'Station of high or low point' })),
    turnX: opt3('Distance from BVC to that point'),
    middle: res('Curve elevation at PVI'),
    kind: f.text({ label: 'Curve type' }),
    k: out('K value', 'm per %', { decimals: 1, follows: { unit: { ft: { unit: 'ft per %' } } } }),
    offset: res('Offset from PVI to curve'),
    bvc: f.text({ label: 'BVC station' }),
    bvcElev: res('BVC elevation'),
    evc: f.text({ label: 'EVC station' }),
    evcElev: res('EVC elevation'),
    asked: opt3('Elevation at the given station'),
    profile: f.table({
      label: 'Profile',
      columns: {
        at: out('Station distance', 'm', { decimals: 2, follows: inFeet }),
        label: f.text({ label: 'Station' }),
        elev: res('Curve'),
        grade: res('Tangent grades'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'profile',
    x: 'at',
    y: ['elev', 'grade'],
    title: 'Profile',
    scale: 'fit',
  },
  compute: ({ unit, g1, g2, length: L, pvi, elevation, every, query }) => {
    check(g1 !== g2, 'The two grades are equal, so there is no curve.', 'g2');
    const [a, b] = [g1 / 100, g2 / 100];
    const r = (b - a) / L;
    const s0 = pvi - L / 2;
    const y0 = elevation - (a * L) / 2;
    const y = (x: number) => y0 + a * x + (r * x * x) / 2;
    const tan = (x: number) => elevation + (x < L / 2 ? a : b) * (x - L / 2);
    const xt = -a / r;
    const turns = g1 * g2 < 0;
    if (query !== null)
      check(
        query >= s0 - 1e-9 && query <= s0 + L + 1e-9,
        'That station is off the curve. Pick one between BVC and EVC.',
        'query',
      );
    const list = stations(s0, s0 + L, every, 'every');
    for (const extra of turns ? [pvi, s0 + xt] : [pvi])
      if (!list.some((s) => Math.abs(s - extra) < 1e-6)) list.push(extra);
    list.sort((p, q) => p - q);
    return {
      turnElev: turns ? y(xt) : null,
      turnAt: turns ? station(s0 + xt, unit) : null,
      turnX: turns ? xt : null,
      middle: y(L / 2),
      kind: r < 0 ? 'Crest' : 'Sag',
      k: L / Math.abs(g2 - g1),
      offset: ((b - a) * L) / 8,
      bvc: station(s0, unit),
      bvcElev: y0,
      evc: station(s0 + L, unit),
      evcElev: elevation + (b * L) / 2,
      asked: query === null ? null : y(query - s0),
      profile: list.map((s) => ({
        at: s,
        label: station(s, unit),
        elev: y(s - s0),
        grade: tan(s - s0),
      })),
    };
  },
  examples: [
    {
      title: 'Crest curve, +3% to −2%',
      inputs: { g1: 3, g2: -2, length: 200, pvi: 1500, elevation: 250, query: 1450 },
      outputs: {
        turnX: 120,
        turnAt: '1+520.00',
        turnElev: 248.8,
        bvcElev: 247,
        evcElev: 248,
        middle: 248.75,
        k: 40,
        asked: 248.1875,
      },
    },
    {
      title: 'Sag curve in feet',
      inputs: { unit: 'ft', g1: -4, g2: 2, length: 600, pvi: 5000, elevation: 800 },
      outputs: { turnX: 400, turnAt: '51+00.00', turnElev: 804, offset: 4.5, kind: 'Sag' },
    },
    {
      title: 'Both grades uphill',
      inputs: { g1: 1, g2: 4, length: 60, pvi: 120, elevation: 50, every: 30 },
      outputs: {
        turnElev: null,
        k: 20,
        profile: [{ elev: 49.7 }, { elev: 50.225, grade: 50 }, { elev: 51.2 }],
      },
    },
  ],
  refusals: [{ inputs: { g1: 2, g2: 2, length: 100, pvi: 0, elevation: 0 }, message: 'equal' }],
});
