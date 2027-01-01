import { check, defineFormula, f } from 'formulast';
import { clip, jsonSize, locator } from '../_shared/w1-text-util';
import { type Char, hex, inspect, type Kind, label, utf8 } from './inspect';

const FORMS = ['NFC', 'NFD', 'NFKC', 'NFKD'] as const;
const MOST_FINDINGS = 300;
const MOST_CHARS = 300;
const MOST_MIXED = 100;
const MOST_OUT = 40000;

const KINDS: Record<Kind, string> = {
  invisible: 'Invisible',
  control: 'Control',
  bidi: 'Direction control',
  space: 'Unusual space',
  lookalike: 'Look-alike',
  other: 'Other unusual',
};

const shown = (x: Char) => {
  const { c, ch, cat } = x.info;
  if (c === 32 || x.info.kind === 'invisible' || x.info.kind === 'bidi' || 'CZ'.includes(cat[0]))
    return '';
  return cat === 'Mn' || cat === 'Me' ? `◌${ch}` : ch;
};

export default defineFormula({
  title: 'Unicode inspector',
  summary: 'Reveals invisible, look-alike, and other hidden characters and normalizes text.',
  about:
    'Flags invisible characters, control codes other than tab and line breaks, direction controls, unusual spaces, and private-use, unassigned, or broken code points. Joiners and variation selectors in their usual places, as in emoji or Persian, are left alone. Look-alikes are about 200 common UTS #39 confusables resembling ASCII, plus fullwidth (outside CJK text), mathematical, Roman numeral, ligature, and letterlike forms. Letters of other scripts count only in a word mixed with Latin, or in a word of two or more made wholly of them in mostly Latin text. A word mixes scripts when no writing system covers it under UTS #39, though Latin beside one East Asian system is allowed. Cleaning drops hidden characters and replaces unusual spaces before normalizing. Tables list up to 300 rows. An empty report does not prove text is safe.',
  tags: [
    'unicode inspector',
    'invisible characters',
    'text tools',
    'zero width space',
    'homoglyph',
    'confusables',
    'unicode normalization',
    'code points',
    'find hidden characters in text',
  ],
  sources: [
    {
      title: 'Unicode Standard Annex #15: Unicode Normalization Forms',
      url: 'https://www.unicode.org/reports/tr15/',
    },
    {
      title: 'Unicode Technical Standard #39: Unicode Security Mechanisms',
      url: 'https://www.unicode.org/reports/tr39/',
    },
    {
      title: 'Unicode confusables data, version 17.0.0',
      url: 'https://www.unicode.org/Public/17.0.0/security/confusables.txt',
    },
  ],
  inputs: {
    text: f.bulk({ label: 'Text', maxLength: 5000 }),
    form: f.choice({
      label: 'Normalize to',
      default: 'keep',
      options: {
        keep: 'Leave as is',
        NFC: 'NFC (composed)',
        NFD: 'NFD (decomposed)',
        NFKC: 'NFKC (compatibility, composed)',
        NFKD: 'NFKD (compatibility, decomposed)',
      },
    }),
    clean: f.choice({
      label: 'Clean up',
      default: 'none',
      options: {
        none: 'Nothing',
        hidden: 'Remove hidden characters',
        all: 'Also replace look-alikes',
      },
      help: 'Removes invisible, control, direction, and lone surrogate characters and turns unusual spaces into plain ones. Private-use and unassigned characters stay.',
    }),
    typography: f.boolean({
      label: 'Flag curly quotes and en dashes',
      default: false,
    }),
  },
  outputs: {
    flagged: f.integer({ label: 'Flagged characters' }),
    length: f.integer({ label: 'Code points' }),
    scripts: f.text({ label: 'Scripts' }),
    mixedCount: f.integer({ label: 'Mixed-script words' }),
    notice: f.optional(f.text({ label: 'Note' })),
    result: f.code({ label: 'Resulting text', maxLength: 50000 }),
    revealed: f.code({ label: 'Text with flagged characters marked', maxLength: 50000 }),
    findings: f.table({
      label: 'Findings',
      max: MOST_FINDINGS,
      columns: {
        line: f.integer({ label: 'Line' }),
        column: f.integer({ label: 'Column' }),
        code: f.text({ label: 'Code point' }),
        kind: f.choice({ label: 'Kind', options: KINDS }),
        name: f.text({ label: 'Name' }),
        looksLike: f.optional(f.text({ label: 'Looks like' })),
      },
    }),
    mixed: f.table({
      label: 'Words mixing scripts',
      max: MOST_MIXED,
      columns: {
        word: f.text({ label: 'Word' }),
        line: f.integer({ label: 'Line' }),
        column: f.integer({ label: 'Column' }),
        scripts: f.text({ label: 'Scripts' }),
      },
    }),
    forms: f.table({
      label: 'Normalization forms',
      columns: {
        form: f.text({ label: 'Form' }),
        already: f.boolean({ label: 'Already in this form' }),
        length: f.integer({ label: 'Code points' }),
      },
    }),
    characters: f.table({
      label: 'Code points',
      max: MOST_CHARS,
      columns: {
        index: f.integer({ label: 'Index' }),
        code: f.text({ label: 'Code point' }),
        char: f.text({ label: 'Character' }),
        name: f.text({ label: 'Name' }),
        category: f.text({ label: 'Category' }),
        script: f.text({ label: 'Script' }),
        bytes: f.text({ label: 'UTF-8' }),
      },
    }),
  },
  compute: ({ text, form, clean, typography }) => {
    check(text.length, 'Enter some text to inspect.', 'text');
    check(!longRun(text), 'The text has more than 200 combining marks in a row.', 'text');
    const { chars, mixed, scripts } = inspect(text, typography);
    const where = locator(text);

    let flagged = 0;
    let revealed = '';
    let cut = false;
    let cleaned = '';
    const findings = [];
    for (const x of chars) {
      const { info, kind } = x;
      const { c, ch } = info;
      let piece = ch;
      let keep = ch;
      if (kind) {
        flagged++;
        piece = `[${hex(c)}]`;
        if (findings.length < MOST_FINDINGS)
          findings.push({
            ...where(x.at),
            code: hex(c),
            kind,
            name: info.name,
            looksLike: kind === 'lookalike' ? info.plain : null,
          });
        if (clean !== 'none') {
          if (kind === 'space') keep = info.cat === 'Zs' ? ' ' : '\n';
          else if (kind === 'lookalike') keep = clean === 'all' ? info.plain : ch;
          else if (kind !== 'other' || info.cat === 'Cs') keep = '';
        }
      }
      cleaned += keep;
      if (!cut) {
        if (revealed.length + piece.length > MOST_OUT) cut = true;
        else revealed += piece;
      }
    }

    const forms = FORMS.map((k) => {
      const t = text.normalize(k);
      return { form: k, already: t === text, length: t === text ? chars.length : count(t) };
    });
    let result = '';
    if (form !== 'keep' || clean !== 'none') {
      check(
        !longRun(cleaned),
        'Cleaning would leave more than 200 combining marks in a row.',
        'text',
      );
      result = form === 'keep' ? cleaned : cleaned.normalize(form);
      check(
        result.length <= MOST_OUT && jsonSize(result) <= 80000,
        'The normalized text is too long to show. Use a shorter text.',
        'text',
      );
    }

    const notes: string[] = [];
    if (flagged > MOST_FINDINGS)
      notes.push(`Showing the first ${MOST_FINDINGS} of ${flagged} findings.`);
    if (mixed.length > MOST_MIXED)
      notes.push(`Showing the first ${MOST_MIXED} mixed-script words.`);
    if (chars.length > MOST_CHARS)
      notes.push(`Listing the first ${MOST_CHARS} of ${chars.length} code points.`);
    if (cut) notes.push('The marked text is cut short.');
    if ((form !== 'keep' || clean !== 'none') && !result)
      notes.push('Nothing is left after cleaning.');

    return {
      flagged,
      length: chars.length,
      scripts: scripts.length ? clip(scripts.map((s) => s.script).join(', '), 200) : 'None',
      mixedCount: mixed.length,
      notice: notes.length ? notes.join(' ') : null,
      result,
      revealed: flagged ? revealed : '',
      findings,
      mixed: mixed.slice(0, MOST_MIXED).map((m) => ({
        word: clip(m.word, 80),
        ...where(chars[m.index].at),
        scripts: clip(m.scripts, 120),
      })),
      forms,
      characters: chars.slice(0, MOST_CHARS).map((x, index) => ({
        index,
        code: hex(x.info.c),
        char: shown(x),
        name: x.info.name,
        category: x.info.cat,
        script: label(x.info.script),
        bytes: utf8(x.info.c),
      })),
    };
  },
  checks: {
    'Findings fit the text': (o) =>
      o.flagged <= o.length && o.findings.length === Math.min(o.flagged, MOST_FINDINGS),
  },
  probes: [
    { text: '\u{1f3f4}\u{e0067}' },
    { text: `\u{1f3f4}${'\u{e0067}'.repeat(8)}\u{e007f}`.repeat(250) },
    { text: 'aж'.repeat(2500), clean: 'all', form: 'NFKD' },
    { text: '\u200b'.repeat(5000), clean: 'hidden' },
    { text: 'é\u0301漢한'.repeat(1000), form: 'NFD' },
    { text: `a${'\u0301\u0316'.repeat(100)}`.repeat(24), form: 'NFC' },
    { text: '\ufdfa'.repeat(5000) },
    { text: '👨\u200d👩\u200d👧'.repeat(600) },
    {
      text: Array.from({ length: 5000 }, (_, i) => String.fromCharCode(0x4e00 + i)).join(''),
    },
    {
      text: Array.from({ length: 2500 }, (_, i) => String.fromCodePoint(0x10000 + i * 37)).join(''),
    },
  ],
  examples: [
    {
      title: 'Spoofed sign-in link',
      inputs: {
        text: 'Sign in at p\u0430ypal.com\u200b to verify\u00a0your account',
        clean: 'all',
      },
      outputs: {
        flagged: 3,
        length: 45,
        scripts: 'Latin, Cyrillic',
        mixedCount: 1,
        result: 'Sign in at paypal.com to verify your account',
        revealed: 'Sign in at p[U+0430]ypal.com[U+200B] to verify[U+00A0]your account',
        findings: [
          { column: 13, code: 'U+0430', kind: 'lookalike', looksLike: 'a' },
          { column: 22, code: 'U+200B', kind: 'invisible' },
          { column: 33, code: 'U+00A0', kind: 'space' },
        ],
      },
    },
    {
      title: 'Composing a split accent',
      inputs: { text: 'Cafe\u0301', form: 'NFC' },
      outputs: {
        flagged: 0,
        length: 5,
        result: 'Caf\u00e9',
        forms: [
          { form: 'NFC', already: false, length: 4 },
          { form: 'NFD', already: true, length: 5 },
          { form: 'NFKC', already: false, length: 4 },
          { form: 'NFKD', already: true, length: 5 },
        ],
        characters: [
          {},
          {},
          {},
          { code: 'U+0065', bytes: '65' },
          { code: 'U+0301', bytes: 'CC 81' },
        ],
      },
    },
    {
      title: 'Disguised file extension',
      inputs: { text: 'invoice\u202efdp.exe', clean: 'hidden' },
      outputs: {
        flagged: 1,
        result: 'invoicefdp.exe',
        findings: [{ code: 'U+202E', kind: 'bidi', name: 'Right-to-left override' }],
      },
    },
    {
      title: 'Styled letters and ligatures',
      inputs: { text: '\ufb01le \uff21\uff22\uff23 \u2163', form: 'NFKC' },
      outputs: { flagged: 5, result: 'file ABC IV' },
    },
    {
      title: 'Ordinary Russian, Japanese, and emoji',
      inputs: { text: 'Привет, мир! 日本語のテキスト 👩\u200d💻' },
      outputs: { flagged: 0, mixedCount: 0 },
    },
  ],
  refusals: [{ inputs: { text: '' }, message: 'Enter some text' }],
});

const count = (s: string) =>
  /[\ud800-\udbff]/.test(s) ? s.replace(/[\ud800-\udbff][\udc00-\udfff]/g, '_').length : s.length;

/** Whether more than 200 combining marks follow one another. */
function longRun(s: string) {
  if (s.length <= 200) return false;
  const runs = s.match(/[\p{M}\uff9e\uff9f]+/gu);
  return runs?.some((r) => r.length > 200 && count(r) > 200) ?? false;
}
