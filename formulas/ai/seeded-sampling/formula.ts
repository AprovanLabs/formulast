import { check, defineFormula, f, type JsonObject, plural } from 'formulast';
import { random } from 'formulast/lib/random';
import {
  apportion,
  ceilShare,
  drawDistinct,
  drawMany,
  find,
  indices,
  MAX_OUT,
  MAX_ROWS,
  readData,
  weightsOf,
  write,
} from './sample';

const sampling = { method: ['sample', 'resample'] };
const asCsv = { format: { csv: { syntax: 'csv' as const } } };
const block = (label: string) => f.code({ label, maxLength: MAX_OUT, follows: asCsv });

const tickets = [
  'ticket,channel,priority,minutes',
  ...[
    ['email', 'low', 12],
    ['chat', 'high', 30],
    ['email', 'low', 8],
    ['phone', 'medium', 22],
    ['email', 'medium', 15],
    ['chat', 'low', 6],
    ['email', 'high', 41],
    ['email', 'medium', 14],
    ['email', 'low', 9],
    ['phone', 'high', 35],
    ['email', 'medium', 18],
    ['chat', 'low', 5],
    ['email', 'low', 11],
    ['chat', 'medium', 16],
    ['phone', 'low', 20],
    ['email', 'high', 27],
    ['email', 'low', 7],
    ['email', 'medium', 13],
    ['phone', 'medium', 25],
    ['email', 'low', 10],
  ].map((r, i) => `T-${1041 + i},${r.join(',')}`),
].join('\n');

const speakers = 'Amara\nBruno\nChen\nDalia\nEmeka\nFreya\nGoran\nHana\nInes\nJonas\nKofi\nLucia';

const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export default defineFormula({
  title: 'Seeded sampling',
  summary:
    'Shuffles a list or CSV, draws a random or weighted sample, or splits it into training and test sets.',
  about:
    'Use this to pick a random subset, order a list fairly, or hold out test data. The same data and seed always give the same result. Weighted draws favor heavier rows, and rows weighing 0 are never drawn. Without replacement, each pick is made in proportion to the weights still left. A stratified split gives every group its proportional share of the test and validation sets, and keeps at least one row of each group in training when it can. Held-out sizes round up to whole rows. Row numbers count from 1 and skip the header. Takes up to 3,000 rows. The draws are predictable from the seed, so avoid them for lotteries or security.',
  tags: [
    'random sample',
    'shuffle list',
    'stratified split',
    'weighted random sample',
    'randomize order',
    'bootstrap sample',
    'train test split csv',
    'pick random rows',
    'how to shuffle a csv',
  ],
  equation:
    'P(row i) = wᵢ ÷ Σw\nwithout replacement: keep the k smallest −ln(uᵢ) ÷ wᵢ\ntest rows = ceil(n × test share)',
  sources: [
    {
      title: 'Efraimidis and Spirakis, Weighted random sampling with a reservoir (2006)',
      url: 'https://doi.org/10.1016/j.ipl.2005.11.003',
    },
    {
      title: 'Fisher–Yates shuffle',
      url: 'https://en.wikipedia.org/wiki/Fisher%E2%80%93Yates_shuffle',
    },
  ],
  inputs: {
    format: f.choice({
      label: 'Data format',
      options: { list: 'List, one item per line', csv: 'CSV with a header row' },
      default: 'list',
      help: 'Use CSV to weight rows or stratify by a column.',
    }),
    data: f.bulk({ label: 'Data', maxLength: 45000, follows: asCsv }),
    method: f.choice({
      label: 'Method',
      options: {
        sample: 'Sample without replacement',
        resample: 'Sample with replacement',
        shuffle: 'Shuffle',
        split: 'Train/test split',
      },
      default: 'sample',
    }),
    count: f.integer({ label: 'Items to draw', min: 1, max: MAX_ROWS, default: 5, when: sampling }),
    weightBy: f.text({
      label: 'Weight column',
      maxLength: 100,
      default: '',
      when: { ...sampling, format: 'csv' },
      help: 'Leave blank to give every row the same chance.',
    }),
    testShare: f.percent({
      label: 'Test share',
      min: 1,
      max: 90,
      default: 20,
      when: { method: 'split' },
    }),
    stratifyBy: f.text({
      label: 'Stratify by column',
      maxLength: 100,
      default: '',
      when: { method: 'split', format: 'csv' },
      help: 'Keeps each group’s share in every set. Leave blank for a plain random split.',
    }),
    stratifyItems: f.boolean({
      label: 'Stratify by repeated items',
      default: false,
      when: { method: 'split', format: 'list' },
      help: 'For a list of labels, keeps each label’s share in every set.',
    }),
    seed: f.seed(),
    validationShare: f.percent({
      label: 'Validation share',
      min: 0,
      max: 80,
      default: 0,
      advanced: true,
      when: { method: 'split' },
      help: 'Share of all rows held out for tuning.',
    }),
    keepOrder: f.boolean({
      label: 'Keep original order',
      default: false,
      advanced: true,
      when: { method: ['sample', 'resample', 'split'] },
    }),
  },
  outputs: {
    drawn: f.integer({
      label: 'Items drawn',
      follows: {
        method: { shuffle: { label: 'Items shuffled' }, split: { label: 'Training rows' } },
      },
    }),
    testCount: f.optional(f.integer({ label: 'Test rows' })),
    validationCount: f.optional(f.integer({ label: 'Validation rows' })),
    distinct: f.optional(f.integer({ label: 'Distinct rows drawn' })),
    total: f.integer({ label: 'Rows in the data' }),
    note: f.optional(f.text({ label: 'Note' })),
    result: block('Result'),
    train: block('Training set'),
    validation: block('Validation set'),
    test: block('Test set'),
    groups: f.table({
      label: 'Balance by group',
      max: 100,
      columns: {
        group: f.text({ label: 'Group' }),
        rows: f.integer({ label: 'Rows' }),
        inTrain: f.integer({ label: 'Train' }),
        inValidation: f.optional(f.integer({ label: 'Validation' })),
        inTest: f.integer({ label: 'Test' }),
      },
    }),
    tally: f.table({
      label: 'Times each row was drawn',
      max: 100,
      columns: {
        row: f.integer({ label: 'Row' }),
        item: f.text({ label: 'Item' }),
        times: f.integer({ label: 'Times' }),
        chance: f.percent({ label: 'Chance per draw' }),
      },
    }),
    picks: f.hidden(
      f.json({
        label: 'Row numbers',
        shape: 'object',
        help: 'Row numbers from 1, in the order returned.',
      }),
    ),
  },
  compute: (i) => {
    const d = readData(i.data, i.format === 'csv');
    const n = d.rows.length;
    const r = random(i.seed);
    const order = (xs: number[]) => (i.keepOrder ? xs.slice().sort((a, b) => a - b) : xs);
    const ones = (xs: number[]) => xs.map((x) => x + 1);
    const base = {
      testCount: null as number | null,
      validationCount: null as number | null,
      distinct: null as number | null,
      total: n,
      note: null as string | null,
      result: '',
      train: '',
      validation: '',
      test: '',
      groups: [] as {
        group: string;
        rows: number;
        inTrain: number;
        inValidation: number | null;
        inTest: number;
      }[],
      tally: [] as { row: number; item: string; times: number; chance: number }[],
    };

    if (i.method === 'split') {
      check(n >= 2, 'A split needs at least two rows.', 'data');
      const nTest = ceilShare(n, i.testShare);
      const nVal = ceilShare(n, i.validationShare);
      check(
        nTest + nVal < n,
        'Nothing is left for training. Lower the held-out shares or add rows.',
        nVal ? 'validationShare' : 'testShare',
      );
      const col = d.csv
        ? i.stratifyBy.trim()
          ? find(d, i.stratifyBy, 'stratifyBy')
          : -1
        : i.stratifyItems
          ? 0
          : -1;
      const map = new Map<string, number[]>();
      d.rows.forEach((row, x) => {
        const g = col < 0 ? '' : row[col].trim();
        const list = map.get(g);
        if (list) list.push(x);
        else map.set(g, [x]);
      });
      const names = [...map.keys()];
      const members = [...map.values()];
      check(
        col < 0 || names.length < n,
        'Every row has a different value there, so there are no groups to balance. Pick a column of categories.',
        d.csv ? 'stratifyBy' : 'stratifyItems',
      );
      const sizes = members.map((m) => m.length);
      const t = apportion(sizes, nTest, r, true);
      const rest = sizes.map((s, g) => s - t[g]);
      const v = apportion(rest, nVal, r, true);
      let [train, val, test]: number[][] = [[], [], []];
      members.forEach((m, g) => {
        const s = r.shuffle(m);
        for (let x = 0; x < s.length; x++)
          (x < t[g] ? test : x < t[g] + v[g] ? val : train).push(s[x]);
      });
      if (members.length > 1) [train, val, test] = [train, val, test].map((s) => r.shuffle(s));
      [train, val, test] = [train, val, test].map(order);
      const notes: string[] = [];
      if (col >= 0) {
        const missing = t.filter((x) => x === 0).length;
        const gone = sizes.filter((s, g) => s === t[g] + v[g]).length;
        if (missing) notes.push(`${plural(missing, 'group')} of ${names.length} got no test rows.`);
        if (gone) notes.push(`${plural(gone, 'group')} got no training rows.`);
        if (names.length > 100) notes.push('The table shows the 100 largest groups.');
      }
      const picks: JsonObject = { train: ones(train), test: ones(test) };
      if (nVal) picks.validation = ones(val);
      return {
        ...base,
        drawn: train.length,
        testCount: nTest,
        validationCount: nVal || null,
        note: notes.join(' ') || null,
        train: write(d, train),
        validation: write(d, val),
        test: write(d, test),
        groups:
          col < 0
            ? []
            : indices(names.length)
                .sort((a, b) => sizes[b] - sizes[a] || a - b)
                .slice(0, 100)
                .map((g) => ({
                  group: short(names[g]) || '(blank)',
                  rows: sizes[g],
                  inTrain: rest[g] - v[g],
                  inValidation: nVal ? v[g] : null,
                  inTest: t[g],
                })),
        picks,
      };
    }

    const w = i.weightBy.trim() ? weightsOf(d, find(d, i.weightBy, 'weightBy')) : null;
    const live = w ? w.filter((x) => x > 0).length : n;
    check(live > 0, 'Every weight is 0. Give at least one row a positive weight.', 'data');
    let picks: number[];
    if (i.method === 'shuffle') picks = r.shuffle(indices(n));
    else if (i.method === 'sample') {
      check(
        i.count <= live,
        `Only ${plural(live, w ? 'row with a positive weight' : 'row', w ? 'rows with a positive weight' : 'rows')} to draw from. Draw fewer or sample with replacement.`,
        'count',
      );
      picks = order(w ? drawDistinct(r, w, i.count) : r.sample(indices(n), i.count));
    } else {
      picks = order(
        w ? drawMany(r, w, i.count) : Array.from({ length: i.count }, () => r.int(0, n - 1)),
      );
      const times = new Map<number, number>();
      for (const p of picks) times.set(p, (times.get(p) ?? 0) + 1);
      const sumW = w ? w.reduce((a, b) => a + b, 0) : n;
      base.distinct = times.size;
      base.tally = [...times]
        .sort((a, b) => b[1] - a[1] || a[0] - b[0])
        .slice(0, 100)
        .map(([p, c]) => ({
          row: p + 1,
          item: short(d.rows[p][0]),
          times: c,
          chance: (100 * (w ? w[p] : 1)) / sumW,
        }));
    }
    if (live < n) base.note = `Skipped ${plural(n - live, 'row')} with weight 0.`;
    return {
      ...base,
      drawn: picks.length,
      result: write(d, picks),
      picks: { sample: ones(picks) },
    };
  },
  checks: {
    'Counts match the rows returned': (o) => {
      const p = o.picks as Record<string, number[]>;
      const all = Object.values(p).flat();
      return (
        (p.sample ?? p.train).length === o.drawn &&
        (p.test?.length ?? null) === o.testCount &&
        (p.validation?.length ?? null) === o.validationCount &&
        all.every((x) => x >= 1 && x <= o.total)
      );
    },
    'No row repeats unless drawn with replacement': (o, i) => {
      const all = Object.values(o.picks as Record<string, number[]>).flat();
      const unique = new Set(all).size;
      if (i.method === 'resample') return unique === o.distinct && all.length === i.count;
      if (i.method === 'sample') return unique === i.count && all.length === i.count;
      return unique === o.total && all.length === o.total;
    },
    'Groups add up': (o) =>
      o.groups.every((g) => g.inTrain + g.inTest + (g.inValidation ?? 0) === g.rows) &&
      (o.groups.length === 100 ||
        !o.groups.length ||
        o.groups.reduce((s, g) => s + g.inTest, 0) === o.testCount),
  },
  probes: [
    {
      data: `${Array.from({ length: 20 }, (_, x) => `c${x}`).join(',')}\n${Array.from({ length: 1000 }, (_, x) => Array.from({ length: 20 }, (_, y) => (x + y) % 10).join(',')).join('\n')}`,
      method: 'split',
      stratifyBy: 'c3',
    },
    {
      data: `a,b,c\n${Array.from({ length: 3000 }, (_, x) => `${x % 97},${x % 50},${(x % 9) + 1}`).join('\n')}`,
      method: 'split',
      stratifyBy: 'b',
      validationShare: 10,
    },
    {
      data: `a,c\n${Array.from({ length: 3000 }, (_, x) => `${x},${(x % 9) + 1}`).join('\n')}`,
      method: 'sample',
      count: 2500,
      weightBy: 'c',
    },
    {
      data: `a,c\n${Array.from({ length: 3000 }, (_, x) => `${x},${(x % 9) + 1}`).join('\n')}`,
      method: 'resample',
      count: 3000,
      weightBy: 'c',
    },
    {
      format: 'list',
      data: Array.from({ length: 3000 }, (_, x) => `g${x % 1500}`).join('\n'),
      method: 'split',
      stratifyItems: true,
      testShare: 90,
    },
  ],
  examples: [
    {
      title: 'Stratified split of support tickets',
      inputs: {
        format: 'csv',
        data: tickets,
        method: 'split',
        testShare: 25,
        stratifyBy: 'channel',
      },
      outputs: {
        drawn: 15,
        testCount: 5,
        groups: [
          { group: 'email', rows: 12, inTrain: 9, inTest: 3 },
          { group: 'chat', rows: 4, inTrain: 3, inTest: 1 },
          { group: 'phone', rows: 4, inTrain: 3, inTest: 1 },
        ],
      },
    },
    {
      title: 'Random speaking order',
      inputs: { data: speakers, method: 'shuffle' },
      outputs: { drawn: 12, total: 12 },
    },
    {
      title: 'Pick three reviewers',
      inputs: { data: speakers, count: 3, seed: 42 },
      outputs: { drawn: 3, total: 12 },
    },
    {
      title: 'Audit sample weighted by minutes',
      inputs: { format: 'csv', data: tickets, count: 4, weightBy: 'minutes', keepOrder: true },
      outputs: { drawn: 4, total: 20 },
    },
    {
      title: 'Bootstrap resample',
      inputs: { data: '12\n15\n9\n22\n18\n14', method: 'resample', count: 6 },
      outputs: { drawn: 6, total: 6 },
    },
    {
      title: 'Only one row has weight',
      inputs: {
        format: 'csv',
        data: 'prize,odds\nmug,0\nbook,5\npen,0',
        method: 'resample',
        count: 3,
        weightBy: 'odds',
      },
      outputs: {
        result: 'prize,odds\nbook,5\nbook,5\nbook,5',
        distinct: 1,
        tally: [{ row: 2, item: 'book', times: 3, chance: 100 }],
      },
    },
    {
      title: 'Split a list of labels three ways',
      inputs: {
        data: [...Array(12).fill('spam'), ...Array(8).fill('ham')].join('\n'),
        method: 'split',
        testShare: 25,
        validationShare: 25,
        stratifyItems: true,
      },
      outputs: {
        drawn: 10,
        testCount: 5,
        validationCount: 5,
        groups: [
          { group: 'spam', inTrain: 6, inValidation: 3, inTest: 3 },
          { group: 'ham', inTrain: 4, inValidation: 2, inTest: 2 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { data: 'a\nb', count: 3 }, message: 'Only 2 rows' },
    { inputs: { format: 'csv', data: 'a,b\n1,2', weightBy: 'w', count: 1 }, message: 'No column' },
  ],
});
