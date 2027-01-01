import { check, defineFormula, f } from 'formulast';
import { length, lengthOut, unitsInput, up } from '../_shared/press';

export default defineFormula({
  title: 'Booklet pagination',
  summary:
    'Lists the page order on each folded sheet of a saddle-stitched booklet or set of signatures.',
  about:
    'Each sheet folded once holds four pages. In a saddle-stitched booklet the sheets nest inside one another, so the two pages printed side by side always add up to one more than the page count. Missing pages are added as blanks at the end. For a sewn or perfect-bound book, split the pages into signatures of equal length, each imposed on its own and stacked in order. The print order is the sequence to type into a printer’s page range for manual duplexing, flipping on the short edge. Creep is how far the innermost sheet sticks out past the outermost.',
  tags: [
    'saddle stitch',
    'booklet imposition',
    'page order',
    'signature',
    'zine',
    'creep',
    'how to print a booklet',
    'bookbinding',
  ],
  equation:
    'sheets = ⌈pages ÷ 4⌉\nfor sheet k (from 0) of n pages:\nfront = n − 2k | 1 + 2k\nback = 2 + 2k | n − 1 − 2k\ncreep = (sheets − 1) × caliper',
  sources: [
    {
      title: 'Smartpress: Page creep',
      url: 'https://smartpress.com/support/printing-basics/page-creep',
    },
  ],
  inputs: {
    pages: f.integer({ label: 'Page count', min: 1, max: 1600 }),
    binding: f.choice({
      label: 'Binding',
      default: 'saddle',
      options: { saddle: 'One saddle-stitched booklet', signatures: 'Several signatures' },
    }),
    perSignature: f.integer({
      label: 'Pages per signature',
      min: 4,
      max: 64,
      step: 4,
      default: 16,
      when: { binding: 'signatures' },
    }),
    direction: f.choice({
      label: 'Reading direction',
      default: 'ltr',
      options: { ltr: 'Left to right', rtl: 'Right to left' },
    }),
    units: unitsInput(),
    caliper: f.optional(
      length('Paper caliper', [0.001, 0.05], [0.02, 1.3], {
        advanced: true,
        help: 'Thickness of one sheet. Adds the creep.',
      }),
    ),
  },
  outputs: {
    sheets: f.integer({ label: 'Sheets', unit: 'sheets' }),
    total: f.integer({ label: 'Pages including blanks' }),
    blanks: f.integer({ label: 'Blank pages added' }),
    signatures: f.optional(f.integer({ label: 'Signatures' })),
    creep: f.optional(lengthOut('Creep at the center spread', 3)),
    order: f.text({ label: 'Print order' }),
    layout: f.table({
      label: 'Sheets from outside in',
      max: 400,
      columns: {
        sheet: f.text({ label: 'Sheet' }),
        front: f.text({ label: 'Front (left | right)' }),
        back: f.text({ label: 'Back (left | right)' }),
      },
    }),
  },
  compute: (i) => {
    const many = i.binding === 'signatures';
    if (many)
      check(i.perSignature % 4 === 0, 'Use a multiple of 4 pages per signature.', 'perSignature');
    else check(i.pages <= 400, 'Split more than 400 pages into signatures.', 'binding');
    const size = many ? i.perSignature : up(i.pages / 4) * 4;
    const groups = up(i.pages / size);
    const total = groups * size;
    const name = (p: number) => (p > i.pages ? 'blank' : String(p));
    const seq: string[] = [];
    const side = (a: number, b: number) => {
      const pair = i.direction === 'rtl' ? [name(b), name(a)] : [name(a), name(b)];
      seq.push(...pair);
      return pair.join(' | ');
    };
    const layout: { sheet: string; front: string; back: string }[] = [];
    for (let g = 0; g < groups; g++) {
      const o = g * size;
      for (let k = 0; k < size / 4; k++)
        layout.push({
          sheet: many ? `${g + 1}.${k + 1}` : String(k + 1),
          front: side(o + size - 2 * k, o + 1 + 2 * k),
          back: side(o + 2 + 2 * k, o + size - 1 - 2 * k),
        });
    }
    return {
      sheets: total / 4,
      total,
      blanks: total - i.pages,
      signatures: many ? groups : null,
      creep: i.caliper === null ? null : (size / 4 - 1) * i.caliper,
      order: seq.join(','),
      layout,
    };
  },
  examples: [
    {
      title: '12-page booklet',
      inputs: { pages: 12 },
      outputs: {
        sheets: 3,
        order: '12,1,2,11,10,3,4,9,8,5,6,7',
        layout: [
          { front: '12 | 1', back: '2 | 11' },
          { front: '10 | 3', back: '4 | 9' },
          { front: '8 | 5', back: '6 | 7' },
        ],
      },
    },
    {
      title: 'Six pages, padded with blanks',
      inputs: { pages: 6 },
      outputs: { total: 8, blanks: 2, order: 'blank,1,2,blank,6,3,4,5' },
    },
    {
      title: 'Smartpress creep example',
      inputs: { pages: 48, caliper: 0.005 },
      outputs: { sheets: 12, creep: 0.055 },
    },
    {
      title: 'Right-to-left booklet',
      inputs: { pages: 8, direction: 'rtl', units: 'metric', caliper: 0.1 },
      outputs: { order: '1,8,7,2,3,6,5,4', creep: 0.1 },
    },
    {
      title: 'Two 8-page signatures',
      inputs: { pages: 16, binding: 'signatures', perSignature: 8 },
      outputs: { signatures: 2, sheets: 4, order: '8,1,2,7,6,3,4,5,16,9,10,15,14,11,12,13' },
    },
  ],
  refusals: [
    { inputs: { pages: 100, binding: 'signatures', perSignature: 10 }, message: 'multiple of 4' },
  ],
});
