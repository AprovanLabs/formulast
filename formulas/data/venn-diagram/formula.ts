import { check, defineFormula, f, sum, type When } from 'formulast';
import { writeCsv } from 'formulast/lib/csv';
import { clip } from '../_shared/w3-charts-svg';

const KEYS = ['a', 'b', 'c', 'd'] as const;
const ORD = ['First', 'Second', 'Third', 'Fourth'];
const EACH = 6000;
const SHOWN = 1500;
const MOST = 2000;

const bits = (m: number) => [0, 1, 2, 3].filter((i) => m & (1 << i));
const order = (m: number) => bits(m).reduce((t, i) => t * 5 + i + 1, 0);

/** Members joined for a table cell, cut short with a count of the rest. */
function listed(items: string[]): string | null {
  if (!items.length) return null;
  const sep = items.some((t) => t.includes(',')) ? '; ' : ', ';
  let out = '';
  for (let i = 0; i < items.length; i++) {
    const t = clip(items[i], 100);
    if (out.length + t.length > SHOWN) return `${out}${sep}… (${items.length - i} more)`;
    out += i ? sep + t : t;
  }
  return out;
}

/** Whether commas separate items in every list. */
function commasSplit(lists: string[]): boolean {
  let wrapped = false;
  let inside = false;
  for (const t of lists) {
    if (!/[\r\n]/.test(t) || !t.includes(',')) continue;
    for (const line of t.split(/[\r\n]+/)) {
      const l = line.trim();
      if (l.endsWith(',') || l.startsWith(',')) wrapped = true;
      else if (l.includes(',')) inside = true;
    }
  }
  return wrapped || !inside;
}

const nameIn = (i: number, when?: When) =>
  f.text({
    label: `${ORD[i]} set name`,
    default: `Set ${KEYS[i].toUpperCase()}`,
    maxLength: 40,
    when,
  });
const listIn = (i: number, when?: When) =>
  f.text({
    label: `${ORD[i]} set items`,
    multiline: true,
    maxLength: EACH,
    help:
      i === 0
        ? 'One item per line, or separated by commas. All lists are split the same way.'
        : undefined,
    when,
  });
const three = { count: ['three', 'four'] };
const four = { count: 'four' };

const many = (k: number) =>
  Array.from({ length: 500 }, (_, j) => ((j * k) % 5000).toString(36))
    .join('\n')
    .slice(0, EACH);

export default defineFormula({
  title: 'Venn diagram',
  summary:
    'Compares two to four lists and shows which items fall in every overlap and in each set alone.',
  about:
    'Paste two to four lists, such as customers or attendees, to see what they share. Each region of the diagram holds the items found in exactly those sets and no others, so the regions add up to the number of distinct items. The pairwise table instead counts every item two sets share, whatever the other sets hold. All lists are split the same way: at commas unless a list of several lines has commas inside its lines. Repeats within a list count once and outer spaces are ignored. When case is ignored, an item keeps the spelling first seen. Items keep the order they first appear in. Shape areas are not to scale. With three or four sets, the overall Jaccard index divides the items in every set by all distinct items. Long regions are shortened in the table, and the CSV lists every item. Up to 2,000 items in all.',
  tags: [
    'venn',
    'set intersection',
    'compare lists',
    'common items',
    'overlap between lists',
    'jaccard',
    'what do my lists have in common',
    'which items are in both lists',
  ],
  equation: 'regions = 2ⁿ − 1\nunion = number of distinct items\nJaccard = |A ∩ B| ÷ |A ∪ B|',
  sources: [
    {
      title:
        'Venn, J.: On the diagrammatic and mechanical representation of propositions and reasonings (1880)',
      url: 'https://doi.org/10.1080/14786448008626877',
    },
    {
      title:
        'Jaccard, P.: The distribution of the flora in the alpine zone (New Phytologist, 1912)',
      url: 'https://doi.org/10.1111/j.1469-8137.1912.tb05611.x',
    },
  ],
  inputs: {
    count: f.choice({
      label: 'Number of sets',
      options: { two: 'Two', three: 'Three', four: 'Four' },
      default: 'three',
    }),
    nameA: nameIn(0),
    itemsA: listIn(0),
    nameB: nameIn(1),
    itemsB: listIn(1),
    nameC: nameIn(2, three),
    itemsC: listIn(2, three),
    nameD: nameIn(3, four),
    itemsD: listIn(3, four),
    ignoreCase: f.boolean({ label: 'Ignore case', default: true }),
    split: f.choice({
      label: 'Items are separated by',
      options: {
        auto: 'Detect for all lists',
        lines: 'Lines only',
        commas: 'Commas or lines',
      },
      default: 'auto',
      advanced: true,
    }),
  },
  outputs: {
    inAll: f.integer({ label: 'In every set' }),
    distinct: f.integer({ label: 'Distinct items' }),
    shared: f.integer({ label: 'In two or more sets' }),
    similarity: f.percent({ label: 'Shared by all (Jaccard)', decimals: 1 }),
    common: f.optional(f.text({ label: 'Items in every set' })),
    regions: f.table({
      label: 'Every region',
      columns: {
        region: f.text({ label: 'Region' }),
        size: f.integer({ label: 'Items' }),
        members: f.optional(f.text({ label: 'Members' })),
      },
    }),
    sets: f.table({
      label: 'Each set',
      columns: {
        set: f.text({ label: 'Set' }),
        size: f.integer({ label: 'Items' }),
        unique: f.integer({ label: 'Only here' }),
        overlap: f.integer({ label: 'Shared' }),
        repeats: f.integer({ label: 'Repeats' }),
      },
    }),
    pairs: f.table({
      label: 'Pairs of sets',
      columns: {
        pair: f.text({ label: 'Pair' }),
        both: f.integer({ label: 'In both' }),
        either: f.integer({ label: 'In either' }),
        jaccard: f.optional(f.percent({ label: 'Jaccard', decimals: 1 })),
      },
    }),
    membership: f.code({
      label: 'Full membership',
      syntax: 'csv',
      maxLength: 50000,
      help: 'One row per item, with 1 under each set that holds it.',
    }),
    diagram: f.hidden(
      f.table({
        label: 'Diagram',
        columns: {
          a: f.boolean({ label: 'Set A' }),
          b: f.boolean({ label: 'Set B' }),
          c: f.boolean({ label: 'Set C' }),
          d: f.boolean({ label: 'Set D' }),
          size: f.integer({ label: 'Items' }),
        },
      }),
    ),
  },
  chart: (['two', 'three', 'four'] as const).map((count, i) => ({
    type: 'venn' as const,
    table: 'diagram',
    sets: KEYS.slice(0, i + 2),
    value: 'size',
    when: { count },
  })),
  compute: (inp) => {
    const k = { two: 2, three: 3, four: 4 }[inp.count];
    const names = [inp.nameA, inp.nameB, inp.nameC, inp.nameD]
      .slice(0, k)
      .map((s, i) => s.trim() || `Set ${KEYS[i].toUpperCase()}`);
    const lists = [inp.itemsA, inp.itemsB, inp.itemsC, inp.itemsD].slice(0, k);
    const seen = new Set<string>();
    names.forEach((s, i) => {
      check(
        !seen.has(s.toLowerCase()),
        `Two sets are named "${s}". Give each its own name.`,
        `name${KEYS[i].toUpperCase()}`,
      );
      seen.add(s.toLowerCase());
    });
    const items = new Map<string, { t: string; m: number }>();
    const repeats = [0, 0, 0, 0];
    let seenItems = 0;
    const texts = lists.map((raw) => raw.trim());
    const by =
      inp.split === 'commas' || (inp.split === 'auto' && commasSplit(texts))
        ? /[\r\n,]+/
        : /[\r\n]+/;
    texts.forEach((t, i) => {
      for (const piece of t.split(by)) {
        const s = piece.trim();
        if (!s) continue;
        check(
          ++seenItems <= MOST,
          'Compare at most 2,000 items across all sets.',
          `items${KEYS[i].toUpperCase()}`,
        );
        const key = inp.ignoreCase ? s.toLowerCase() : s;
        const had = items.get(key);
        if (!had) items.set(key, { t: s, m: 1 << i });
        else if (had.m & (1 << i)) repeats[i]++;
        else had.m |= 1 << i;
      }
    });
    const distinct = items.size;
    check(distinct, 'Enter some items to compare.', 'itemsA');
    const full = (1 << k) - 1;
    const held: string[][] = Array.from({ length: full + 1 }, () => []);
    for (const it of items.values()) held[it.m].push(it.t);
    const masks = Array.from({ length: full }, (_, i) => i + 1).sort(
      (a, b) => bits(b).length - bits(a).length || order(a) - order(b),
    );
    const label = (m: number, alone: boolean) => {
      const b = bits(m).map((i) => names[i]);
      return alone && b.length === 1 ? `Only ${b[0]}` : b.join(' & ');
    };
    const within = (m: number) => sum(held.map((h, r) => ((r & m) === m ? h.length : 0)));
    const pairs = [];
    for (let i = 0; i < k; i++)
      for (let j = i + 1; j < k; j++) {
        const m = (1 << i) | (1 << j);
        const both = within(m);
        const either = within(1 << i) + within(1 << j) - both;
        pairs.push({
          pair: label(m, false),
          both,
          either,
          jaccard: either ? (100 * both) / either : null,
        });
      }
    const membership = writeCsv([
      ['Item', ...names],
      ...masks.flatMap((m) => held[m].map((t) => [t, ...names.map((_, i) => (m >> i) & 1)])),
    ]);
    check(
      membership.length <= 50000,
      'These lists are too long to export. Shorten them.',
      'itemsA',
    );
    return {
      inAll: held[full].length,
      distinct,
      shared: sum(held.map((h, m) => (bits(m).length > 1 ? h.length : 0))),
      similarity: (100 * held[full].length) / distinct,
      common: listed(held[full]),
      regions: masks.map((m) => ({
        region: label(m, true),
        size: held[m].length,
        members: listed(held[m]),
      })),
      sets: names.map((set, i) => {
        const size = within(1 << i);
        const unique = held[1 << i].length;
        return { set, size, unique, overlap: size - unique, repeats: repeats[i] };
      }),
      pairs,
      membership,
      diagram: masks.map((m) => ({
        a: !!(m & 1),
        b: !!(m & 2),
        c: !!(m & 4),
        d: !!(m & 8),
        size: held[m].length,
      })),
    };
  },
  checks: {
    'Regions add up to the distinct items': (o) => sum(o.regions.map((r) => r.size)) === o.distinct,
    'Every combination has a region': (o) => o.regions.length === 2 ** o.sets.length - 1,
  },
  probes: [
    {
      count: 'four',
      itemsA: many(1),
      itemsB: many(2),
      itemsC: many(3),
      itemsD: many(5),
    },
  ],
  examples: [
    {
      title: 'Customers across three channels',
      inputs: {
        count: 'three',
        nameA: 'Newsletter',
        itemsA: 'Acme, Birch, Cobalt, Delta, Ember, Fjord, Garnet, Harbor, Iris',
        nameB: 'Webinar',
        itemsB: 'Cobalt, Delta, Ember, Juniper, Kestrel, Lumen, Harbor',
        nameC: 'Trial',
        itemsC: 'Delta, Ember, Fjord, Lumen, Mesa, Nimbus, Kestrel, Onyx',
      },
      outputs: {
        inAll: 2,
        distinct: 15,
        shared: 7,
        similarity: 13.333333,
        common: 'Delta, Ember',
        regions: [
          { region: 'Newsletter & Webinar & Trial', size: 2, members: 'Delta, Ember' },
          { region: 'Newsletter & Webinar', size: 2, members: 'Cobalt, Harbor' },
          { region: 'Newsletter & Trial', size: 1, members: 'Fjord' },
          { region: 'Webinar & Trial', size: 2, members: 'Kestrel, Lumen' },
          { region: 'Only Newsletter', size: 4, members: 'Acme, Birch, Garnet, Iris' },
          { region: 'Only Webinar', size: 1, members: 'Juniper' },
          { region: 'Only Trial', size: 3, members: 'Mesa, Nimbus, Onyx' },
        ],
        sets: [
          { size: 9, unique: 4, overlap: 5 },
          { size: 7, unique: 1, overlap: 6 },
          { size: 8, unique: 3, overlap: 5 },
        ],
        pairs: [
          { both: 4, either: 12, jaccard: 33.333333 },
          { both: 3, either: 14, jaccard: 21.428571 },
          { both: 4, either: 11, jaccard: 36.363636 },
        ],
      },
    },
    {
      title: 'Two lists',
      inputs: {
        count: 'two',
        nameA: 'Old',
        itemsA: 'red\ngreen\nblue\ncyan\nred',
        nameB: 'New',
        itemsB: 'Blue\ncyan\nmagenta',
      },
      outputs: {
        inAll: 2,
        distinct: 5,
        similarity: 40,
        common: 'blue, cyan',
        sets: [
          { size: 4, repeats: 1 },
          { size: 3, unique: 1 },
        ],
      },
    },
    {
      title: 'Four skills on a team',
      inputs: {
        count: 'four',
        nameA: 'Python',
        itemsA: 'Ana, Ben, Cy, Dee, Eve, Fay',
        nameB: 'SQL',
        itemsB: 'Ana, Ben, Cy, Gus, Hal, Fay',
        nameC: 'Design',
        itemsC: 'Ana, Dee, Gus, Ivy',
        nameD: 'Writing',
        itemsD: 'Ana, Ben, Eve, Hal, Ivy, Jon',
      },
      outputs: {
        inAll: 1,
        distinct: 10,
        shared: 9,
        similarity: 10,
        common: 'Ana',
        pairs: [
          { both: 4, jaccard: 50 },
          { both: 2, jaccard: 25 },
          { both: 3, jaccard: 33.333333 },
          { both: 2, jaccard: 25 },
          { both: 3, jaccard: 33.333333 },
          { both: 2, jaccard: 25 },
        ],
      },
    },
    {
      title: 'Case-sensitive codes',
      inputs: { count: 'two', itemsA: 'AB\nab', itemsB: 'AB\nCd', ignoreCase: false },
      outputs: { inAll: 1, distinct: 3, common: 'AB' },
    },
  ],
  refusals: [
    {
      inputs: { count: 'two', nameA: 'Same', itemsA: 'a', nameB: 'same', itemsB: 'b' },
      message: 'Two sets are named',
    },
  ],
});
