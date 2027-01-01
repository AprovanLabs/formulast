import { defineFormula, f, plural, refuse } from 'formulast';
import { currencyInput, inCurrency, moneyText } from 'formulast/lib/money';
import { STEP_LIMIT, search } from './solve';

const MAX = 60;
const BIG = 1e10;

function cents(x: number, what: string, field: string): number {
  const c = Math.round(x * 100);
  if (c / 100 !== x)
    refuse(`${what} has more than two decimal places. Round it to whole cents.`, field);
  return c === 0 ? 0 : c;
}

const status = {
  exhaustive: 'Exhaustive: every combination checked',
  enough: 'Stopped after finding enough solutions',
  limit: 'Stopped at the search limit',
};

export default defineFormula({
  title: 'Subset sum',
  summary: 'Finds which amounts add up to a target, such as the invoices covered by one payment.',
  about: `Use this to match a payment to invoices, reconcile a deposit, or find the entries behind a discrepancy. Arithmetic is in exact cents, and credits can be negative. Each row is used at most once and a solution has at least one row. Equal amounts count as separate items. Solutions with the fewest items come first, then totals closer to the target, then earlier rows. The search tries one item, then two, and so on. After ${STEP_LIMIT} steps it switches to a meet-in-the-middle search, which can usually cover every combination of up to 30 amounts. On larger sets it checks the smaller sizes, then looks for any fit among part of the amounts. When very many combinations fit, ties may not follow row order. The result says whether the search was exhaustive and whether the first solution is proven best. Up to ${MAX} amounts.`,
  tags: [
    'subset sum',
    'which numbers add up to',
    'find sum of numbers',
    'invoice matching',
    'reconciliation',
    'combination of numbers',
    'cash application',
    'optimization',
  ],
  equation:
    '|sum of chosen amounts − target| ≤ tolerance, in whole cents\nRank by fewest items, then smallest difference, then earliest rows.',
  sources: [
    {
      title:
        'Korf, Depth-first iterative-deepening: an optimal admissible tree search, Artificial Intelligence (1985)',
      url: 'https://doi.org/10.1016/0004-3702(85)90084-0',
    },
    {
      title:
        'Horowitz and Sahni, Computing partitions with applications to the knapsack problem, JACM (1974)',
      url: 'https://doi.org/10.1145/321812.321823',
    },
  ],
  inputs: {
    items: f.table({
      label: 'Amounts',
      min: 1,
      max: MAX,
      help: 'Up to 60 amounts with at most two decimals. Use negative amounts for credits or refunds.',
      columns: {
        amount: f.money({ label: 'Amount', min: -BIG, max: BIG, follows: inCurrency() }),
        name: f.optional(f.text({ label: 'Label', maxLength: 60 })),
      },
    }),
    target: f.money({ label: 'Target total', min: -BIG, max: BIG, follows: inCurrency() }),
    tolerance: f.money({
      label: 'Tolerance',
      min: 0,
      max: BIG,
      default: 0,
      help: 'How far above or below the target a total may be. 0 means exact.',
      follows: inCurrency(),
    }),
    maxSolutions: f.integer({
      label: 'Solutions to list',
      min: 1,
      max: 20,
      default: 5,
      advanced: true,
    }),
    currency: currencyInput(),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    optimal: f.boolean({
      label: 'First solution proven best',
      help: 'True when no combination with fewer items exists, nor one of the same size closer to the target.',
    }),
    search: f.choice({ label: 'Search', options: status }),
    note: f.text({ label: 'What this means' }),
    solutions: f.table({
      label: 'Solutions',
      columns: {
        rank: f.integer({ label: 'Rank' }),
        count: f.integer({ label: 'Items' }),
        total: f.money({ label: 'Total', follows: inCurrency() }),
        difference: f.money({ label: 'Total minus target', follows: inCurrency() }),
        members: f.text({ label: 'Amounts' }),
      },
    }),
    chosen: f.table({
      label: 'First solution',
      columns: {
        row: f.integer({ label: 'Row' }),
        name: f.text({ label: 'Label' }),
        amount: f.money({ label: 'Amount', follows: inCurrency() }),
      },
    }),
    text: f.code({ label: 'Solutions as text', maxLength: 50000 }),
    steps: f.hidden(f.integer({ label: 'Search steps used' })),
    detail: f.hidden(
      f.json({
        label: 'Solutions in cents',
        shape: 'object',
        help: 'Rows are numbered from 1. clearedSize is the largest size fully searched.',
      }),
    ),
  },
  compute: ({ items, target, tolerance, maxSolutions, currency }) => {
    const v = items.map((it, i) => cents(it.amount, `Row ${i + 1}`, 'items'));
    const goal = cents(target, 'The target', 'target');
    const tol = cents(tolerance, 'The tolerance', 'tolerance');
    const names = items.map((it, i) => it.name?.trim() || `Row ${i + 1}`);
    const show = (c: number) => moneyText(c / 100, currency);
    const r = search(v, goal, tol, maxSolutions);
    const n = r.found.length;
    const kind = r.stopped;
    const best = n ? r.found[0].items.length : 0;
    const result = n
      ? `${plural(n, 'solution')}, ${r.optimal ? 'smallest has' : 'best found has'} ${plural(best, 'item')}`
      : r.exhaustive
        ? 'No combination adds up'
        : 'None found within the limit';
    const cleared = r.cleared
      ? `Every combination of up to ${plural(r.cleared, 'item')} was checked.`
      : 'The search did not finish checking single items.';
    let note: string;
    if (kind === 'exhaustive')
      note = n
        ? `These are all the combinations that work. None uses fewer than ${plural(best, 'item')}.`
        : `Every combination was checked or ruled out, so none ${tol ? 'comes within the tolerance' : 'adds up to the target'}.`;
    else if (kind === 'enough')
      note = `The first solution is proven best. Other combinations may exist beyond the ${plural(n, 'solution')} listed.`;
    else if (!n)
      note = `${cleared} Larger combinations were not fully searched, so one may still exist.`;
    else if (r.optimal)
      note = `The first solution is proven best, but the list may be incomplete. ${cleared}`;
    else
      note = `${n > 1 ? 'These combinations work, but the first' : 'This combination works but'} is not proven best. A smaller or closer one may exist. ${cleared}`;

    const label = (i: number) =>
      items[i].name?.trim() ? `${names[i]} (${show(v[i])})` : show(v[i]);
    const solutions = r.found.map((s, j) => ({
      rank: j + 1,
      count: s.items.length,
      total: s.total / 100,
      difference: (s.total - goal) / 100,
      members: s.items.map(label).join(', '),
    }));
    let text = '';
    for (let j = 0; j < n; j++) {
      const line = `${j + 1}. ${solutions[j].members} = ${show(r.found[j].total)}`;
      if (text.length + line.length > 49000) {
        text += `\n(${plural(n - j, 'more solution')} left out of this text)`;
        break;
      }
      text += (j ? '\n' : '') + line;
    }
    return {
      result,
      optimal: r.optimal,
      search: kind,
      note,
      solutions,
      chosen: n
        ? r.found[0].items.map((i) => ({ row: i + 1, name: names[i], amount: v[i] / 100 }))
        : [],
      text,
      steps: r.steps,
      detail: {
        targetCents: goal,
        toleranceCents: tol,
        exhaustive: r.exhaustive,
        optimal: r.optimal,
        clearedSize: r.cleared,
        solutions: r.found.map((s) => ({ rows: s.items.map((i) => i + 1), totalCents: s.total })),
      },
    };
  },
  checks: {
    'Each solution hits the target': (o, i) => {
      const d = o.detail as any;
      return d.solutions.every((s: any) => {
        const t = s.rows.reduce(
          (a: number, r: number) => a + Math.round(i.items[r - 1].amount * 100),
          0,
        );
        return (
          t === s.totalCents &&
          s.rows.length > 0 &&
          new Set(s.rows).size === s.rows.length &&
          Math.abs(t - Math.round(i.target * 100)) <= Math.round(i.tolerance * 100)
        );
      });
    },
    'Fewest items first': (o) =>
      o.solutions.every((s, j) => !j || s.count >= o.solutions[j - 1].count),
    'No more than asked': (o, i) => o.solutions.length <= i.maxSolutions,
  },
  probes: [
    {
      items: Array.from({ length: 60 }, (_, i) => ({
        amount: (10000 + ((i * 7919) % 99700) + (i % 7)) / 100,
      })),
      target: 9000.01,
    },
    {
      items: Array.from({ length: 40 }, (_, i) => ({
        amount: (i % 2 ? -1 : 1) * (50 + ((i * 31) % 211)),
      })),
      target: 333,
      tolerance: 20,
      maxSolutions: 20,
    },
    { items: Array.from({ length: 60 }, () => ({ amount: 0 })), target: 0, maxSolutions: 20 },
    {
      items: Array.from({ length: 30 }, (_, i) => ({
        amount: i < 2 ? (i + 2) / 100 : ((i % 2 ? -1 : 1) * (100000 + ((i * 7919) % 90000))) / 10,
      })),
      target: 0.07,
      tolerance: 0.01,
    },
    {
      items: Array.from({ length: 30 }, (_, i) => ({
        amount: i < 2 ? (i + 2) / 100 : (100000 + ((i * 7919) % 90000)) / 10,
      })),
      target: 200000.07,
      tolerance: 0.01,
    },
    {
      items: Array.from({ length: 30 }, (_, i) => ({
        amount: (10000 + ((i * 104729) % 290000)) / 100,
      })),
      target: 20000,
      tolerance: 2,
      maxSolutions: 20,
    },
  ],
  examples: [
    {
      title: 'Match a payment to invoices',
      inputs: {
        items: [
          { amount: 1250, name: 'INV-1041' },
          { amount: 480.5, name: 'INV-1042' },
          { amount: 2199.99, name: 'INV-1043' },
          { amount: 315.25, name: 'INV-1044' },
          { amount: 760, name: 'INV-1045' },
          { amount: 94.8, name: 'INV-1046' },
        ],
        target: 1555.75,
      },
      outputs: {
        result: '1 solution, smallest has 3 items',
        optimal: true,
        search: 'exhaustive',
        chosen: [{ row: 2 }, { row: 4 }, { row: 5 }],
      },
    },
    {
      title: 'Several ways to make 100',
      inputs: {
        items: [
          { amount: 60 },
          { amount: 25 },
          { amount: 40 },
          { amount: 35 },
          { amount: 15 },
          { amount: 50 },
        ],
        target: 100,
      },
      outputs: {
        solutions: [
          { count: 2, members: '$60.00, $40.00' },
          { count: 3, members: '$60.00, $25.00, $15.00' },
          { count: 3, members: '$25.00, $40.00, $35.00' },
          { count: 3, members: '$35.00, $15.00, $50.00' },
        ],
      },
    },
    {
      title: 'Deposit net of a refund',
      inputs: {
        items: [
          { amount: 820, name: 'Order 17' },
          { amount: 455.4, name: 'Order 18' },
          { amount: -120, name: 'Refund 12' },
          { amount: 300, name: 'Order 19' },
        ],
        target: 1155.4,
      },
      outputs: { chosen: [{ row: 1 }, { row: 2 }, { row: 3 }] },
    },
    {
      title: 'Within five euros',
      inputs: {
        items: [{ amount: 42 }, { amount: 61 }, { amount: 55 }, { amount: 38 }],
        target: 100,
        tolerance: 5,
        currency: 'EUR',
      },
      outputs: {
        solutions: [
          { total: 99, difference: -1 },
          { total: 103, difference: 3 },
          { total: 97, difference: -3 },
        ],
      },
    },
    {
      title: 'No exact match',
      inputs: { items: [{ amount: 12 }, { amount: 18 }, { amount: 30 }], target: 25 },
      outputs: { result: 'No combination adds up', search: 'exhaustive', optimal: false },
    },
  ],
  refusals: [
    { inputs: { items: [{ amount: 10.005 }], target: 10 }, message: 'two decimal places' },
  ],
});
