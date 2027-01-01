import { check, defineFormula, f, refuse } from 'formulast';
import {
  type Bump,
  bump,
  compare,
  compareBuild,
  parse,
  parseRange,
  readIds,
  show,
  showRange,
  test,
  type Ver,
} from './semver';

const MAX = 500;
const PRE = ['premajor', 'preminor', 'prepatch', 'prerelease'];
const ALL = ['major', 'minor', 'patch', ...PRE, 'release'];
type Status = 'yes' | 'no' | 'pre' | 'invalid';

export default defineFormula({
  title: 'Semantic version range',
  summary: 'Tests, sorts, and bumps software versions against an npm-style range such as ^1.2.3.',
  about:
    'Follows Semantic Versioning 2.0.0 and the range rules of the npm semver package. Accepts comparators, ^, ~, ~>, x and * wildcards, partial versions, hyphen ranges, and || alternatives. By default a prerelease matches only when a comparator in the same alternative names that exact major.minor.patch with a prerelease tag, so even * skips prereleases. Versions need all three numbers, with an optional leading v. Build metadata is ignored for matching and only breaks ties when sorting. Bumping starts from the highest matching version, or the highest listed when none match. As in npm, a major bump of 2.0.0-rc.1 gives 2.0.0, and bumping drops build metadata. Tags such as latest, URLs, loose syntax, and numbers over 15 digits are not supported.',
  equation: [
    '^1.2.3 = >=1.2.3 <2.0.0-0    ^0.2.3 = >=0.2.3 <0.3.0-0    ^0.0.3 = >=0.0.3 <0.0.4-0',
    '~1.2.3 = >=1.2.3 <1.3.0-0    1.2.x = >=1.2.0 <1.3.0-0    1.x = >=1.0.0 <2.0.0-0',
    '>1.2 = >=1.3.0    <=1.2 = <1.3.0-0    1.2 - 2.3 = >=1.2.0 <2.4.0-0',
  ].join('\n'),
  tags: [
    'semver',
    'semantic versioning',
    'npm version range',
    'does version satisfy range',
    'sort versions',
    'bump version',
    'caret range',
    'prerelease',
  ],
  sources: [
    { title: 'Semantic Versioning 2.0.0', url: 'https://semver.org/spec/v2.0.0.html' },
    {
      title: 'node-semver, the semantic versioner for npm',
      url: 'https://github.com/npm/node-semver',
    },
  ],
  inputs: {
    versions: f.bulk({
      label: 'Versions',
      maxLength: 12000,
      help: 'Up to 500 versions separated by spaces, commas, or new lines, such as 1.4.2 or 2.0.0-rc.1.',
    }),
    range: f.text({
      label: 'Range',
      default: '*',
      maxLength: 300,
      help: 'For example ^1.2.3, ~1.2, 1.x, >=1.0.0 <2.0.0, 1.2.3 - 2.0.0, or ^1 || ^3. * means any release.',
    }),
    includePrerelease: f.boolean({
      label: 'Include all prereleases',
      default: false,
      help: 'Lets any prerelease inside the range match, like npm’s includePrerelease option.',
    }),
    bump: f.choice({
      label: 'Bump',
      options: {
        none: 'No bump',
        major: 'Major',
        minor: 'Minor',
        patch: 'Patch',
        premajor: 'Premajor',
        preminor: 'Preminor',
        prepatch: 'Prepatch',
        prerelease: 'Prerelease',
        release: 'Release a prerelease',
      },
      default: 'none',
    }),
    identifier: f.optional(
      f.text({
        label: 'Prerelease tag',
        maxLength: 40,
        when: { bump: PRE },
        help: 'Such as beta or rc, giving beta.0. Leave empty for a plain number.',
      }),
    ),
    bumpFrom: f.choice({
      label: 'Bump from',
      options: { match: 'Highest match', newest: 'Highest listed version' },
      default: 'match',
      when: { bump: ALL },
      advanced: true,
    }),
    order: f.choice({
      label: 'Order',
      options: { asc: 'Oldest first', desc: 'Newest first', given: 'As given' },
      default: 'asc',
      advanced: true,
    }),
  },
  headline: { bump: Object.fromEntries(ALL.map((k) => [k, 'bumped'])) },
  outputs: {
    verdict: f.text({ label: 'Result' }),
    highest: f.optional(f.text({ label: 'Highest match' })),
    lowest: f.optional(f.text({ label: 'Lowest match' })),
    matched: f.integer({ label: 'Matching versions' }),
    invalid: f.integer({ label: 'Invalid versions' }),
    expanded: f.text({ label: 'Range as comparators' }),
    bumped: f.optional(f.text({ label: 'Bumped version' })),
    bumpedFrom: f.optional(f.text({ label: 'Bumped from' })),
    bumpedMatches: f.optional(f.boolean({ label: 'Bumped version matches range' })),
    rows: f.table({
      label: 'Versions',
      max: MAX,
      columns: {
        version: f.text({ label: 'Version' }),
        status: f.choice({
          label: 'Status',
          options: {
            yes: 'Matches',
            no: 'Outside',
            pre: 'Prerelease excluded',
            invalid: 'Invalid',
          },
        }),
        major: f.optional(f.integer({ label: 'Major' })),
        minor: f.optional(f.integer({ label: 'Minor' })),
        patch: f.optional(f.integer({ label: 'Patch' })),
        prerelease: f.optional(f.text({ label: 'Prerelease' })),
        build: f.optional(f.text({ label: 'Build' })),
      },
    }),
    matching: f.optional(f.code({ label: 'Matching versions, one per line', maxLength: 13000 })),
  },
  compute: (i) => {
    const inc = i.includePrerelease;
    check(i.range.trim(), 'Enter a range, or * for any release.', 'range');
    const range = parseRange(i.range, inc);
    const items = i.versions.split(/[\s,]+/).filter(Boolean);
    check(items.length, 'Enter at least one version.', 'versions');
    check(items.length <= MAX, `Give at most ${MAX} versions at a time.`, 'versions');
    const all = items.map((raw, at) => {
      const v = parse(raw);
      const status: Status = v ? test(range, v, inc) : 'invalid';
      return { raw, at, v, status };
    });
    const good = all.filter((e): e is typeof e & { v: Ver } => e.v !== null);
    check(
      good.length,
      `"${items[0].slice(0, 40)}" is not a valid version. Use the form 1.2.3 or 1.2.3-beta.1.`,
      'versions',
    );
    const sorted = good.slice().sort((a, b) => compareBuild(a.v, b.v) || a.at - b.at);
    let hi: Ver | null = null;
    let lo: Ver | null = null;
    let matched = 0;
    for (const { v, status } of good) {
      if (status !== 'yes') continue;
      matched++;
      if (!hi || compare(v, hi) > 0) hi = v;
      if (!lo || compare(v, lo) < 0) lo = v;
    }
    const bad = all.filter((e) => !e.v);
    const shown =
      i.order === 'given'
        ? all
        : [...(i.order === 'desc' ? sorted.slice().reverse() : sorted), ...bad];

    let verdict: string;
    if (all.length === 1)
      verdict = matched
        ? `${show(good[0].v)} matches`
        : `${show(good[0].v)} ${good[0].status === 'pre' ? 'is an excluded prerelease' : 'does not match'}`;
    else
      verdict = hi
        ? `${matched} of ${all.length} match, highest ${show(hi)}`
        : `None of ${all.length} match`;

    let bumped: Ver | null = null;
    let from: Ver | null = null;
    if (i.bump !== 'none') {
      const id = PRE.includes(i.bump) ? (i.identifier ?? '').trim() : '';
      check(
        !id || (readIds(id, true) && id.split('.').every((x) => /[A-Za-z]/.test(x))),
        'Each part of a prerelease tag needs a letter and may use digits and hyphens, such as beta or rc.fix.',
        'identifier',
      );
      from = (i.bumpFrom === 'match' && hi) || sorted[sorted.length - 1].v;
      bumped =
        bump(from, i.bump as Bump, id) ?? refuse(`${show(from)} is already a release.`, 'bump');
      check(
        parse(show(bumped)),
        'The bumped version is too long or its numbers are too large.',
        'bump',
      );
    }
    const list = shown.filter((e) => e.status === 'yes').map((e) => show(e.v!, true));
    return {
      verdict,
      highest: hi && show(hi, true),
      lowest: lo && show(lo, true),
      matched,
      invalid: bad.length,
      expanded: showRange(range),
      bumped: bumped && show(bumped),
      bumpedFrom: from && show(from, true),
      bumpedMatches: bumped ? test(range, bumped, inc) === 'yes' : null,
      rows: shown.map(({ raw, v, status }) => ({
        version: v ? show(v, true) : raw.length > 60 ? `${raw.slice(0, 59)}…` : raw,
        status,
        major: v ? v.n[0] : null,
        minor: v ? v.n[1] : null,
        patch: v ? v.n[2] : null,
        prerelease: v?.pre.join('.') || null,
        build: v?.build.join('.') || null,
      })),
      matching: list.length ? list.join('\n') : null,
    };
  },
  checks: {
    'Counts agree with the table': (o) =>
      o.matched === o.rows.filter((r) => r.status === 'yes').length &&
      o.invalid === o.rows.filter((r) => r.status === 'invalid').length &&
      o.matched > 0 === (o.highest !== null),
  },
  probes: [
    {
      versions: Array.from({ length: 400 }, (_, k) => `${k % 7}.${k % 13}.${k % 5}-rc.${k}`).join(
        ' ',
      ),
    },
    { versions: '1.0.0-999999999999999', bump: 'prerelease' },
    { range: `${'1.2.3-a || '.repeat(25)}2` },
  ],
  examples: [
    {
      title: 'Newest compatible package version',
      inputs: {
        versions: '1.4.1\n1.4.2\n1.10.0\n1.9.0\n1.11.0-beta.2\n2.0.0-rc.1\n2.0.0',
        range: '^1.4.2',
      },
      outputs: {
        highest: '1.10.0',
        lowest: '1.4.2',
        matched: 3,
        expanded: '>=1.4.2 <2.0.0-0',
        matching: '1.4.2\n1.9.0\n1.10.0',
      },
    },
    {
      title: 'Supported versions across alternatives',
      inputs: {
        versions: '1.2.8, 1.3.0, 2.1.9, 2.2.0, 3.0.4, latest',
        range: '>=1.2.7 <1.3.0 || ~2.1 || 3.0.x',
        bump: 'minor',
        order: 'desc',
      },
      outputs: {
        expanded: '>=1.2.7 <1.3.0 || >=2.1.0 <2.2.0-0 || >=3.0.0 <3.1.0-0',
        invalid: 1,
        bumped: '3.1.0',
        bumpedMatches: false,
        matching: '3.0.4\n2.1.9\n1.2.8',
      },
    },
    {
      title: 'Zero-major range with a beta',
      inputs: {
        versions: '0.2.3-alpha 0.2.3-beta.4 0.2.3 0.2.4-beta 0.3.0',
        range: '^0.2.3-beta.1',
        bump: 'preminor',
        identifier: 'beta',
      },
      outputs: {
        expanded: '>=0.2.3-beta.1 <0.3.0-0',
        matching: '0.2.3-beta.4\n0.2.3',
        bumped: '0.3.0-beta.0',
        rows: [
          { status: 'no' },
          { status: 'yes' },
          { status: 'yes' },
          { status: 'pre' },
          { status: 'no' },
        ],
      },
    },
    {
      title: 'Hyphen range including prereleases',
      inputs: {
        versions: '1.2.2\n2.3.9\n2.4.0-0\n2.3.5-rc.1',
        range: '1.2.3 - 2.3',
        includePrerelease: true,
      },
      outputs: { expanded: '>=1.2.3-0 <2.4.0-0', lowest: '2.3.5-rc.1', highest: '2.3.9' },
    },
    {
      title: 'Next release candidate',
      inputs: {
        versions: '1.8.0\n2.0.0-rc.1',
        range: '^1.0.0',
        bump: 'prerelease',
        identifier: 'rc',
        bumpFrom: 'newest',
      },
      outputs: { bumpedFrom: '2.0.0-rc.1', bumped: '2.0.0-rc.2' },
    },
    {
      title: 'Spec ordering, then final release',
      inputs: {
        versions:
          '1.0.0-rc.1 1.0.0-beta.11 1.0.0-alpha.beta 1.0.0-beta 1.0.0-alpha.1 1.0.0-beta.2 1.0.0-alpha',
        bump: 'release',
      },
      outputs: {
        matched: 0,
        bumped: '1.0.0',
        rows: [
          { version: '1.0.0-alpha' },
          { version: '1.0.0-alpha.1' },
          { version: '1.0.0-alpha.beta' },
          { version: '1.0.0-beta' },
          { version: '1.0.0-beta.2' },
          { version: '1.0.0-beta.11' },
          { version: '1.0.0-rc.1' },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { versions: '1.0.0', range: 'latest' }, message: 'not version ranges' },
    { inputs: { versions: '1.2' }, message: 'not a valid version' },
  ],
});
