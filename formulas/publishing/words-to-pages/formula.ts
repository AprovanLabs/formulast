import { check, defineFormula, f } from 'formulast';
import { down, length, toInches, unitsInput, up } from '../_shared/press';

// Average advance per character of English prose, in ems, measured on common text faces.
const WIDTH = { compact: 0.4, regular: 0.44, wide: 0.5, mono: 0.6 };
/** Leading as a multiple of the type size when none is given. */
const AUTO_LEADING = 1.35;

export default defineFormula({
  title: 'Words to pages',
  summary:
    'Estimates how many printed pages a manuscript fills for a given trim size, margins, and type.',
  about:
    'This is copyfitting, the typesetter’s way of estimating length before layout. It counts the characters that fit on a line and the lines that fit on a page, then discounts for short paragraph endings, dialogue, and space around headings. Typefaces of the same point size differ in width by a fifth or more, so treat the result as a planning figure. For a closer one, set a sample page, count the characters on a full line, and enter that count. Left blank, the line spacing is 135% of the type size. If you already know your words per page, enter them directly.',
  tags: [
    'page count',
    'copyfitting',
    'manuscript length',
    'words per page',
    'how many pages is 50000 words',
    'book length',
    'self publishing',
    'typesetting',
  ],
  equation:
    'characters per line = text width in points ÷ (type size × character width)\nleading = 1.35 × type size when left blank\nlines per page = ⌊text height in points ÷ leading⌋\nwords per page = characters per line ÷ characters per word × lines × fill\npages = ⌈words ÷ words per page + chapters × loss per chapter⌉ + extra pages',
  sources: [
    { title: 'PrintWiki: Copyfitting', url: 'https://printwiki.org/Copyfitting' },
    { title: 'Wikipedia: Leading', url: 'https://en.wikipedia.org/wiki/Leading' },
  ],
  inputs: {
    words: f.integer({ label: 'Word count', min: 1, max: 5_000_000 }),
    method: f.choice({
      label: 'Estimate from',
      default: 'layout',
      options: { layout: 'Trim size and type', known: 'Known words per page' },
    }),
    knownPerPage: f.optional(
      f.number({ label: 'Words per page', min: 10, max: 5000, when: { method: 'known' } }),
    ),
    units: unitsInput('imperial', { method: 'layout' }),
    trimWidth: length('Trim width', [3, 17, 6], [75, 430, 152.4], { when: { method: 'layout' } }),
    trimHeight: length('Trim height', [3, 24, 9], [75, 610, 228.6], { when: { method: 'layout' } }),
    typeSize: f.number({
      label: 'Type size',
      unit: 'pt',
      min: 5,
      max: 48,
      default: 11,
      when: { method: 'layout' },
    }),
    leading: f.optional(
      f.number({
        label: 'Line spacing (leading)',
        unit: 'pt',
        min: 5,
        max: 96,
        when: { method: 'layout' },
        help: 'Baseline to baseline. Blank uses 135% of the type size. Books often use 120–145%.',
      }),
    ),
    face: f.choice({
      label: 'Typeface width',
      default: 'regular',
      when: { method: 'layout' },
      options: {
        compact: 'Compact, like Times or Garamond',
        regular: 'Regular, like Georgia or Arial',
        wide: 'Wide, like Verdana',
        mono: 'Monospaced, like Courier',
      },
    }),
    inside: length('Inside margin', [0, 4, 0.875], [0, 100, 22], {
      when: { method: 'layout' },
      advanced: true,
    }),
    outside: length('Outside margin', [0, 4, 0.625], [0, 100, 16], {
      when: { method: 'layout' },
      advanced: true,
    }),
    vertical: length('Top and bottom margin, each', [0, 4, 0.75], [0, 100, 19], {
      when: { method: 'layout' },
      advanced: true,
    }),
    measured: f.optional(
      f.number({
        label: 'Measured characters per line',
        min: 5,
        max: 500,
        advanced: true,
        when: { method: 'layout' },
        help: 'Replaces the estimate from the typeface width.',
      }),
    ),
    fill: f.percent({
      label: 'Share of each page filled',
      min: 20,
      max: 100,
      default: 80,
      advanced: true,
      when: { method: 'layout' },
      help: 'Allows for short lines and breaks. Try 70 for heavy dialogue and 90 for dense prose.',
    }),
    perWord: f.number({
      label: 'Characters per word, with space',
      min: 1,
      max: 15,
      default: 5.8,
      advanced: true,
      when: { method: 'layout' },
    }),
    chapters: f.integer({ label: 'Chapters', min: 0, max: 1000, default: 0 }),
    chapterLoss: f.number({
      label: 'Pages lost per chapter',
      unit: 'pages',
      min: 0,
      max: 4,
      default: 0.75,
      advanced: true,
      help: 'The drop at the opening plus the unfilled end. Use about 1.25 if chapters start on the right.',
    }),
    extra: f.integer({
      label: 'Front matter and other pages',
      min: 0,
      max: 2000,
      default: 0,
      help: 'Title, copyright, contents, illustrations, and back matter.',
    }),
    signature: f.integer({
      label: 'Round up to a multiple of',
      unit: 'pages',
      min: 1,
      max: 64,
      default: 2,
      advanced: true,
      help: '2 for print on demand, often 8, 16, or 32 for offset signatures.',
    }),
  },
  outputs: {
    pages: f.integer({ label: 'Estimated pages', unit: 'pages' }),
    textPages: f.integer({ label: 'Pages of text', unit: 'pages' }),
    perPage: f.number({ label: 'Words per page', decimals: 0 }),
    charsPerLine: f.optional(f.number({ label: 'Characters per line', decimals: 0 })),
    lines: f.optional(f.integer({ label: 'Lines per page' })),
    leadingUsed: f.optional(f.number({ label: 'Line spacing used', unit: 'pt', decimals: 2 })),
    note: f.optional(f.text({ label: 'Note' })),
    manuscript: f.integer({
      label: 'Manuscript pages at 250 words',
      unit: 'pages',
      help: 'The traditional count for double-spaced manuscript pages.',
    }),
  },
  compute: (i) => {
    let perPage: number;
    let charsPerLine: number | null = null;
    let lines: number | null = null;
    let leading: number | null = null;
    if (i.method === 'known') {
      check(i.knownPerPage !== null, 'Enter the words per page.', 'knownPerPage');
      perPage = i.knownPerPage;
    } else {
      const pt = (v: number) => toInches(v, i.units) * 72;
      const w = pt(i.trimWidth - i.inside - i.outside);
      const h = pt(i.trimHeight - 2 * i.vertical);
      leading = i.leading ?? i.typeSize * AUTO_LEADING;
      check(w >= 36 && h >= leading, 'The margins leave too little room for text.', 'inside');
      charsPerLine = i.measured ?? w / (i.typeSize * WIDTH[i.face]);
      lines = down(h / leading);
      perPage = (charsPerLine / i.perWord) * lines * (i.fill / 100);
    }
    const textPages = up(i.words / perPage + i.chapters * i.chapterLoss);
    return {
      pages: up((textPages + i.extra) / i.signature) * i.signature,
      textPages,
      perPage,
      charsPerLine,
      lines,
      leadingUsed: leading,
      note:
        leading !== null && leading < i.typeSize
          ? 'The line spacing is smaller than the type size, so lines of text may collide.'
          : null,
      manuscript: up(i.words / 250),
    };
  },
  examples: [
    {
      title: '80,000-word novel, 6 × 9 in',
      inputs: { words: 80000, chapters: 30, extra: 8 },
      outputs: {
        pages: 272,
        textPages: 264,
        perPage: 332.402394,
        charsPerLine: 66.942149,
        lines: 36,
        manuscript: 320,
      },
    },
    {
      title: 'Large print at 18 pt',
      inputs: { words: 80000, typeSize: 18 },
      outputs: {
        leadingUsed: 24.3,
        charsPerLine: 40.909091,
        lines: 22,
        perPage: 124.137931,
        textPages: 645,
        pages: 646,
      },
    },
    {
      title: 'Full pages in a 4 × 6 in text block',
      inputs: {
        words: 50000,
        trimWidth: 5,
        trimHeight: 8,
        inside: 0.5,
        outside: 0.5,
        vertical: 1,
        leading: 14,
        face: 'wide',
        fill: 100,
        perWord: 6,
        signature: 16,
      },
      outputs: {
        pages: 192,
        textPages: 191,
        perPage: 261.818182,
        charsPerLine: 52.363636,
        lines: 30,
      },
    },
    {
      title: 'A5 with a measured line',
      inputs: {
        units: 'metric',
        words: 60000,
        trimWidth: 148,
        trimHeight: 210,
        vertical: 20,
        leading: 14,
        measured: 64,
        perWord: 6,
        fill: 90,
      },
      outputs: { lines: 34, perPage: 326.4, textPages: 184, pages: 184 },
    },
    {
      title: 'Known 300 words per page',
      inputs: {
        method: 'known',
        words: 90000,
        knownPerPage: 300,
        chapters: 20,
        chapterLoss: 0.5,
        extra: 9,
      },
      outputs: { textPages: 310, pages: 320, perPage: 300 },
    },
  ],
  refusals: [{ inputs: { words: 1000, inside: 3, outside: 3 }, message: 'margins' }],
});
