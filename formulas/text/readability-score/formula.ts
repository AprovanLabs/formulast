import { check, defineFormula, f } from 'formulast';
import { syllables } from './syllables';

const BANDS: [number, string][] = [
  [90, 'Very easy (5th grade)'],
  [80, 'Easy (6th grade)'],
  [70, 'Fairly easy (7th grade)'],
  [60, 'Plain English (8th–9th grade)'],
  [50, 'Fairly difficult (10th–12th grade)'],
  [30, 'Difficult (college)'],
  [-Infinity, 'Very difficult (college graduate)'],
];

const ABBREV = /\b(Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|vs|etc|e\.g|i\.e|a\.m|p\.m|U\.S)\./g;

export default defineFormula({
  title: 'Readability score',
  summary: 'Rates how hard an English passage is to read from its sentence and word lengths.',
  about:
    'Flesch reading ease runs roughly from 0 to 100, and higher is easier; 60 to 70 suits a general audience. The Flesch–Kincaid grade restates the same ingredients as a US school grade. Gunning fog, the automated readability index, and Coleman–Liau are shown for comparison. Syllables are estimated by rule, so paste at least 100 words for a stable score, or supply your own counts. These formulas measure surface length only and say nothing about whether the writing is clear or correct.',
  tags: [
    'readability',
    'flesch',
    'flesch kincaid',
    'reading ease',
    'grade level',
    'gunning fog',
    'coleman liau',
    'writing',
    'plain language',
    'what grade level is my writing',
  ],
  equation:
    'reading ease = 206.835 − 1.015 (W ÷ S) − 84.6 (Y ÷ W)\ngrade = 0.39 (W ÷ S) + 11.8 (Y ÷ W) − 15.59\nfog = 0.4 ((W ÷ S) + 100 (C ÷ W))\nW words, S sentences, Y syllables, C complex words',
  sources: [
    {
      title: 'Flesch, A new readability yardstick (1948)',
      url: 'https://doi.org/10.1037/h0057532',
    },
    {
      title:
        'Kincaid et al., Derivation of new readability formulas for Navy enlisted personnel (1975)',
      url: 'https://stars.library.ucf.edu/istlibrary/56/',
    },
  ],
  inputs: {
    text: f.text({ label: 'Text', multiline: true, maxLength: 10000, default: '' }),
    wordCount: f.optional(
      f.integer({
        label: 'Words (manual)',
        min: 1,
        max: 1e7,
        advanced: true,
        help: 'Overrides the count from the text.',
      }),
    ),
    sentenceCount: f.optional(
      f.integer({ label: 'Sentences (manual)', min: 1, max: 1e7, advanced: true }),
    ),
    syllableCount: f.optional(
      f.integer({ label: 'Syllables (manual)', min: 1, max: 1e8, advanced: true }),
    ),
  },
  outputs: {
    ease: f.number({ label: 'Flesch reading ease', decimals: 1 }),
    level: f.text({ label: 'Reading level' }),
    grade: f.number({ label: 'Flesch–Kincaid grade', decimals: 1 }),
    fog: f.optional(f.number({ label: 'Gunning fog index', decimals: 1 })),
    ari: f.optional(f.number({ label: 'Automated readability index', decimals: 1 })),
    coleman: f.optional(f.number({ label: 'Coleman–Liau index', decimals: 1 })),
    words: f.integer({ label: 'Words' }),
    sentences: f.integer({ label: 'Sentences' }),
    syllableTotal: f.integer({ label: 'Syllables' }),
    perSentence: f.number({ label: 'Words per sentence', decimals: 1 }),
    perWord: f.number({ label: 'Syllables per word', decimals: 2 }),
  },
  compute: ({ text, wordCount, sentenceCount, syllableCount }) => {
    const clean = text.normalize('NFD').replace(/\p{M}/gu, '');
    const tokens = clean.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+|(?<=\d)[.,]\d+)*/g) ?? [];
    let syl = 0;
    let complex = 0;
    let letters = 0;
    for (const t of tokens) {
      const n = t.split('-').reduce((a, p) => a + syllables(p), 0);
      syl += n;
      letters += t.replace(/[^A-Za-z0-9]/g, '').length;
      const stem = t.toLowerCase().replace(/(?:es|ed|ing)$/, '');
      if (n >= 3 && !t.includes('-') && (stem === t.toLowerCase() || syllables(stem) >= 3))
        complex++;
    }
    const found = clean
      .replace(ABBREV, '$1')
      .split(/(?<![.!?…])[.!?…]+["'”’)\]]*(?:\s+|$)|\n\s*\n/)
      .filter((s) => /[A-Za-z0-9]/.test(s)).length;
    const W = wordCount ?? tokens.length;
    const S = sentenceCount ?? found;
    const Y = syllableCount ?? syl;
    check(
      W > 0 && S > 0 && Y > 0,
      'Paste some English text, or fill in all three manual counts.',
      'text',
    );
    check(Y >= W, 'There must be at least one syllable per word.', 'syllableCount');
    const ease = 206.835 - 1.015 * (W / S) - 84.6 * (Y / W);
    const own = wordCount === null && tokens.length > 0;
    return {
      ease,
      level: BANDS.find(([min]) => ease >= min)![1],
      grade: 0.39 * (W / S) + 11.8 * (Y / W) - 15.59,
      fog: own ? 0.4 * (W / S + (100 * complex) / W) : null,
      ari: own ? 4.71 * (letters / W) + 0.5 * (W / S) - 21.43 : null,
      coleman: own ? 0.0588 * ((100 * letters) / W) - 0.296 * ((100 * S) / W) - 15.8 : null,
      words: W,
      sentences: S,
      syllableTotal: Y,
      perSentence: W / S,
      perWord: Y / W,
    };
  },
  examples: [
    {
      title: 'Sleep advice',
      inputs: {
        text: 'Most people need about eight hours of sleep each night. A regular schedule helps your body rest well. Try to go to bed at the same time every day, even on weekends. Keep your bedroom dark and quiet, and put your phone away before you sleep.',
      },
      outputs: {
        words: 46,
        sentences: 4,
        syllableTotal: 59,
        ease: 86.65380435,
        grade: 4.02978261,
        fog: 5.46956522,
        ari: 3.67195652,
        coleman: 5.78521739,
      },
    },
    {
      title: 'Health advice',
      inputs: {
        text: 'Regular exercise improves heart health. Researchers recommend moderate activity throughout the week.',
      },
      outputs: {
        words: 12,
        sentences: 2,
        syllableTotal: 27,
        ease: 10.395,
        grade: 13.3,
        fog: 22.4,
        ari: 15.7175,
        coleman: 21.89666667,
      },
    },
    {
      title: 'Children’s primer',
      inputs: { text: 'The cat sat on the mat. The dog ran to the park and the cat ran home.' },
      outputs: {
        words: 17,
        sentences: 2,
        syllableTotal: 17,
        ease: 113.6075,
        level: 'Very easy (5th grade)',
      },
    },
    {
      title: 'Manual counts',
      inputs: { wordCount: 200, sentenceCount: 10, syllableCount: 300 },
      outputs: { ease: 59.635, grade: 9.91, fog: null },
    },
  ],
  refusals: [{ inputs: { text: '' }, message: 'English text' }],
});
