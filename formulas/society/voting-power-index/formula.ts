import { check, defineFormula, f, gcd, sum } from 'formulast';
import { int, pct, text } from '../_shared/fields';

const LIMIT = 1000;
const WORK = 200000;
const rows = (xs: [string, number][]) => xs.map(([name, weight]) => ({ name, weight }));
const EEC = rows([
  ['France', 4],
  ['Germany', 4],
  ['Italy', 4],
  ['Belgium', 2],
  ['Netherlands', 2],
  ['Luxembourg', 1],
]);

export default defineFormula({
  title: 'Voting power index',
  summary:
    'Measures each member’s real influence in weighted voting with the Banzhaf and Shapley–Shubik indices.',
  about:
    'When members of a board, council, or shareholder meeting hold different numbers of votes, influence rarely matches vote share. The Banzhaf index counts the winning coalitions in which a member’s vote is decisive and reports each member’s share of those swings. The Shapley–Shubik index is the share of all orderings in which a member is the one who pushes the total to the quota. A dictator can pass a motion alone, a veto player is needed in every winning coalition, and a dummy is never decisive. Both indices assume members vote independently. A motion passes when support reaches the quota.',
  tags: [
    'banzhaf',
    'shapley shubik',
    'voting power',
    'weighted voting',
    'power index',
    'how much voting power do i have',
    'dummy voter',
    'veto power',
    'shareholder voting power',
    'voting methods',
  ],
  equation:
    'Banzhaf βᵢ = swingsᵢ ÷ Σ swings\nShapley–Shubik φᵢ = Σ |S|! (n − |S| − 1)! ÷ n!\nover coalitions S where w(S) < q ≤ w(S) + wᵢ',
  sources: [
    {
      title:
        'Shapley and Shubik, A method for evaluating the distribution of power in a committee system, American Political Science Review 48 (1954)',
      url: 'https://doi.org/10.2307/1951053',
    },
    {
      title:
        'Banzhaf, Weighted voting doesn’t work: a mathematical analysis, Rutgers Law Review 19 (1965)',
    },
  ],
  inputs: {
    members: f.table({
      label: 'Members',
      min: 2,
      max: 20,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40 }),
        weight: f.integer({ label: 'Votes', min: 1, max: 1e9 }),
      },
    }),
    quota: f.optional(
      f.integer({
        label: 'Votes needed to pass',
        help: 'Leave blank for a simple majority.',
        min: 1,
        max: 2e10,
      }),
    ),
  },
  outputs: {
    strongest: text('Most powerful', 'With Banzhaf power share.'),
    needed: int('Quota used'),
    total: int('Total votes'),
    winning: pct('Share of coalitions that win'),
    dummies: f.optional(text('Members with no power')),
    power: f.table({
      label: 'Power by member',
      columns: {
        name: text('Member'),
        share: pct('Vote share'),
        banzhaf: pct('Banzhaf'),
        shapley: pct('Shapley–Shubik'),
        swings: int('Swings'),
        role: text('Role'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'power',
    x: 'name',
    y: ['share', 'banzhaf', 'shapley'],
    title: 'Vote share and voting power',
  },
  compute: ({ members, quota }) => {
    const n = members.length;
    const total = sum(members.map((m) => m.weight));
    const q0 = quota ?? Math.floor(total / 2) + 1;
    check(q0 <= total, `The quota can’t exceed the ${total} votes available.`, 'quota');
    const g = members.reduce((a, m) => gcd(a, m.weight), 0);
    check(
      total / g <= LIMIT,
      `After removing common factors the votes total ${total / g}. Round them so the total is at most ${LIMIT}.`,
      'members',
    );
    const w = members.map((m) => m.weight / g);
    const q = Math.ceil(q0 / g);
    const W = total / g;
    // A pivot's predecessors hold q − x to q − 1 votes. When q is high it is
    // cheaper to count the members left out, who hold W − q − x + 1 to W − q.
    const flip = W - q + 1 < q;
    const L = flip ? W - q + 1 : q;
    const distinct = [...new Set(w)];
    check(
      distinct.length * n * L <= WORK,
      'This mix of members and votes is too large to count exactly. Use fewer members or round the votes.',
      'members',
    );
    // c[k * L + s]: coalitions of k members holding s votes.
    const c = new Float64Array((n + 1) * L);
    c[0] = 1;
    let reach = 0;
    w.forEach((x, i) => {
      const top = Math.min(reach, L - 1 - x);
      for (let k = i; k >= 0; k--) {
        const o = k * L;
        for (let s = top; s >= 0; s--) c[o + L + s + x] += c[o + s];
      }
      reach += x;
    });
    let inside = 0;
    for (let j = 0; j < c.length; j++) inside += c[j];
    const winning = flip ? inside : 2 ** n - inside;
    const fact = [1];
    for (let k = 1; k <= n; k++) fact.push(fact[k - 1] * k);
    const seen = new Map<number, { swings: number; ss: number }>();
    let d = new Float64Array(L);
    let prev = new Float64Array(L);
    for (const x of distinct) {
      let swings = 0;
      let ss = 0;
      const from = Math.max(0, L - x);
      for (let k = 0; k < n; k++) {
        const o = k * L;
        // Remove this member's coalitions from the counts.
        if (k === 0) for (let s = 0; s < L; s++) d[s] = c[s];
        else {
          [prev, d] = [d, prev];
          const cut = Math.min(x, L);
          for (let s = 0; s < cut; s++) d[s] = c[o + s];
          for (let s = cut; s < L; s++) d[s] = c[o + s] - prev[s - x];
        }
        let hit = 0;
        for (let s = from; s < L; s++) hit += d[s];
        swings += hit;
        // The weight k!(n−k−1)! is symmetric, so flipping leaves it unchanged.
        ss += (hit * fact[k] * fact[n - k - 1]) / fact[n];
      }
      seen.set(x, { swings, ss });
    }
    const all = w.map((x) => seen.get(x)!);
    const swings = sum(all.map((a) => a.swings));
    const dummies = members.filter((_, i) => all[i].swings === 0).map((m) => m.name);
    const most = Math.max(...all.map((a) => a.swings));
    const lead = members.filter((_, i) => all[i].swings === most).map((m) => m.name);
    const share = `${((most / swings) * 100).toFixed(1)}%`;
    return {
      strongest:
        lead.length === 1
          ? `${lead[0]} (${share})`
          : `${lead.length > 3 ? `${lead.length} members` : lead.join(', ')} (${share} each)`,
      needed: q0,
      total,
      winning: (winning / 2 ** n) * 100,
      dummies: dummies.length ? dummies.join(', ') : null,
      power: members.map((m, i) => ({
        name: m.name,
        share: (m.weight / total) * 100,
        banzhaf: (all[i].swings / swings) * 100,
        shapley: all[i].ss * 100,
        swings: all[i].swings,
        role:
          m.weight >= q0
            ? 'Dictator'
            : all[i].swings === 0
              ? 'Dummy'
              : total - m.weight < q0
                ? 'Veto'
                : 'Ordinary',
      })),
    };
  },
  examples: [
    {
      title: 'European Economic Community, 1958',
      inputs: { members: EEC, quota: 12 },
      outputs: {
        dummies: 'Luxembourg',
        power: [
          { swings: 10, banzhaf: 23.8095, shapley: 23.3333 },
          {},
          {},
          { swings: 6, banzhaf: 14.2857, shapley: 15 },
          {},
          { role: 'Dummy' },
        ],
      },
      tolerance: 0.0001,
    },
    {
      title: 'Banzhaf’s textbook game',
      inputs: {
        members: rows([
          ['A', 4],
          ['B', 3],
          ['C', 2],
          ['D', 1],
        ]),
        quota: 6,
      },
      outputs: { power: [{ swings: 5 }, { swings: 3 }, { swings: 3 }, { swings: 1 }] },
    },
    {
      title: 'Simple majority',
      inputs: {
        members: rows([
          ['A', 3],
          ['B', 2],
          ['C', 1],
          ['D', 1],
        ]),
      },
      outputs: {
        needed: 4,
        winning: 50,
        power: [{ shapley: 50 }, { shapley: 16.6667 }, { shapley: 16.6667 }, { shapley: 16.6667 }],
      },
      tolerance: 0.0001,
    },
    {
      title: 'A controlling shareholder',
      inputs: {
        members: rows([
          ['Founder', 700],
          ['Fund', 100],
          ['Staff', 100],
          ['Angel', 100],
        ]),
      },
      outputs: {
        needed: 501,
        power: [{ role: 'Dictator', banzhaf: 100 }, { role: 'Dummy' }, {}, {}],
      },
    },
    {
      title: 'Unanimity',
      inputs: {
        members: rows([
          ['A', 5],
          ['B', 3],
          ['C', 1],
        ]),
        quota: 9,
      },
      outputs: {
        winning: 12.5,
        power: [{ role: 'Veto', shapley: 33.3333 }, { role: 'Veto' }, { role: 'Veto' }],
      },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { members: EEC, quota: 18 }, message: 'exceed' }],
});
