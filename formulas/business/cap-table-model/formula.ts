import { check, defineFormula, f, sum } from 'formulast';
import { currencyInput, inCurrency } from 'formulast/lib/money';
import { priceRound, type Terms } from './round';

const cash = (label: string, min: number, more: object = {}) =>
  f.money({ label, min, max: 1e11, follows: inCurrency(), ...more });
const money = (label: string, help?: string) =>
  f.money({ label, help, decimals: 0, follows: inCurrency() });
const perShare = (label: string) => f.money({ label, decimals: 4, follows: inCurrency() });
const pct = (label: string, help?: string) => f.percent({ label, help, decimals: 2 });
const shares = (label: string) => f.number({ label, decimals: 0 });
const POOL_HELP =
  'Unissued pool wanted after the round, as a share of the company. Unused options already in the pool count toward it.';

function unique(names: string[], what: string, field: string, fallback: (i: number) => string) {
  const seen = new Set<string>();
  return names.map((raw, i) => {
    const name = raw.trim() || fallback(i);
    const k = name.toLowerCase();
    check(!seen.has(k), `Two ${what} are named "${name}". Give each its own name.`, field);
    seen.add(k);
    return name;
  });
}

type Group = 'founder' | 'granted' | 'pool' | 'safe' | 'investor';
const GROUP: Record<Group, string> = {
  founder: 'Founders',
  granted: 'Granted options',
  pool: 'Unissued pool',
  safe: 'SAFE holders',
  investor: 'Investors',
};
interface Holder {
  name: string;
  group: Group;
  count: number;
  paid: number;
}

const FOUNDERS = [
  { name: 'Maya', shares: 4500000 },
  { name: 'Theo', shares: 3500000 },
];
const SOLO = [{ name: 'Founders', shares: 9000000 }];

export default defineFormula({
  title: 'Cap table model',
  summary:
    'Follows ownership through post-money SAFEs and several priced rounds with option pool top-ups.',
  about:
    'Start with the founders’ shares and the option pool, add any SAFEs, then the priced rounds in order. SAFEs follow the Y Combinator post-money form and convert in the first priced round. A capped SAFE buys its amount divided by its cap of the capitalization that includes existing options, the existing pool, and every converting SAFE, but not the new money or the pool top-up. Each SAFE takes the lower of its cap price and its discounted price. In each round the unissued pool is topped up to the target share of the post-round company, counting what is already unused. By default the top-up sits inside the pre-money valuation. Share counts are unrounded and fully diluted. Pro rata rights, MFN clauses, interest, and liquidation preferences are left out.',
  tags: [
    'cap table',
    'capitalization table',
    'dilution',
    'post-money safe',
    'option pool shuffle',
    'startup funding',
    'series a',
    'pro forma cap table',
    'how much will founders own',
    'how diluted will i be',
  ],
  equation:
    'SAFE price = min(cap ÷ C, P × (1 − discount)), C = existing shares + all SAFE shares\nP = pre-money ÷ (C + top-up A)\nT = C + A + investment ÷ P\nA = max(0, target × T − unissued pool)\nso T = (C − unissued) ÷ (1 − investment ÷ post-money − target)',
  sources: [
    {
      title: 'Y Combinator, The SAFE financing documents and Post-Money Safe User Guide',
      url: 'https://www.ycombinator.com/documents',
    },
  ],
  caution:
    'A simplified planning model. Paper values ignore liquidation preferences, and your signed documents control the actual numbers.',
  steps: [
    {
      title: 'Founders and team',
      help: 'Who holds shares and options today.',
      inputs: ['founders', 'granted', 'unissued'],
      outputs: ['startShare'],
    },
    {
      title: 'SAFEs',
      help: 'Post-money SAFEs that convert in the first priced round. Remove them all if there are none.',
      inputs: ['safes'],
      outputs: ['safeRaised', 'safeShare'],
    },
    {
      title: 'First priced round',
      inputs: ['roundName', 'preMoney', 'investment', 'poolTarget', 'poolTiming'],
      outputs: ['firstPrice', 'effective'],
    },
    {
      title: 'Later rounds',
      help: 'Rounds in the order they happen.',
      inputs: ['later', 'currency'],
      outputs: ['founderShare', 'raised'],
    },
  ],
  inputs: {
    founders: f.table({
      label: 'Founders',
      min: 1,
      max: 12,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40 }),
        shares: f.number({ label: 'Shares', min: 1, max: 1e10 }),
      },
    }),
    granted: f.number({
      label: 'Options already granted',
      unit: 'shares',
      min: 0,
      max: 1e10,
      default: 0,
      help: 'Include promised options.',
    }),
    unissued: f.number({
      label: 'Unissued option pool',
      unit: 'shares',
      min: 0,
      max: 1e10,
      default: 0,
    }),
    safes: f.table({
      label: 'SAFEs',
      max: 15,
      default: [],
      columns: {
        name: f.text({ label: 'Investor', maxLength: 40, default: '' }),
        amount: cash('Amount', 1),
        cap: cash('Post-money cap', 0, { default: 0, help: '0 for no cap.' }),
        discount: f.percent({ label: 'Discount', min: 0, max: 90, default: 0 }),
      },
    }),
    roundName: f.text({ label: 'Round name', maxLength: 30, default: 'Seed' }),
    preMoney: cash('Pre-money valuation', 1),
    investment: cash('New investment', 1),
    poolTarget: f.percent({
      label: 'Option pool target',
      min: 0,
      max: 40,
      default: 10,
      help: POOL_HELP,
    }),
    poolTiming: f.choice({
      label: 'Pool top-ups count',
      default: 'pre',
      options: { pre: 'In the pre-money', post: 'After the new money' },
      help: 'Applies to every round. Investors usually ask for the pre-money.',
      advanced: true,
    }),
    later: f.table({
      label: 'Later rounds',
      max: 8,
      default: [],
      columns: {
        name: f.text({ label: 'Round', maxLength: 30, default: '' }),
        preMoney: cash('Pre-money', 1),
        investment: cash('Investment', 1),
        pool: f.percent({ label: 'Pool target', min: 0, max: 40, default: 10 }),
      },
    }),
    currency: currencyInput(),
  },
  outputs: {
    founderShare: pct('Founders’ ownership at the end'),
    founderValue: money('Paper value of founders’ shares'),
    raised: money('Total raised'),
    valuation: money('Final post-money valuation'),
    price: perShare('Final price per share'),
    totalShares: shares('Total shares at the end'),
    startShare: pct('Founders’ ownership at the start'),
    safeRaised: f.optional(money('Raised on SAFEs')),
    safeShare: f.optional(
      pct(
        'SAFE holders just before the round',
        'Their share once converted, before new money and any top-up.',
      ),
    ),
    firstPrice: perShare('First round price per share'),
    effective: money(
      'Effective pre-money of first round',
      'What the shares that existed before the SAFEs are worth at the round price.',
    ),
    capTable: f.table({
      label: 'Final cap table',
      columns: {
        holder: f.text({ label: 'Holder' }),
        group: f.text({ label: 'Group' }),
        count: shares('Shares'),
        share: pct('Ownership'),
        value: money('Paper value'),
        paid: f.optional(money('Invested')),
      },
    }),
    rounds: f.table({
      label: 'Rounds',
      columns: {
        round: f.text({ label: 'Round' }),
        price: perShare('Price'),
        postMoney: money('Post-money'),
        investors: pct('New investors'),
        topUp: shares('Pool top-up'),
        pool: pct('Unissued pool'),
        founders: pct('Founders'),
      },
    }),
    conversions: f.table({
      label: 'SAFE conversions',
      columns: {
        holder: f.text({ label: 'Investor' }),
        basis: f.text({ label: 'Basis' }),
        at: perShare('Price'),
        count: shares('Shares'),
        share: pct('After first round'),
      },
    }),
    history: f.grid({
      label: 'Ownership by holder at each stage',
      labels: true,
      of: f.percent({ label: 'Ownership', decimals: 2 }),
    }),
    groups: f.hidden(f.grid({ label: 'Ownership by group', labels: true, of: pct('Ownership') })),
  },
  chart: [{ type: 'bar', table: 'groups', stacked: true, title: 'Ownership at each stage' }],
  compute: (i) => {
    const fnames = unique(
      i.founders.map((h) => h.name),
      'founders',
      'founders',
      (k) => `Founder ${k + 1}`,
    );
    const snames = unique(
      i.safes.map((s) => s.name),
      'SAFEs',
      'safes',
      (k) => `SAFE ${k + 1}`,
    );
    const [first] = unique([i.roundName], 'rounds', 'roundName', () => 'Seed');
    const rnames = unique(
      [first, ...i.later.map((r) => r.name)],
      'rounds',
      'later',
      (k) => `Round ${k + 1}`,
    );
    const terms: Terms[] = [
      {
        name: first,
        preMoney: i.preMoney,
        investment: i.investment,
        pool: i.poolTarget / 100,
        field: 'poolTarget',
      },
      ...i.later.map((r, k) => ({
        name: rnames[k + 1],
        preMoney: r.preMoney,
        investment: r.investment,
        pool: r.pool / 100,
        field: 'later',
      })),
    ];

    const held: Holder[] = i.founders.map((h, k) => ({
      name: fnames[k],
      group: 'founder',
      count: h.shares,
      paid: 0,
    }));
    const owned = sum(held.map((h) => h.count));
    if (i.granted > 0)
      held.push({ name: GROUP.granted, group: 'granted', count: i.granted, paid: 0 });
    const pool: Holder = { name: GROUP.pool, group: 'pool', count: i.unissued, paid: 0 };
    held.push(pool);
    const start = owned + i.granted + i.unissued;

    const stages: string[] = [];
    const snaps: Map<Holder, number>[] = [];
    const snap = (label: string) => {
      const total = sum(held.map((h) => h.count));
      stages.push(label);
      snaps.push(new Map(held.map((h) => [h, (h.count / total) * 100])));
    };
    snap('Start');

    let total = start;
    let conversions: { holder: string; basis: string; at: number; count: number; share: number }[] =
      [];
    let safeShare: number | null = null;
    const rounds = terms.map((t, k) => {
      const safes = k === 0 ? i.safes : [];
      const r = priceRound(t, total, pool.count, safes, i.poolTiming === 'post');
      if (safes.length) {
        const made = sum(r.safes.map((s) => s.count));
        safeShare = (made / (total + made)) * 100;
        r.safes.forEach((s, m) => {
          held.push({ name: snames[m], group: 'safe', count: s.count, paid: safes[m].amount });
        });
        snap('SAFEs convert');
        conversions = r.safes.map((s, m) => ({
          holder: snames[m],
          basis: s.basis,
          at: s.at,
          count: s.count,
          share: (s.count / r.total) * 100,
        }));
      }
      pool.count += r.added;
      held.push({
        name: `${t.name} investors`,
        group: 'investor',
        count: r.bought,
        paid: t.investment,
      });
      total = sum(held.map((h) => h.count));
      snap(t.name);
      return {
        round: t.name,
        price: r.price,
        postMoney: r.postMoney,
        investors: (r.bought / total) * 100,
        topUp: r.added,
        pool: (pool.count / total) * 100,
        founders: (owned / total) * 100,
      };
    });
    const last = rounds[rounds.length - 1];
    const shown = held.filter((h) => h.count > 0);
    const safeRaised = sum(i.safes.map((s) => s.amount));

    // Up to eight series: fixed groups, then each round, with the tail folded together.
    const series: { name: string; of: Holder[] }[] = [];
    for (const g of ['founder', 'granted', 'pool', 'safe'] as Group[]) {
      const of = shown.filter((h) => h.group === g);
      if (of.length) series.push({ name: GROUP[g], of });
    }
    const inv = shown.filter((h) => h.group === 'investor');
    const room = 8 - series.length;
    inv.forEach((h, k) => {
      if (inv.length <= room || k < room - 1) series.push({ name: rnames[k], of: [h] });
      else if (k === room - 1) series.push({ name: 'Later rounds', of: inv.slice(k) });
    });

    return {
      founderShare: last.founders,
      founderValue: owned * last.price,
      raised: safeRaised + sum(terms.map((t) => t.investment)),
      valuation: last.postMoney,
      price: last.price,
      totalShares: total,
      startShare: (owned / start) * 100,
      safeRaised: i.safes.length ? safeRaised : null,
      safeShare,
      firstPrice: rounds[0].price,
      effective: start * rounds[0].price,
      capTable: shown.map((h) => ({
        holder: h.name,
        group: GROUP[h.group],
        count: h.count,
        share: (h.count / total) * 100,
        value: h.count * last.price,
        paid: h.paid > 0 ? h.paid : null,
      })),
      rounds,
      conversions,
      history: {
        columns: stages,
        labels: shown.map((h) => h.name),
        rows: shown.map((h) => snaps.map((s) => s.get(h) ?? 0)),
      },
      groups: {
        columns: series.map((s) => s.name),
        labels: stages,
        rows: snaps.map((s) => series.map((g) => sum(g.of.map((h) => s.get(h) ?? 0)))),
      },
    };
  },
  checks: {
    'Ownership totals 100% at every stage': (o) =>
      o.history.columns.every(
        (_, k) => Math.abs(sum(o.history.rows.map((r) => r[k])) - 100) < 1e-6,
      ),
    'Every round meets its pool target': (o, i) =>
      [i.poolTarget, ...i.later.map((r) => r.pool)].every((t, k) => o.rounds[k].pool >= t - 1e-6),
    'Founders never gain share': (o) =>
      o.rounds.every((r, k) => r.founders <= (k ? o.rounds[k - 1].founders : o.startShare) + 1e-9),
  },
  probes: [
    {
      safes: Array.from({ length: 15 }, (_, k) => ({
        name: `S${k}`,
        amount: 100000,
        cap: 14000000 + k * 500000,
        discount: 10 + k,
      })),
      poolTarget: 20,
      later: Array.from({ length: 8 }, (_, k) => ({
        name: `R${k}`,
        preMoney: 5e7 * (k + 1),
        investment: 1e7 * (k + 1),
        pool: 15,
      })),
    },
  ],
  examples: [
    {
      title: 'SAFEs, seed, Series A and B',
      inputs: {
        founders: FOUNDERS,
        granted: 500000,
        unissued: 500000,
        safes: [
          { name: 'Angel syndicate', amount: 500000, cap: 8000000 },
          { name: 'Pre-seed fund', amount: 1000000, cap: 12000000, discount: 20 },
        ],
        roundName: 'Seed',
        preMoney: 15000000,
        investment: 5000000,
        poolTarget: 10,
        later: [
          { name: 'Series A', preMoney: 40000000, investment: 12000000, pool: 12 },
          { name: 'Series B', preMoney: 120000000, investment: 30000000, pool: 10 },
        ],
      },
      outputs: {
        founderShare: 29.42641404,
        founderValue: 44139621.06,
        raised: 48500000,
        firstPrice: 1.282051282,
        safeShare: 15.41353383,
        rounds: [
          { founders: 51.28205128, topUp: 1060000 },
          { founders: 36.99320622, price: 2.404558405 },
          { founders: 29.42641404, topUp: 123574.8138 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'Discounts and an existing pool',
      inputs: {
        founders: SOLO,
        unissued: 1000000,
        safes: [
          { name: 'High cap', amount: 1000000, cap: 20000000, discount: 20 },
          { name: 'Discount only', amount: 500000, discount: 15 },
          { name: 'Low cap', amount: 400000, cap: 6000000, discount: 10 },
        ],
        preMoney: 12000000,
        investment: 4000000,
        poolTarget: 15,
      },
      outputs: {
        founderShare: 44.18374243,
        price: 0.7854887543,
        totalShares: 20369483.22,
        conversions: [
          { basis: 'Discount', count: 1591365.876 },
          { basis: 'Discount', count: 748878.0595 },
          { basis: 'Cap', count: 881445.9954 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'One round, no SAFEs',
      inputs: {
        founders: [{ name: 'Founders', shares: 6000000 }],
        granted: 4000000,
        roundName: 'Series A',
        preMoney: 16000000,
        investment: 4000000,
        poolTarget: 10,
      },
      outputs: { founderShare: 42, price: 1.4, effective: 14000000, safeShare: null },
    },
    {
      title: 'Pool added after the new money',
      inputs: {
        founders: SOLO,
        unissued: 1000000,
        safes: [{ name: 'Angel', amount: 1000000, cap: 10000000 }],
        preMoney: 20000000,
        investment: 5000000,
        poolTarget: 10,
        poolTiming: 'post',
        currency: 'EUR',
      },
      outputs: { founderShare: 62.84482759, price: 1.8, totalShares: 14320987.65 },
      tolerance: 0.01,
    },
  ],
  refusals: [
    {
      inputs: {
        founders: SOLO,
        safes: [{ amount: 2000000, cap: 1000000 }],
        preMoney: 5000000,
        investment: 1000000,
      },
      message: 'nearly all',
    },
  ],
});
