// Common words whose syllable count the vowel rules get wrong.
const KNOWN = new Map<string, number>(
  (
    'every:2 everything:3 everyone:3 business:2 businesses:3 area:3 areas:3 idea:3 ideas:3 create:2 ' +
    'creates:2 created:3 creating:3 being:2 beings:2 science:2 sciences:3 quiet:2 poem:2 poems:2 ' +
    'real:1 really:2 something:2 sometimes:2 someone:2 somewhere:2 somebody:3 therefore:2 ' +
    'different:3 evening:2 wednesday:2 maybe:2 recipe:3 recipes:3 simile:3 naive:2 ratio:3 ' +
    'video:3 videos:3 radio:3 period:3 periods:3 experience:4 society:4 variety:4 usual:3 ' +
    'usually:4 actually:4 actual:3 individual:5 individuals:5 situation:4 evaluate:4 ' +
    'evaluation:5 restaurant:3 vegetable:3 comfortable:3 temperature:3 ocean:2 lion:2 diet:2 ' +
    'client:2 clients:2 via:2 media:3 piano:3 beyond:2 anyone:3 anymore:3 however:3 ' +
    'algorithm:4 algorithms:4 rhythm:2 fire:1 hour:1 hours:1 our:1 flower:2 power:2 ' +
    'eye:1 eyes:1 ' +
    'hundred:2 children:2 sacred:2 naked:2 wicked:2 beloved:3 biased:2 ' +
    'material:4 materials:4 serious:3 various:3 previous:3 obvious:3 curious:3 ' +
    'audience:3 ingredient:4 ingredients:4 easier:3 earlier:3 heavier:3 happier:3 ' +
    'studio:3 scenario:4 criteria:4 california:4 australia:4 ' +
    'genuine:3 fluid:2 fluids:2 ruin:2 fuel:2 cruel:2 annual:3 manual:3 visual:3 casual:3 ' +
    'influence:3 influences:4 continue:3 continued:3 value:2 values:2 issue:2 issues:2 ' +
    'argue:2 revenue:3 avenue:3 unique:2 technique:2 techniques:2 league:1 ' +
    'database:3 software:2 hardware:2 people:2 schedule:2 schedules:2 scheduled:2 ' +
    'otherwise:3 meanwhile:2 lifetime:2 baseline:2 framework:2 ' +
    'poet:2 poets:2 poetry:3 ' +
    'cooperate:4 coordinate:4 biology:4 geography:4 theory:3 theories:3 ' +
    'champion:3 reaction:3 realize:3 reality:4 initiate:4 appreciate:4 associate:4 museum:3 european:4 nuclear:3 linear:2'
  )
    .split(' ')
    .map((e) => {
      const [w, n] = e.split(':');
      return [w, Number(n)] as [string, number];
    }),
);

/** Estimates English syllables by counting vowel groups and correcting common patterns. */
export function syllables(word: string): number {
  const w = word
    .toLowerCase()
    .replace(/['’]s$/, '')
    .replace(/[^a-z]/g, '');
  const known = KNOWN.get(w);
  if (known) return known;
  if (w.length <= 3) return 1;

  // Count a stem and its suffix separately so that a silent e in the stem is dropped.
  const suffix = /^(.{3,}?)(fully|ful|lessly|less|ments|ment|ness|ly)$/.exec(w);
  if (suffix && w.length < 40 && /[aeiouy]/.test(suffix[1])) {
    const [, stem, end] = suffix;
    const add = end === 'fully' || end === 'lessly' ? 2 : 1;
    if (end === 'ly' && /[bcdfgkpt]l$/.test(stem)) return syllables(`${stem}e`);
    return syllables(stem) + add;
  }

  const s = w
    .replace(/^y/, '')
    .replace(/qu/g, 'q')
    .replace(/gu(?=[aei])/g, 'g');
  let n = (s.match(/[aeiouy]+/g) ?? []).length;

  // Silent final e, -es, and -ed.
  if (/[^aeiouy]e$/.test(s) && !/[^aeiouy]le$/.test(s)) n--;
  else if (/[^aeiouy]es$/.test(s) && !/(?:[sxzcg]|ch|sh|[^aeiouy]l)es$/.test(s)) n--;
  else if (/[^aeiouy]ed$/.test(s) && !/(?:[td]|[^aeiouy]l)ed$/.test(s)) n--;
  else if (/gue$/.test(s)) n--;

  // Vowel pairs usually spoken apart.
  n += (
    s.match(
      /[bdfgkmnprvz]ia|[^cgst]io(?!n)|[^gq]ua|[^gq]uo|[^gq]ue(?=[nl])|ii|eo(?=[lp])|ying|oing|eing/g,
    ) ?? []
  ).length;
  return Math.max(1, n);
}
