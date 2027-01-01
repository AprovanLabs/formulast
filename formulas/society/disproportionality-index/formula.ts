import { check, defineFormula, f, sum } from 'formulast';
import { num, pct, text } from '../_shared/fields';

const rows = (xs: [string, number, number][]) =>
  xs.map(([name, votes, seats]) => ({ name, votes, seats }));

export default defineFormula({
  title: 'Disproportionality index',
  summary:
    'Measures how far seat shares depart from vote shares and counts the effective number of parties.',
  about:
    'The Gallagher index summarizes the gap between each party’s share of the vote and its share of seats on a scale from 0, perfect proportionality, to 100. Squaring the gaps gives large ones more weight. The Loosemore–Hanby index adds up the absolute gaps instead. The effective number of parties, from Laakso and Taagepera, counts parties weighted by size: two equal parties give 2. Enter raw counts or percentages; both columns are rescaled to total 100%. Lumping small parties into one “other” row distorts the results slightly, so list them separately when you can.',
  tags: [
    'gallagher index',
    'least squares index',
    'effective number of parties',
    'laakso taagepera',
    'loosemore hanby',
    'how proportional is an election',
    'disproportionality',
    'proportional representation',
    'election',
  ],
  equation:
    'Gallagher = √(½ Σ (vᵢ − sᵢ)²), in percentage points\nLoosemore–Hanby = ½ Σ |vᵢ − sᵢ|\neffective parties N = 1 ÷ Σ pᵢ²',
  sources: [
    {
      title:
        'Gallagher, Proportionality, disproportionality and electoral systems, Electoral Studies 10 (1991)',
      url: 'https://doi.org/10.1016/0261-3794(91)90004-C',
    },
    {
      title:
        'Laakso and Taagepera, “Effective” number of parties, Comparative Political Studies 12 (1979)',
      url: 'https://doi.org/10.1177/001041407901200101',
    },
    {
      title:
        'Loosemore and Hanby, The theoretical limits of maximum distortion, British Journal of Political Science 1 (1971)',
      url: 'https://doi.org/10.1017/S000712340000925X',
    },
  ],
  inputs: {
    parties: f.table({
      label: 'Results',
      help: 'Counts or percentages, applied consistently within each column.',
      min: 2,
      max: 100,
      columns: {
        name: f.text({ label: 'Party', maxLength: 40 }),
        votes: f.number({ label: 'Votes', min: 0, max: 1e10 }),
        seats: f.number({ label: 'Seats', min: 0, max: 1e6 }),
      },
    }),
  },
  outputs: {
    gallagher: num('Gallagher index', 2, '0 is perfectly proportional; 100 is the maximum.'),
    loosemore: num('Loosemore–Hanby index'),
    electoral: num('Effective number of parties (votes)'),
    parliamentary: num('Effective number of parties (seats)'),
    unrepresented: pct('Votes for parties with no seats'),
    gaps: f.table({
      label: 'By party',
      columns: {
        name: text('Party'),
        voteShare: pct('Vote share'),
        seatShare: pct('Seat share'),
        gap: num('Gap (points)', 1),
        ratio: f.optional(num('Seats ÷ votes')),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'gaps',
    x: 'name',
    y: ['voteShare', 'seatShare'],
    title: 'Vote share and seat share',
  },
  compute: ({ parties }) => {
    const V = sum(parties.map((p) => p.votes));
    const S = sum(parties.map((p) => p.seats));
    check(V > 0 && S > 0, 'Votes and seats must each total more than zero.', 'parties');
    let sq = 0;
    let abs = 0;
    let hv = 0;
    let hs = 0;
    let lost = 0;
    const gaps = parties.map((p) => {
      const v = p.votes / V;
      const s = p.seats / S;
      const d = (s - v) * 100;
      sq += d * d;
      abs += Math.abs(d);
      hv += v * v;
      hs += s * s;
      if (s === 0) lost += v;
      return {
        name: p.name,
        voteShare: v * 100,
        seatShare: s * 100,
        gap: d,
        ratio: v > 0 ? s / v : null,
      };
    });
    return {
      gallagher: Math.sqrt(sq / 2),
      loosemore: abs / 2,
      electoral: 1 / hv,
      parliamentary: 1 / hs,
      unrepresented: lost * 100,
      gaps,
    };
  },
  examples: [
    {
      title: 'Canada 2015',
      inputs: {
        parties: rows([
          ['Liberal', 39.47, 54.44],
          ['Conservative', 31.89, 29.29],
          ['NDP', 19.71, 13.02],
          ['Bloc Québécois', 4.66, 2.96],
          ['Green', 3.45, 0.29],
          ['Other', 0.82, 0],
        ]),
      },
      outputs: { gallagher: 12.0242, loosemore: 14.97, electoral: 3.336, parliamentary: 2.5 },
      tolerance: 0.001,
    },
    {
      title: 'Seat counts',
      inputs: {
        parties: rows([
          ['A', 42000, 64],
          ['B', 34000, 30],
          ['C', 14000, 4],
          ['D', 6000, 2],
          ['E', 4000, 0],
        ]),
      },
      outputs: {
        gallagher: 17.7764,
        loosemore: 22,
        electoral: 3.1566,
        parliamentary: 1.9936,
        unrepresented: 4,
      },
      tolerance: 0.001,
    },
    {
      title: 'Perfectly proportional',
      inputs: {
        parties: rows([
          ['A', 45, 45],
          ['B', 40, 40],
          ['C', 15, 15],
        ]),
      },
      outputs: { gallagher: 0, loosemore: 0, electoral: 2.5974 },
      tolerance: 0.001,
    },
    {
      title: 'One seat, two candidates',
      inputs: {
        parties: rows([
          ['A', 600, 1],
          ['B', 400, 0],
        ]),
      },
      outputs: { gallagher: 40, parliamentary: 1 },
    },
  ],
});
