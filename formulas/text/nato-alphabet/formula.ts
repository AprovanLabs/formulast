import { check, defineFormula, f, refuse } from 'formulast';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const WORDS = (
  'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike ' +
  'November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu'
).split(' ');
const PLAIN = 'Zero One Two Three Four Five Six Seven Eight Nine'.split(' ');
const RADIO = 'Zero Wun Too Tree Fower Fife Six Seven Ait Niner'.split(' ');

const key = (w: string) => w.toLowerCase().replace(/[^a-z]/g, '');
const BACK = new Map<string, string>();
WORDS.forEach((w, i) => {
  BACK.set(key(w), LETTERS[i]);
});
PLAIN.forEach((w, i) => {
  BACK.set(key(w), String(i));
});
RADIO.forEach((w, i) => {
  BACK.set(key(w), String(i));
});
const EXTRA =
  'alpha=A juliet=J whisky=W nadazero=0 unaone=1 bissotwo=2 terrathree=3 kartefour=4 pantafive=5 soxisix=6 setteseven=7 oktoeight=8 novenine=9';
for (const p of EXTRA.split(' ')) BACK.set(p.split('=')[0], p.split('=')[1]);

const split = (s: string) =>
  s
    .trim()
    .split(/\s*[/|]\s*|\n+/)
    .map((g) => g.split(/[\s,]+/).filter(Boolean))
    .filter((g) => g.length);
const lookup = (w: string) =>
  /^[0-9]$/.test(w) ? w : /^[a-z-]+$/i.test(w) ? BACK.get(key(w)) : undefined;

export default defineFormula({
  title: 'NATO phonetic alphabet',
  summary: 'Spells out text in the NATO phonetic alphabet, or turns code words back into text.',
  about:
    'The international radiotelephony spelling alphabet gives each letter a distinct code word, so names and reference codes survive a noisy phone or radio link. The official spellings are Alfa and Juliett; Alpha and Juliet are also accepted when decoding. Digits can be read plainly or in the radio style, such as Tree, Fife, and Niner. A slash marks the gap between words. Input made of two or more code words is decoded automatically; a single word such as Mike is spelled out unless you choose to decode it. Punctuation is skipped and listed, and accented letters are read without their accents.',
  tags: [
    'nato alphabet',
    'phonetic alphabet',
    'spelling alphabet',
    'alfa bravo charlie',
    'alpha bravo',
    'icao',
    'how do you spell this',
    'spell over the phone',
  ],
  sources: [
    {
      title: 'NATO phonetic alphabet (ICAO Annex 10, Volume II)',
      url: 'https://en.wikipedia.org/wiki/NATO_phonetic_alphabet',
    },
  ],
  inputs: {
    input: f.text({ label: 'Text or code words', multiline: true, maxLength: 500 }),
    direction: f.choice({
      label: 'Direction',
      default: 'auto',
      options: { auto: 'Detect', encode: 'Text to code words', decode: 'Code words to text' },
    }),
    digits: f.choice({
      label: 'Digits',
      when: { direction: ['auto', 'encode'] },
      default: 'plain',
      options: { plain: 'Plain (Three, Nine)', radio: 'Radio (Tree, Niner)' },
    }),
  },
  outputs: {
    result: f.text({ label: 'Spelling' }),
    detected: f.text({ label: 'Direction used' }),
    count: f.integer({ label: 'Characters spelled' }),
    skipped: f.optional(f.text({ label: 'Skipped' })),
    letters: f.table({
      label: 'Character by character',
      max: 1000,
      columns: { char: f.text({ label: 'Character' }), word: f.text({ label: 'Code word' }) },
    }),
  },
  compute: ({ input, direction, digits }) => {
    check(input.trim(), 'Enter text or code words.', 'input');
    const nums = digits === 'radio' ? RADIO : PLAIN;
    const wordFor = (c: string) => (c >= 'A' ? WORDS[c.charCodeAt(0) - 65] : nums[Number(c)]);
    const groups = split(input);
    const flat = groups.flat();
    const decode =
      direction === 'decode' ||
      (direction === 'auto' &&
        flat.every((w) => lookup(w)) &&
        flat.filter((w) => !/^[0-9]$/.test(w)).length >= 2);
    const letters: { char: string; word: string }[] = [];
    const skipped = new Set<string>();
    const out: string[] = [];
    if (decode) {
      for (const g of groups) {
        let s = '';
        for (const w of g) {
          const c =
            lookup(w) ?? refuse(`“${w}” is not a code word in the spelling alphabet.`, 'input');
          letters.push({ char: c, word: wordFor(c) });
          s += c;
        }
        out.push(s);
      }
    } else {
      const plain = input.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
      for (const w of plain.split(/\s+/)) {
        const said: string[] = [];
        for (const c of w) {
          if (/^[A-Z0-9]$/.test(c)) {
            const word = wordFor(c);
            letters.push({ char: c, word });
            said.push(word);
          } else skipped.add(c);
        }
        if (said.length) out.push(said.join(' '));
      }
    }
    check(letters.length, 'Enter at least one letter A–Z or digit.', 'input');
    return {
      result: out.join(decode ? ' ' : ' / '),
      detected: decode ? 'Code words to text' : 'Text to code words',
      count: letters.length,
      skipped: skipped.size ? [...skipped].join(' ') : null,
      letters,
    };
  },
  examples: [
    {
      title: 'Booking reference',
      inputs: { input: 'K7QZ2M' },
      outputs: { result: 'Kilo Seven Quebec Zulu Two Mike', count: 6, skipped: null },
    },
    {
      title: 'Two words',
      inputs: { input: 'Jo Ng' },
      outputs: { result: 'Juliett Oscar / November Golf' },
    },
    {
      title: 'Radio digits',
      inputs: { input: '359', digits: 'radio' },
      outputs: { result: 'Tree Fife Niner' },
    },
    {
      title: 'Decode code words',
      inputs: { input: 'Alpha Juliet X-ray / Niner' },
      outputs: { result: 'AJX 9', detected: 'Code words to text' },
    },
    {
      title: 'Accents and punctuation',
      inputs: { input: 'Zoë!' },
      outputs: { result: 'Zulu Oscar Echo', skipped: '!' },
    },
    {
      title: 'A name that is also a code word',
      inputs: { input: 'Mike' },
      outputs: { result: 'Mike India Kilo Echo', detected: 'Text to code words' },
    },
    {
      title: 'Decode a single code word',
      inputs: { input: 'Mike', direction: 'decode' },
      outputs: { result: 'M' },
    },
  ],
  refusals: [{ inputs: { input: 'Alfa Banana', direction: 'decode' }, message: 'not a code word' }],
});
