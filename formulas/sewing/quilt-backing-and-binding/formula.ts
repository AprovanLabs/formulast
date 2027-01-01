import { check, defineFormula, f } from 'formulast';
import { costOf, fits, system, toBolt, toBuy, unitsInput, up, widthsFor } from '../_shared/units';

const u = system();

export default defineFormula({
  title: 'Quilt backing and binding',
  summary:
    'Works out backing panels, seams, and binding strips for a quilt, with the fabric to buy.',
  about:
    'Backing extends past the quilt top on every side, usually about 4 in (10 cm) for a longarm machine and less on a home machine. When one width of fabric is too narrow, full widths are sewn together. By default both seam directions are tried and the one that takes less fabric is used. Binding is the perimeter plus extra for corners and the final join, cut as strips across the fabric. Each diagonal join between strips uses up one strip width. Batting is cut to the same size as the backing. Add more for shrinkage or a print that must match.',
  tags: [
    'quilt backing',
    'quilt binding',
    'binding strips',
    'quilting',
    'batting',
    'yardage',
    'how much backing for a quilt',
    'how much binding do i need',
  ],
  equation:
    'backing = top + 2 × extra per side\npanels = ceil((span − 2 × seam) ÷ (fabric width − 2 × seam))\nbacking fabric = panels × panel length\nbinding = 2 × (width + length) + extra\nstrips = ceil((binding − strip width) ÷ (fabric width − strip width))\nbinding fabric = strips × strip width',
  sources: [
    {
      title: 'Craftsy, A Quilter’s Cheat Sheet for Measuring',
      url: 'https://www.craftsy.com/post/formulas-borders-backs-bindings',
    },
    {
      title: 'Tourmaline & Thyme Quilts, Calculating Binding and Backing Materials',
      url: 'https://tourmalinethymequilts.com/calculating-binding-and-backing-materials/',
    },
  ],
  inputs: {
    units: unitsInput(),
    width: u.len('Quilt top width', [4, 200], [10, 500]),
    length: u.len('Quilt top length', [4, 200], [10, 500]),
    fabricWidth: u.width(42, 106, {}, 'Backing fabric width'),
    margin: u.len('Extra backing on each side', [0, 20, 4], [0, 50, 10], {
      help: 'Ask your longarm quilter how much they need.',
    }),
    direction: f.choice({
      label: 'Backing seams',
      default: 'least',
      options: {
        least: 'Whichever uses less fabric',
        lengthwise: 'Top to bottom',
        crosswise: 'Side to side',
      },
    }),
    stripWidth: u.len('Binding strip width', [1, 8, 2.5], [2.5, 20, 6.5]),
    bindingExtra: u.len('Extra binding for corners and join', [0, 60, 12], [0, 150, 30], {
      advanced: true,
    }),
    bindingWidth: u.width(40, 100, { advanced: true }, 'Binding fabric width'),
    seam: u.len('Backing seam allowance', [0, 2, 0.5], [0, 5, 1.25], { advanced: true }),
    buyStep: u.buyStep(),
    price: u.price('Backing price'),
  },
  outputs: {
    backingBuy: u.boltOut('Backing fabric to buy'),
    bindingBuy: u.boltOut('Binding fabric to buy'),
    backingWidth: u.lenOut('Backing and batting width'),
    backingLength: u.lenOut('Backing and batting length'),
    panels: f.integer({ label: 'Backing panels' }),
    seams: f.integer({ label: 'Backing seams' }),
    seamRun: f.text({ label: 'Seam direction' }),
    panelLength: u.lenOut('Cut length of each panel'),
    backingExact: u.boltOut('Backing fabric before rounding'),
    otherWay: u.boltOut('Backing fabric turned the other way', {
      help: 'Before rounding, with the panels running in the other direction.',
    }),
    bindingLength: u.lenOut('Binding length'),
    strips: f.integer({ label: 'Binding strips' }),
    bindingExact: u.boltOut('Binding fabric before rounding'),
    cost: f.optional(f.money({ label: 'Cost of backing fabric' })),
  },
  compute: (i) => {
    const { units, fabricWidth, seam, stripWidth, bindingWidth, buyStep } = i;
    const bw = i.width + 2 * i.margin;
    const bl = i.length + 2 * i.margin;
    const plan = (span: number, cut: number, run: string) => {
      const panels = widthsFor(span, fabricWidth, seam, 'seam');
      return { panels, cut, run, total: panels * cut };
    };
    const down = plan(bw, bl, 'Top to bottom');
    const across = plan(bl, bw, 'Side to side');
    const pick =
      i.direction === 'lengthwise'
        ? down
        : i.direction === 'crosswise'
          ? across
          : fits(down.total, across.total)
            ? down
            : across;
    const other = pick === down ? across : down;
    check(
      bindingWidth >= 3 * stripWidth,
      'Binding strips are too wide for the binding fabric.',
      'stripWidth',
    );
    const bindingLength = 2 * (i.width + i.length) + i.bindingExtra;
    const strips = Math.max(1, up((bindingLength - stripWidth) / (bindingWidth - stripWidth)));
    const bindingTotal = strips * stripWidth;
    const backingBuy = toBuy(pick.total, units, buyStep);
    return {
      backingBuy,
      bindingBuy: toBuy(bindingTotal, units, buyStep),
      backingWidth: bw,
      backingLength: bl,
      panels: pick.panels,
      seams: pick.panels - 1,
      seamRun: pick.panels === 1 ? 'No seams' : pick.run,
      panelLength: pick.cut,
      backingExact: toBolt(pick.total, units),
      otherWay: toBolt(other.total, units),
      bindingLength,
      strips,
      bindingExact: toBolt(bindingTotal, units),
      cost: costOf(i.price, backingBuy),
    };
  },
  examples: [
    {
      title: 'Throw quilt',
      inputs: { width: 60, length: 72, price: 11 },
      outputs: {
        backingBuy: 3.875,
        bindingBuy: 0.625,
        backingWidth: 68.0,
        backingLength: 80.0,
        panels: 2,
        seams: 1,
        seamRun: 'Side to side',
        panelLength: 68.0,
        otherWay: 4.444444444444445,
        bindingLength: 276.0,
        strips: 8,
        cost: 42.625,
      },
    },
    {
      title: 'Baby quilt in one piece',
      inputs: { width: 36, length: 45, margin: 2 },
      outputs: {
        backingBuy: 1.375,
        bindingBuy: 0.375,
        backingWidth: 40.0,
        backingLength: 49.0,
        panels: 1,
        seams: 0,
        seamRun: 'No seams',
        panelLength: 49.0,
        otherWay: 2.2222222222222223,
        bindingLength: 174.0,
        strips: 5,
      },
    },
    {
      title: 'Queen quilt on wide backing',
      inputs: { width: 90, length: 96, fabricWidth: 108 },
      outputs: {
        backingBuy: 2.75,
        bindingBuy: 0.875,
        backingWidth: 98.0,
        backingLength: 104.0,
        panels: 1,
        seams: 0,
        seamRun: 'No seams',
        panelLength: 98.0,
        otherWay: 2.888888888888889,
        bindingLength: 384.0,
        strips: 11,
      },
    },
    {
      title: 'Lap quilt in centimeters',
      inputs: { units: 'metric', width: 130, length: 160, direction: 'crosswise' },
      outputs: {
        backingBuy: 3.0,
        bindingBuy: 0.5,
        backingWidth: 150.0,
        backingLength: 180.0,
        panels: 2,
        seams: 1,
        seamRun: 'Side to side',
        panelLength: 150.0,
        otherWay: 3.6,
        bindingLength: 610.0,
        strips: 7,
      },
    },
  ],
  refusals: [
    {
      inputs: { width: 60, length: 80, stripWidth: 6, bindingWidth: 12 },
      message: 'too wide',
    },
  ],
});
