import { check, defineFormula, f } from 'formulast';
import { need, system, unitsInput, upTo } from '../_shared/units';

const u = system();

const rate = (before: number, after: number, field: string) => {
  const s = (before - after) / before;
  check(s <= 0.6, 'That is more than 60% shrinkage. Check the two measurements.', field);
  check(s >= -0.2, 'The fabric grew more than 20%. Check the two measurements.', field);
  return s;
};

export default defineFormula({
  title: 'Fabric shrinkage',
  summary: 'Finds how much fabric shrinks from a washed swatch and how much extra length to buy.',
  about:
    'Mark a measured distance on a swatch along the length, wash and dry it as you will the finished item, and measure again. Or enter a shrinkage rate you already know. The length to buy divides what you need by the share that remains, which is a little more than adding the same percentage. Length and width often shrink differently, so measure the width separately to check that the washed fabric is still wide enough. If the fabric grows, shrinkage is negative and the length to buy stays at the length you need.',
  tags: [
    'shrinkage',
    'prewash',
    'preshrink',
    'fabric',
    'sewing',
    'yardage',
    'how much will fabric shrink',
  ],
  equation:
    'shrinkage = (before − after) ÷ before\nlength to buy = length needed ÷ (1 − shrinkage)\nwidth after washing = width × (1 − width shrinkage)',
  sources: [
    {
      title: 'Wolfin Textiles, Fabric Shrinkage Guide: Testing and Allowances',
      url: 'https://wolfintextiles.co.uk/blogs/guides/fabric-shrinkage-guide',
    },
  ],
  inputs: {
    units: unitsInput(),
    from: f.choice({
      label: 'Shrinkage from',
      default: 'swatch',
      options: { swatch: 'A washed swatch', known: 'A known percentage' },
    }),
    before: u.len('Swatch length before washing', [2, 200, 10], [5, 500, 25], {
      when: { from: 'swatch' },
    }),
    after: f.optional(
      u.len('Swatch length after washing', [1, 240], [2, 600], { when: { from: 'swatch' } }),
    ),
    known: f.optional(
      f.percent({ label: 'Length shrinkage', min: -20, max: 60, when: { from: 'known' } }),
    ),
    needed: f.optional(
      u.bolt('Length needed after washing', [0.1, 10000], [0.1, 10000], {
        help: 'Optional. Adds the length to buy.',
      }),
    ),
    widthBefore: f.optional(
      u.len('Swatch width before washing', [2, 200], [5, 500], {
        help: 'Optional. Enter both swatch widths to include width shrinkage.',
        when: { from: 'swatch' },
      }),
    ),
    widthAfter: f.optional(
      u.len('Swatch width after washing', [1, 240], [2, 600], { when: { from: 'swatch' } }),
    ),
    knownWidth: f.optional(
      f.percent({
        label: 'Width shrinkage',
        min: -20,
        max: 60,
        when: { from: 'known' },
        help: 'Optional.',
      }),
    ),
    boltWidth: f.optional(
      u.len('Fabric width before washing', [10, 130], [25, 330], {
        help: 'Optional. Needs the width shrinkage.',
      }),
    ),
    buyStep: u.buyStep(),
  },
  outputs: {
    shrink: f.percent({ label: 'Shrinkage along the length' }),
    buy: f.optional(u.boltOut('Length to buy, rounded up')),
    exact: f.optional(u.boltOut('Length to buy before rounding')),
    extra: f.optional(u.boltOut('Extra length for shrinkage')),
    extraShare: f.percent({ label: 'Extra to allow' }),
    widthShrink: f.optional(f.percent({ label: 'Shrinkage across the width' })),
    washedWidth: f.optional(u.lenOut('Fabric width after washing')),
    areaShrink: f.optional(f.percent({ label: 'Loss of area' })),
  },
  compute: (i) => {
    const s =
      i.from === 'known'
        ? need(i.known, 'Enter the shrinkage percentage.', 'known') / 100
        : rate(i.before, need(i.after, 'Enter the swatch length after washing.', 'after'), 'after');
    check(
      (i.widthBefore === null) === (i.widthAfter === null),
      'Enter the swatch width both before and after washing.',
      i.widthBefore === null ? 'widthBefore' : 'widthAfter',
    );
    const w =
      i.from === 'known'
        ? i.knownWidth === null
          ? null
          : i.knownWidth / 100
        : i.widthBefore === null
          ? null
          : rate(i.widthBefore, i.widthAfter!, 'widthAfter');
    check(
      i.boltWidth === null || w !== null,
      i.from === 'known'
        ? 'Enter the width shrinkage to find the washed width.'
        : 'Enter the swatch widths to find the washed width.',
      i.from === 'known' ? 'knownWidth' : 'widthBefore',
    );
    const grow = 1 / (1 - Math.max(0, s));
    const exact = i.needed === null ? null : i.needed * grow;
    return {
      shrink: s * 100,
      buy: exact === null ? null : upTo(exact, i.buyStep),
      exact,
      extra: exact === null ? null : exact - i.needed!,
      extraShare: (grow - 1) * 100,
      widthShrink: w === null ? null : w * 100,
      washedWidth: i.boltWidth === null ? null : i.boltWidth * (1 - w!),
      areaShrink: w === null ? null : (1 - (1 - s) * (1 - w)) * 100,
    };
  },
  examples: [
    {
      title: 'Cotton swatch for a dress',
      inputs: { after: 9.5, needed: 3, widthBefore: 10, widthAfter: 9.75, boltWidth: 44 },
      outputs: {
        shrink: 5.0,
        extraShare: 5.2631578947368425,
        exact: 3.1578947368421053,
        extra: 0.15789473684210525,
        buy: 3.25,
        widthShrink: 2.5,
        areaShrink: 7.375,
        washedWidth: 42.9,
      },
    },
    {
      title: 'Linen with a known 8% shrinkage',
      inputs: { from: 'known', known: 8, knownWidth: 4, needed: 4, boltWidth: 58 },
      outputs: {
        shrink: 8.0,
        extraShare: 8.695652173913043,
        exact: 4.3478260869565215,
        extra: 0.34782608695652173,
        buy: 4.375,
        widthShrink: 4.0,
        areaShrink: 11.68,
        washedWidth: 55.68,
      },
    },
    {
      title: 'Metric swatch',
      inputs: {
        units: 'metric',
        before: 50,
        after: 47.5,
        needed: 2.5,
        widthBefore: 50,
        widthAfter: 49,
        boltWidth: 150,
      },
      outputs: {
        shrink: 5.0,
        extraShare: 5.2631578947368425,
        exact: 2.6315789473684212,
        extra: 0.13157894736842105,
        buy: 2.7,
        widthShrink: 2.0,
        areaShrink: 6.9,
        washedWidth: 147.0,
      },
    },
    {
      title: 'Knit that grew in the wash',
      inputs: { after: 10.25, needed: 2 },
      outputs: { shrink: -2.5, extraShare: 0.0, exact: 2.0, extra: 0.0, buy: 2.0 },
    },
  ],
  refusals: [
    { inputs: { after: 3 }, message: 'more than 60%' },
    { inputs: { from: 'known' }, message: 'shrinkage percentage' },
    { inputs: { after: 9.5, boltWidth: 44 }, message: 'swatch widths' },
  ],
});
