import { check, defineFormula, f, sum } from 'formulast';
import { int, num, pct, text } from '../_shared/fields';

type Method = 'dhondt' | 'sainte' | 'modified' | 'hill' | 'hare' | 'droop';
const NAMES: Record<Method, string> = {
  dhondt: 'D’Hondt (Jefferson)',
  sainte: 'Sainte-Laguë (Webster)',
  modified: 'Modified Sainte-Laguë',
  hill: 'Huntington–Hill',
  hare: 'Largest remainder, Hare quota',
  droop: 'Largest remainder, Droop quota',
};
const METHODS = Object.keys(NAMES) as Method[];

function allocate(v: number[], seats: number, m: Method, first: number) {
  const s = v.map(() => 0);
  let tie = false;
  const total = sum(v);
  if (m === 'hare' || m === 'droop') {
    const quota = m === 'hare' ? total / seats : Math.floor(total / (seats + 1)) + 1;
    // Remainders scaled by the number of seats stay whole numbers under Hare.
    const scale = m === 'hare' ? seats : 1;
    const unit = m === 'hare' ? total : quota;
    const rem = v.map((x, i) => {
      s[i] = Math.floor((x * scale) / unit);
      if ((s[i] + 1) * unit <= x * scale) s[i]++;
      if (s[i] * unit > x * scale) s[i]--;
      return x * scale - s[i] * unit;
    });
    const left = seats - sum(s);
    const order = v.map((_, i) => i).sort((a, b) => rem[b] - rem[a] || v[b] - v[a] || a - b);
    if (left > v.length || (left > 0 && rem[order[left - 1]] === 0)) return null;
    for (let k = 0; k < left; k++) s[order[k]]++;
    if (left > 0 && left < v.length && rem[order[left - 1]] === rem[order[left]]) tie = true;
    return { s, quota, tie };
  }
  const div = (k: number) =>
    m === 'dhondt'
      ? k + 1
      : m === 'hill'
        ? Math.sqrt(k * (k + 1))
        : m === 'modified' && k === 0
          ? first
          : 2 * k + 1;
  // Positive when a's quotient for seat ka beats b's for seat kb.
  const cmp = (a: number, ka: number, b: number, kb: number) => {
    const da = div(ka);
    const db = div(kb);
    if (da === 0 || db === 0) return da === db ? 0 : da === 0 ? 1 : -1;
    return v[a] * db - v[b] * da;
  };
  const before = (a: number, b: number) => v[a] > v[b] || (v[a] === v[b] && a < b);
  // Start close to the answer, then move seats until no swap improves it.
  let given = 0;
  v.forEach((x, i) => {
    s[i] = Math.floor((x / total) * seats);
    if (m === 'hill') s[i] = Math.max(1, s[i]);
    given += s[i];
  });
  const best = () => {
    let b = 0;
    for (let i = 1; i < v.length; i++) {
      const c = cmp(i, s[i], b, s[b]);
      if (c > 0 || (c === 0 && before(i, b))) b = i;
    }
    return b;
  };
  const worst = () => {
    let w = -1;
    for (let i = 0; i < v.length; i++) {
      if (s[i] === 0) continue;
      if (w < 0) {
        w = i;
        continue;
      }
      const c = cmp(i, s[i] - 1, w, s[w] - 1);
      if (c < 0 || (c === 0 && before(w, i))) w = i;
    }
    return w;
  };
  for (; given < seats; given++) s[best()]++;
  for (; given > seats; given--) s[worst()]--;
  for (let guard = 0; guard < seats; guard++) {
    const b = best();
    const w = worst();
    if (b === w) break;
    const c = cmp(b, s[b], w, s[w] - 1);
    if (c < 0 || (c === 0 && before(w, b))) break;
    s[b]++;
    s[w]--;
  }
  const b = best();
  const w = worst();
  tie = b !== w && cmp(b, s[b], w, s[w] - 1) === 0;
  return { s, quota: null, tie };
}

const rows = (xs: [string, number][]) => xs.map(([name, votes]) => ({ name, votes }));
const FOUR = rows([
  ['A', 100000],
  ['B', 80000],
  ['C', 30000],
  ['D', 20000],
]);
const SIX = rows([
  ['Yellow', 47000],
  ['White', 16000],
  ['Red', 15800],
  ['Green', 12000],
  ['Blue', 6100],
  ['Pink', 3100],
]);
const won = (xs: number[]) => xs.map((seats) => ({ seats }));

export default defineFormula({
  title: 'Seat apportionment',
  summary: 'Divides seats among parties or regions in proportion to votes or population.',
  about:
    'Highest averages methods hand out seats one at a time to the party with the largest quotient. D’Hondt divides by 1, 2, 3 and favors larger parties. Sainte-Laguë divides by 1, 3, 5 and is close to neutral; its modified form raises the first divisor to keep out very small parties. Huntington–Hill, used for the US House, gives every group one seat first. Largest remainder methods award a seat per full quota and give leftover seats to the biggest remainders. Parties below the threshold are dropped before seats are shared. An exact tie for the last seat goes to the larger party, then to the one listed first.',
  tags: [
    'dhondt',
    "d'hondt method",
    'sainte lague',
    'largest remainder',
    'hare quota',
    'how many seats does each get',
    'droop quota',
    'proportional representation',
    'huntington hill',
    'election',
  ],
  equation:
    'D’Hondt: V ÷ (s + 1)\nSainte-Laguë: V ÷ (2s + 1)\nHuntington–Hill: V ÷ √(s(s + 1))\nHare quota = total ÷ seats\nDroop quota = floor(total ÷ (seats + 1)) + 1',
  sources: [
    {
      title:
        'Pukelsheim, Proportional Representation: Apportionment Methods and Their Applications, 2nd ed. (2017)',
      url: 'https://doi.org/10.1007/978-3-319-64707-4',
    },
    {
      title: 'US Census Bureau, Computing apportionment',
      url: 'https://www.census.gov/topics/public-sector/congressional-apportionment/about/computing.html',
    },
  ],
  inputs: {
    parties: f.table({
      label: 'Parties or regions',
      min: 1,
      max: 60,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40 }),
        votes: f.integer({ label: 'Votes or people', min: 0, max: 1e10 }),
      },
    }),
    seats: f.integer({ label: 'Seats to fill', min: 1, max: 1000 }),
    method: f.choice({ label: 'Method', default: 'dhondt', options: NAMES }),
    first: f.number({
      label: 'First divisor',
      help: '1.4 in Norway, 1.2 in Sweden since 2018.',
      min: 1,
      max: 3,
      default: 1.4,
      step: 0.1,
      when: { method: 'modified' },
    }),
    threshold: f.percent({
      label: 'Threshold',
      help: 'Minimum share of all votes needed to win seats.',
      min: 0,
      max: 50,
      default: 0,
    }),
  },
  outputs: {
    leader: text('Most seats'),
    majority: int('Seats for a majority'),
    quota: f.optional(num('Quota', 2, 'Votes per seat.')),
    excluded: f.optional(pct('Votes excluded by the threshold')),
    note: f.optional(text('Tie')),
    allocation: f.table({
      label: 'Allocation',
      columns: {
        name: text('Name'),
        seats: int('Seats'),
        voteShare: pct('Vote share'),
        seatShare: pct('Seat share'),
        exact: num('Exact share of seats'),
      },
    }),
    compare: f.table({
      label: 'Under each method',
      columns: {
        name: text('Name'),
        dhondt: int('D’Hondt'),
        sainte: int('Sainte-Laguë'),
        modified: int('Modified S-L'),
        hill: f.optional(int('Huntington–Hill')),
        hare: int('Hare'),
        droop: f.optional(int('Droop')),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'allocation',
    x: 'name',
    y: ['voteShare', 'seatShare'],
    title: 'Vote share and seat share',
  },
  compute: (i) => {
    const total = sum(i.parties.map((p) => p.votes));
    check(total > 0, 'Enter some votes.', 'parties');
    const ok = i.parties.map((p) => p.votes > 0 && p.votes * 100 >= i.threshold * total);
    const idx = i.parties.map((_, k) => k).filter((k) => ok[k]);
    check(idx.length > 0, 'No party reaches the threshold.', 'threshold');
    const v = idx.map((k) => i.parties[k].votes);
    const kept = sum(v);
    const run = (m: Method) =>
      m === 'hill' && i.seats < v.length ? null : allocate(v, i.seats, m, i.first);
    check(
      i.method !== 'hill' || i.seats >= v.length,
      `Huntington–Hill needs at least one seat per group (${v.length}).`,
      'seats',
    );
    const spread = (s: number[]) => {
      const out = i.parties.map(() => 0);
      idx.forEach((k, j) => {
        out[k] = s[j];
      });
      return out;
    };
    const r = run(i.method);
    check(r, 'There are too few votes to fill every seat with the Droop quota.', 'seats');
    const s = spread(r.s);
    const all = Object.fromEntries(
      METHODS.map((m) => {
        const a = run(m);
        return [m, a && spread(a.s)];
      }),
    ) as Record<Method, number[] | null>;
    const most = Math.max(...s);
    const lead = i.parties.filter((_, k) => s[k] === most).map((p) => p.name);
    return {
      leader:
        lead.length > 1
          ? `${lead.length > 4 ? `${lead.length} groups` : lead.join(', ')} (${most} each)`
          : `${lead[0]} (${most})`,
      majority: Math.floor(i.seats / 2) + 1,
      quota: r.quota,
      excluded: i.threshold > 0 ? ((total - kept) / total) * 100 : null,
      note: r.tie ? 'The last seat was decided by an exact tie.' : null,
      allocation: i.parties.map((p, k) => ({
        name: p.name,
        seats: s[k],
        voteShare: (p.votes / total) * 100,
        seatShare: (s[k] / i.seats) * 100,
        exact: ok[k] ? (p.votes / kept) * i.seats : 0,
      })),
      compare: i.parties.map((p, k) => ({
        name: p.name,
        dhondt: all.dhondt![k],
        sainte: all.sainte![k],
        modified: all.modified![k],
        hill: all.hill ? all.hill[k] : null,
        hare: all.hare![k],
        droop: all.droop ? all.droop[k] : null,
      })),
    };
  },
  examples: [
    {
      title: 'D’Hondt with eight seats',
      inputs: { parties: FOUR, seats: 8 },
      outputs: { allocation: won([4, 3, 1, 0]), majority: 5 },
    },
    {
      title: 'Sainte-Laguë with eight seats',
      inputs: { parties: FOUR, seats: 8, method: 'sainte' },
      outputs: { allocation: won([3, 3, 1, 1]), leader: 'A, B (3 each)' },
    },
    {
      title: 'Modified Sainte-Laguë',
      inputs: { parties: FOUR, seats: 8, method: 'modified' },
      outputs: { allocation: won([4, 3, 1, 0]) },
    },
    {
      title: 'Hare quota with eleven seats',
      inputs: { parties: SIX, seats: 11, method: 'hare' },
      outputs: { quota: 9090.909, allocation: won([5, 2, 2, 1, 1, 0]) },
      tolerance: 0.001,
    },
    {
      title: 'Droop quota',
      inputs: { parties: FOUR, seats: 8, method: 'droop' },
      outputs: { quota: 25556, allocation: won([4, 3, 1, 0]) },
    },
    {
      title: 'Huntington–Hill',
      inputs: { parties: SIX, seats: 11, method: 'hill' },
      outputs: { allocation: won([4, 2, 2, 1, 1, 1]) },
    },
    {
      title: 'A 10% threshold',
      inputs: { parties: SIX, seats: 11, threshold: 10 },
      outputs: { excluded: 9.2, allocation: won([6, 2, 2, 1, 0, 0]) },
    },
  ],
  refusals: [{ inputs: { parties: FOUR, seats: 3, method: 'hill' }, message: 'at least one seat' }],
});
