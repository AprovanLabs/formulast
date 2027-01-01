import { check, defineFormula, f } from 'formulast';
import { fromInches, length, lengthOut, toInches, unitsInput } from '../_shared/press';

// Inches of spine per page, from KDP's paperback cover guide.
const PER_PAGE = {
  white: 0.002252,
  cream: 0.0025,
  standardColor: 0.002252,
  premiumColor: 0.002347,
};

export default defineFormula({
  title: 'Book spine and cover',
  summary:
    'Works out the spine width and full wraparound cover size of a paperback from its page count.',
  about:
    'A paperback cover is one flat sheet holding the back, the spine, and the front, with bleed past every outside edge. The built-in papers use Amazon KDP’s thickness per page. For another printer, enter the pages per inch (PPI) from the paper mill, or the caliper of a single sheet, which carries two pages. Count every page in the interior, blanks included. Hardcover cases add board overhang and wrap, so use the printer’s template for those.',
  tags: [
    'spine width',
    'book cover size',
    'kdp cover',
    'paperback',
    'self publishing',
    'ppi',
    'how thick is my book spine',
    'book cover dimensions',
  ],
  equation:
    'spine = pages × thickness per page\nspine = pages ÷ PPI\nspine = pages ÷ 2 × sheet caliper\ncover width = 2 × trim width + spine + 2 × bleed\ncover height = trim height + 2 × bleed',
  sources: [
    {
      title: 'Amazon KDP: Create a paperback cover',
      url: 'https://kdp.amazon.com/en_US/help/topic/G201953020',
    },
  ],
  inputs: {
    units: unitsInput(),
    pages: f.integer({ label: 'Page count', min: 2, max: 5000 }),
    trimWidth: length('Trim width', [2, 20, 6], [50, 500, 152.4]),
    trimHeight: length('Trim height', [2, 24, 9], [60, 600, 228.6]),
    paper: f.choice({
      label: 'Paper',
      default: 'white',
      options: {
        white: 'KDP white',
        cream: 'KDP cream',
        standardColor: 'KDP standard color',
        premiumColor: 'KDP premium color',
        ppi: 'Other, by pages per inch',
        caliper: 'Other, by sheet caliper',
      },
    }),
    ppi: f.optional(
      f.number({
        label: 'Pages per inch',
        unit: 'PPI',
        min: 50,
        max: 3000,
        when: { paper: 'ppi' },
        help: 'From the paper mill. One sheet is two pages.',
      }),
    ),
    caliper: f.optional(
      length('Sheet caliper', [0.0005, 0.05], [0.012, 1.3], {
        when: { paper: 'caliper' },
        help: 'Thickness of one sheet, which carries two pages.',
      }),
    ),
    bleed: length('Bleed per edge', [0, 1, 0.125], [0, 25, 3.175], { advanced: true }),
    spineMargin: length('Spine text margin per side', [0, 0.5, 0.0625], [0, 12, 1.5875], {
      advanced: true,
    }),
    dpi: f.integer({
      label: 'Image resolution',
      unit: 'DPI',
      min: 72,
      max: 1200,
      default: 300,
      advanced: true,
    }),
  },
  outputs: {
    spine: lengthOut('Spine width'),
    coverWidth: lengthOut('Full cover width'),
    coverHeight: lengthOut('Full cover height'),
    spineStart: lengthOut('Spine starts from left edge', 3),
    spineEnd: lengthOut('Spine ends from left edge', 3),
    textWidth: lengthOut('Width for spine text', 3, 'Spine width less the margin on each side.'),
    pixelsWide: f.integer({ label: 'Cover width in pixels', unit: 'px' }),
    pixelsHigh: f.integer({ label: 'Cover height in pixels', unit: 'px' }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const inch = (v: number) => toInches(v, i.units);
    const out = (v: number) => fromInches(v, i.units);
    let spine: number;
    if (i.paper === 'ppi') {
      check(i.ppi !== null, 'Enter the paper’s pages per inch.', 'ppi');
      spine = i.pages / i.ppi;
    } else if (i.paper === 'caliper') {
      check(i.caliper !== null, 'Enter the thickness of one sheet.', 'caliper');
      spine = (i.pages / 2) * inch(i.caliper);
    } else spine = i.pages * PER_PAGE[i.paper];
    const [w, h, b] = [inch(i.trimWidth), inch(i.trimHeight), inch(i.bleed)];
    const width = 2 * w + spine + 2 * b;
    const height = h + 2 * b;
    const kdp = i.paper !== 'ppi' && i.paper !== 'caliper';
    return {
      spine: out(spine),
      coverWidth: out(width),
      coverHeight: out(height),
      spineStart: out(b + w),
      spineEnd: out(b + w + spine),
      textWidth: out(Math.max(0, spine - 2 * inch(i.spineMargin))),
      pixelsWide: Math.round(width * i.dpi),
      pixelsHigh: Math.round(height * i.dpi),
      note:
        kdp && i.pages < 79
          ? 'KDP prints spine text only on books of 79 pages or more.'
          : kdp && i.pages > 828
            ? 'KDP paperbacks stop at 828 pages, and sooner for some papers and trims.'
            : null,
    };
  },
  examples: [
    {
      title: '300-page novel on cream',
      inputs: { pages: 300, paper: 'cream' },
      outputs: {
        spine: 0.75,
        coverWidth: 13,
        coverHeight: 9.25,
        spineStart: 6.125,
        spineEnd: 6.875,
        textWidth: 0.625,
        pixelsWide: 3900,
        pixelsHigh: 2775,
      },
    },
    {
      title: '200 pages on white',
      inputs: { pages: 200, trimWidth: 5.5, trimHeight: 8.5 },
      outputs: { spine: 0.4504, coverWidth: 11.7004, coverHeight: 8.75 },
    },
    {
      title: 'Short color booklet',
      inputs: { pages: 60, paper: 'premiumColor', trimWidth: 8.5, trimHeight: 8.5 },
      outputs: {
        spine: 0.14082,
        coverWidth: 17.39082,
        note: 'KDP prints spine text only on books of 79 pages or more.',
      },
    },
    {
      title: 'Offset paper at 400 PPI',
      inputs: { pages: 240, paper: 'ppi', ppi: 400 },
      outputs: { spine: 0.6, coverWidth: 12.85 },
    },
    {
      title: 'Trade paperback by caliper',
      inputs: { pages: 300, paper: 'caliper', caliper: 0.005 },
      outputs: { spine: 0.75, coverWidth: 13 },
    },
    {
      title: 'A5 in millimeters by caliper',
      inputs: {
        units: 'metric',
        pages: 320,
        trimWidth: 148,
        trimHeight: 210,
        paper: 'caliper',
        caliper: 0.1,
        bleed: 3,
      },
      outputs: { spine: 16, coverWidth: 318, coverHeight: 216, spineStart: 151 },
    },
  ],
  refusals: [{ inputs: { pages: 200, paper: 'ppi' }, message: 'pages per inch' }],
});
