import { check, defineFormula, f, refuse } from 'formulast';

const PAIRS = (
  'A .- B -... C -.-. D -.. E . F ..-. G --. H .... I .. J .--- K -.- L .-.. M -- N -. O --- P .--. ' +
  'Q --.- R .-. S ... T - U ..- V ...- W .-- X -..- Y -.-- Z --.. ' +
  '0 ----- 1 .---- 2 ..--- 3 ...-- 4 ....- 5 ..... 6 -.... 7 --... 8 ---.. 9 ----. ' +
  '. .-.-.- , --..-- ? ..--.. \' .----. / -..-. ( -.--. ) -.--.- : ---... = -...- + .-.-. - -....- " .-..-. @ .--.-.'
).split(' ');
const CODE = new Map<string, string>();
for (let i = 0; i < PAIRS.length; i += 2) CODE.set(PAIRS[i], PAIRS[i + 1]);
const BACK = new Map([...CODE].map(([k, v]) => [v, k]));

/** Length in dot units: dot 1, dash 3, gap inside a letter 1, between letters 3, between words 7. */
function units(words: string[][]) {
  let u = 0;
  words.forEach((w, wi) => {
    if (wi) u += 7;
    w.forEach((code, ci) => {
      if (ci) u += 3;
      for (const c of code) u += c === '.' ? 1 : 3;
      u += code.length - 1;
    });
  });
  return u;
}

export default defineFormula({
  title: 'Morse code',
  summary: 'Translates text into International Morse code or back, and times the transmission.',
  about:
    'International Morse code spells letters, digits, and common punctuation with dots and dashes. The direction is detected automatically. Letters are separated by a space and words by a slash; when decoding, three or more spaces or a vertical bar also split words. Characters with no Morse equivalent are skipped and listed. Transmission time uses standard timing, where one dot lasts 1.2 seconds divided by the speed in words per minute.',
  tags: [
    'morse code',
    'morse',
    'dots and dashes',
    'sos',
    'ham radio',
    'telegraph',
    'cw',
    'what is this in morse code',
  ],
  equation: 'dot = 1.2 s ÷ wpm\ndash = 3 dots; gaps = 1, 3, and 7 dots',
  sources: [
    {
      title: 'ITU-R M.1677-1, International Morse code',
      url: 'https://www.itu.int/rec/R-REC-M.1677',
    },
  ],
  inputs: {
    input: f.text({ label: 'Text or Morse code', multiline: true, maxLength: 2000 }),
    direction: f.choice({
      label: 'Direction',
      default: 'auto',
      options: { auto: 'Detect', encode: 'Text to Morse', decode: 'Morse to text' },
    }),
    wpm: f.number({ label: 'Sending speed', unit: 'wpm', min: 1, max: 100, default: 20 }),
  },
  outputs: {
    result: f.text({ label: 'Translation' }),
    detected: f.text({ label: 'Direction used' }),
    duration: f.number({ label: 'Transmission time', unit: 's', decimals: 2 }),
    length: f.integer({ label: 'Length in dot units' }),
    skipped: f.optional(f.text({ label: 'Skipped' })),
  },
  compute: ({ input, direction, wpm }) => {
    const norm = input
      .replace(/[·•∙⋅]/g, '.')
      .replace(/[–—−_]/g, '-')
      .trim();
    check(norm, 'Enter text or Morse code.', 'input');
    const decode =
      direction === 'decode' ||
      (direction === 'auto' && /^[.\-/\s|]+$/.test(norm) && /[.-]/.test(norm));
    const words: string[][] = [];
    const skipped = new Set<string>();
    let result: string;
    if (decode) {
      if (/[^.\-/\s|]/.test(norm))
        refuse('Morse code uses only dots, dashes, spaces, and slashes.', 'input');
      const out: string[] = [];
      for (const w of norm.split(/\s*[/|]\s*|\s{3,}|\n+/)) {
        const codes = w.split(/\s+/).filter(Boolean);
        if (!codes.length) continue;
        const kept: string[] = [];
        let s = '';
        for (const c of codes) {
          const ch = BACK.get(c);
          if (ch) {
            s += ch;
            kept.push(c);
          } else {
            s += '#';
            skipped.add(c);
          }
        }
        if (kept.length) words.push(kept);
        out.push(s);
      }
      result = out.join(' ');
    } else {
      const plain = input
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .toUpperCase();
      for (const w of plain.split(/\s+/)) {
        const codes: string[] = [];
        for (const ch of w) {
          const c = CODE.get(ch);
          if (c) codes.push(c);
          else skipped.add(ch);
        }
        if (codes.length) words.push(codes);
      }
      result = words.map((w) => w.join(' ')).join(' / ');
    }
    check(words.length, 'Nothing here can be written in Morse code.', 'input');
    const length = units(words);
    return {
      result,
      detected: decode ? 'Morse to text' : 'Text to Morse',
      duration: (length * 1.2) / wpm,
      length,
      skipped: skipped.size ? [...skipped].join(' ') : null,
    };
  },
  examples: [
    {
      title: 'Hello world',
      inputs: { input: 'Hello World' },
      outputs: { result: '.... . .-.. .-.. --- / .-- --- .-. .-.. -..', skipped: null },
    },
    {
      title: 'Decode SOS',
      inputs: { input: '... --- ...' },
      outputs: { result: 'SOS', length: 27, duration: 1.62 },
    },
    {
      title: 'The standard word PARIS',
      inputs: { input: 'PARIS PARIS', wpm: 12 },
      outputs: { length: 93, duration: 9.3 },
    },
    {
      title: 'Digits and punctuation',
      inputs: { input: 'Meet at 10:30!' },
      outputs: { result: '-- . . - / .- - / .---- ----- ---... ...-- -----', skipped: '!' },
    },
  ],
  refusals: [{ inputs: { input: '€€' }, message: 'Nothing here' }],
});
