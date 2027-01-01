import { check, defineFormula, f, formatNumber } from 'formulast';
import { near, num, OPENSTAX, text } from '../_shared/fields';

const name = (label: string, def: string) => f.text({ label, default: def, maxLength: 40 });
const val = (label: string) => f.number({ label, min: 1e-6, max: 1e9 });
const show = (x: number) => formatNumber(x);

export default defineFormula({
  title: 'Comparative advantage',
  summary:
    'Compares the opportunity costs of two producers and shows who gains from specializing and trading.',
  about:
    'A producer has a comparative advantage in the good it gives up less to make, even when the other producer is better at both. Enter either how much each can produce with the same resources, or how many hours each needs per unit. Trade helps both sides at any price of the first good that lies between their opportunity costs. Gains are measured per unit traded against making the imported good at home, assuming constant opportunity costs and no transport costs.',
  tags: [
    'opportunity cost',
    'absolute advantage',
    'gains from trade',
    'terms of trade',
    'ricardian model',
    'specialization',
    'comparative cost',
    'who has comparative advantage',
  ],
  equation:
    'cost of X in Y = output of Y ÷ output of X\nor = hours per X ÷ hours per Y\nboth gain when cost of X (exporter) < price < cost of X (importer)',
  sources: [OPENSTAX],
  inputs: {
    basis: f.choice({
      label: 'Figures given as',
      default: 'output',
      options: { output: 'Output from the same resources', input: 'Hours or inputs per unit' },
    }),
    first: name('First producer', 'North'),
    second: name('Second producer', 'South'),
    goodX: name('First good', 'wheat'),
    goodY: name('Second good', 'cloth'),
    firstX: val('First producer, first good'),
    firstY: val('First producer, second good'),
    secondX: val('Second producer, first good'),
    secondY: val('Second producer, second good'),
    terms: f.optional(
      f.number({
        label: 'Terms of trade',
        help: 'Units of the second good paid for one unit of the first. Blank uses the midpoint of the two costs.',
        min: 1e-9,
        max: 1e15,
      }),
    ),
    volume: f.number({ label: 'Units of the first good traded', min: 0, max: 1e12, default: 10 }),
  },
  outputs: {
    pattern: text('Pattern of trade'),
    absoluteX: text('Absolute advantage in first good'),
    absoluteY: text('Absolute advantage in second good'),
    costs: f.table({
      label: 'Opportunity costs',
      columns: {
        producer: text('Producer'),
        costX: num('Cost of first good, in second', 3),
        costY: num('Cost of second good, in first', 3),
      },
    }),
    low: f.optional(num('Lowest workable price of first good', 3, 'In units of the second good.')),
    high: f.optional(
      num('Highest workable price of first good', 3, 'In units of the second good.'),
    ),
    used: f.optional(num('Terms of trade used', 3)),
    verdict: f.optional(text('At these terms')),
    exporterGain: f.optional(
      num(
        'Exporter’s gain, in second good',
        3,
        'Extra units of the second good obtained compared with making them at home.',
      ),
    ),
    importerGain: f.optional(
      num(
        'Importer’s gain, in second good',
        3,
        'Units of the second good saved compared with making the first good at home.',
      ),
    ),
  },
  compute: (i) => {
    const [A, B, X, Y] = [i.first, i.second, i.goodX, i.goodY].map((s) => s.trim());
    check(A && B && X && Y, 'Give both producers and both goods a name.');
    check(A !== B, 'Give the producers different names.', 'second');
    check(X !== Y, 'Give the goods different names.', 'goodY');
    const out = i.basis === 'output';
    const ca = out ? i.firstY / i.firstX : i.firstX / i.firstY;
    const cb = out ? i.secondY / i.secondX : i.secondX / i.secondY;
    const better = (p: number, q: number) => (p === q ? 'Neither' : (out ? p > q : p < q) ? A : B);
    const base = {
      absoluteX: better(i.firstX, i.secondX),
      absoluteY: better(i.firstY, i.secondY),
      costs: [
        { producer: A, costX: ca, costY: 1 / ca },
        { producer: B, costX: cb, costY: 1 / cb },
      ],
    };
    if (near(ca, cb))
      return {
        ...base,
        pattern: 'No gains from trade: costs are equal',
        low: null,
        high: null,
        used: null,
        verdict: null,
        exporterGain: null,
        importerGain: null,
      };
    const [exp, imp, low, high] = ca < cb ? [A, B, ca, cb] : [B, A, cb, ca];
    const t = i.terms ?? (low + high) / 2;
    const verdict =
      near(t, low) || near(t, high)
        ? `Only ${near(t, low) ? imp : exp} gains`
        : t < low
          ? `${exp} loses and would not trade`
          : t > high
            ? `${imp} loses and would not trade`
            : 'Both producers gain';
    return {
      ...base,
      pattern: `${exp} exports ${X}; ${imp} exports ${Y}`,
      low,
      high,
      used: t,
      verdict: `${verdict} (1 ${X} for ${show(t)} ${Y})`,
      exporterGain: (t - low) * i.volume,
      importerGain: (high - t) * i.volume,
    };
  },
  examples: [
    {
      title: 'One producer is better at both',
      inputs: { firstX: 60, firstY: 30, secondX: 20, secondY: 20, terms: 0.75, volume: 20 },
      outputs: {
        pattern: 'North exports wheat; South exports cloth',
        absoluteX: 'North',
        absoluteY: 'North',
        low: 0.5,
        high: 1,
        exporterGain: 5,
        importerGain: 5,
        costs: [
          { costX: 0.5, costY: 2 },
          { costX: 1, costY: 1 },
        ],
      },
    },
    {
      title: 'Ricardo’s cloth and wine',
      inputs: {
        basis: 'input',
        first: 'England',
        second: 'Portugal',
        goodX: 'cloth',
        goodY: 'wine',
        firstX: 100,
        firstY: 120,
        secondX: 90,
        secondY: 80,
        terms: 1,
        volume: 1,
      },
      outputs: {
        pattern: 'England exports cloth; Portugal exports wine',
        absoluteX: 'Portugal',
        absoluteY: 'Portugal',
        low: 0.83333,
        high: 1.125,
        exporterGain: 0.16667,
        importerGain: 0.125,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Equal opportunity costs',
      inputs: { firstX: 10, firstY: 20, secondX: 5, secondY: 10 },
      outputs: { pattern: 'No gains from trade: costs are equal', low: null },
    },
  ],
});
