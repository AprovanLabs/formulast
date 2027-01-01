import { check, defineFormula, f } from 'formulast';

const SOUND = '01230120022455012623010202'; // A to Z
const code = (ch: string) => SOUND[ch.charCodeAt(0) - 65];

const clean = (s: string) =>
  s
    .normalize('NFD')
    .toUpperCase()
    .replace(/ß/g, 'SS')
    .replace(/Ø/g, 'O')
    .replace(/Æ/g, 'AE')
    .replace(/Ł/g, 'L')
    .replace(/[^A-Z]/g, '');

function soundex(w: string) {
  let out = w[0];
  let last = code(w[0]);
  for (let i = 1; i < w.length && out.length < 4; i++) {
    const ch = w[i];
    if (ch === 'H' || ch === 'W') continue;
    const c = code(ch);
    if (c !== '0' && c !== last) out += c;
    last = c;
  }
  return out.padEnd(4, '0');
}

const isV = (c: string | undefined) => !!c && 'AEIOU'.includes(c);
const isF = (c: string | undefined) => !!c && 'EIY'.includes(c);

function metaphone(word: string) {
  let w = word;
  const two = w.slice(0, 2);
  if (['KN', 'GN', 'PN', 'AE', 'WR'].includes(two)) w = w.slice(1);
  else if (w[0] === 'X') w = `S${w.slice(1)}`;
  else if (two === 'WH') w = `W${w.slice(2)}`;
  let out = '';
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const p = w[i - 1];
    const n = w[i + 1];
    const rest = w.slice(i, i + 4);
    if (c === p && c !== 'C') continue;
    if (isV(c)) {
      if (i === 0) out += c;
      continue;
    }
    switch (c) {
      case 'B':
        if (!(p === 'M' && n === undefined)) out += 'B';
        break;
      case 'C':
        if (rest.startsWith('CIA') || n === 'H') out += p === 'S' && n === 'H' ? 'K' : 'X';
        else if (isF(n)) out += p === 'S' ? '' : 'S';
        else out += 'K';
        break;
      case 'D':
        if (n === 'G' && isF(w[i + 2])) {
          out += 'J';
          i += 2;
        } else out += 'T';
        break;
      case 'G':
        if (n === 'H' && !isV(w[i + 2])) break;
        if (i > 0 && (rest === 'GN' || (rest === 'GNED' && i + 4 === w.length))) break;
        out += isF(n) ? 'J' : 'K';
        break;
      case 'H':
        if (isV(n) && !(p && 'CSPTG'.includes(p))) out += 'H';
        break;
      case 'K':
        if (p !== 'C') out += 'K';
        break;
      case 'P':
        out += n === 'H' ? 'F' : 'P';
        break;
      case 'Q':
        out += 'K';
        break;
      case 'S':
        out += n === 'H' || /^SI[AO]/.test(rest) ? 'X' : 'S';
        break;
      case 'T':
        if (/^TI[AO]/.test(rest)) out += 'X';
        else if (n === 'H') out += '0';
        else if (!rest.startsWith('TCH')) out += 'T';
        break;
      case 'V':
        out += 'F';
        break;
      case 'W':
      case 'Y':
        if (isV(n)) out += c;
        break;
      case 'X':
        out += 'KS';
        break;
      case 'Z':
        out += 'S';
        break;
      default:
        out += c;
    }
  }
  return out;
}

export default defineFormula({
  title: 'Phonetic codes',
  summary: 'Computes Soundex and Metaphone codes so that names which sound alike can be matched.',
  about:
    'Phonetic codes reduce a name to a key shared by spellings that sound similar, which helps in genealogy and in finding duplicate records. Soundex follows the rules used for the US census: the first letter plus three digits, where H and W don’t separate consonants of the same group. Metaphone applies English spelling rules and writes the “th” sound as 0 and “sh” as X. Published Metaphone implementations disagree on some edge cases. Each entry is coded as one word, ignoring accents, spaces, and punctuation. For surnames with a prefix such as Van or De, also try the name without it.',
  tags: [
    'soundex',
    'metaphone',
    'phonetic',
    'name matching',
    'genealogy',
    'fuzzy matching',
    'census',
    'sounds like',
    'what is my soundex code',
  ],
  equation: 'Soundex: 1 BFPV, 2 CGJKQSXZ, 3 DT, 4 L, 5 MN, 6 R',
  sources: [
    {
      title: 'US National Archives, The Soundex Indexing System',
      url: 'https://www.archives.gov/research/census/soundex',
    },
    { title: 'Lawrence Philips, Hanging on the Metaphone, Computer Language 7(12), 1990' },
  ],
  inputs: {
    name: f.text({ label: 'Name', maxLength: 100 }),
    others: f.text({
      label: 'Names to compare',
      multiline: true,
      maxLength: 4000,
      default: '',
      help: 'Optional, one per line or separated by commas.',
    }),
    limit: f.integer({
      label: 'Longest Metaphone code',
      min: 0,
      max: 50,
      default: 0,
      advanced: true,
      help: '0 keeps the full code. Some software cuts it at 4.',
    }),
  },
  outputs: {
    soundex: f.text({ label: 'Soundex' }),
    metaphone: f.text({ label: 'Metaphone' }),
    matches: f.optional(f.integer({ label: 'Names sharing either code' })),
    compared: f.table({
      label: 'Comparison',
      columns: {
        other: f.text({ label: 'Name' }),
        sx: f.text({ label: 'Soundex' }),
        mp: f.text({ label: 'Metaphone' }),
        same: f.text({ label: 'Matches on' }),
      },
    }),
  },
  compute: ({ name, others, limit }) => {
    const w = clean(name);
    check(w, 'Enter a name written in Latin letters.', 'name');
    const mp = (s: string) => (limit ? metaphone(s).slice(0, limit) : metaphone(s));
    const sx = soundex(w);
    const m = mp(w);
    const list = others
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter((s) => clean(s));
    check(list.length <= 100, 'Compare at most 100 names.', 'others');
    let hits = 0;
    const compared = list.map((o) => {
      const c = clean(o.slice(0, 100));
      const a = soundex(c);
      const b = mp(c);
      const same =
        a === sx && b === m ? 'Both' : a === sx ? 'Soundex' : b === m ? 'Metaphone' : 'Neither';
      if (same !== 'Neither') hits++;
      return { other: o.slice(0, 100), sx: a, mp: b, same };
    });
    return { soundex: sx, metaphone: m, matches: list.length ? hits : null, compared };
  },
  examples: [
    {
      title: 'Smith and its variants',
      inputs: { name: 'Smith', others: 'Smyth\nSmythe\nSneath\nJones' },
      outputs: {
        soundex: 'S530',
        metaphone: 'SM0',
        compared: [
          { sx: 'S530', mp: 'SM0', same: 'Both' },
          { sx: 'S530', mp: 'SM0', same: 'Both' },
          { sx: 'S530', mp: 'SN0', same: 'Soundex' },
          { sx: 'J520', mp: 'JNS', same: 'Neither' },
        ],
      },
    },
    {
      title: 'Washington',
      inputs: { name: 'Washington' },
      outputs: { soundex: 'W252', metaphone: 'WXNKTN' },
    },
    {
      title: 'Ashcraft, where H is ignored',
      inputs: { name: 'Ashcraft' },
      outputs: { soundex: 'A261', metaphone: 'AXKRFT' },
    },
    {
      title: 'Tymczak',
      inputs: { name: 'Tymczak' },
      outputs: { soundex: 'T522', metaphone: 'TMKSK' },
    },
    {
      title: 'Pfister',
      inputs: { name: 'Pfister' },
      outputs: { soundex: 'P236', metaphone: 'PFSTR' },
    },
    {
      title: 'Silent K in Knight',
      inputs: { name: 'Knight' },
      outputs: { soundex: 'K523', metaphone: 'NT' },
    },
    {
      title: 'Thompson cut to four',
      inputs: { name: 'Thompson', limit: 4 },
      outputs: { soundex: 'T512', metaphone: '0MPS' },
    },
  ],
  refusals: [{ inputs: { name: '123' }, message: 'Latin letters' }],
});
