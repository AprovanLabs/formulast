import { check, defineFormula, f, plural, refuse } from 'formulast';
import { type Budget, type Compiled, compile, expand, makePath, matches, type Path } from './match';

const MAX_PATTERNS = 100;
const MAX_PATHS = 500;
const MAX_LEN = 300;
const STEPS = 200000;

interface Rule {
  text: string;
  line: number;
  alts: Compiled[];
  negate: boolean;
  dirOnly: boolean;
  anchored: boolean;
}

const clip = (s: string) => (s.length > 50 ? `${s.slice(0, 49)}…` : s);

/** Drops trailing spaces unless escaped, as git does. */
function trimEnd(s: string): string {
  let keep = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      keep = Math.min(i + 1, s.length);
    } else if (s[i] !== ' ') keep = i + 1;
  }
  return s.slice(0, keep);
}

function globRule(text: string, line: number, fold: boolean): Rule {
  const fail = (m: string): never => refuse(`Pattern “${clip(text)}” ${m}`, 'patterns');
  if (text[0] === '!')
    fail('starts with !. Negation is only supported in gitignore mode; write a literal ! as \\!.');
  if (text[0] === '#')
    fail('starts with #, which some tools read as a comment. Write a literal # as \\#.');
  if (/\([^)]*\|[^)]*\)/.test(text)) fail('uses (a|b) groups, which are not supported. Use {a,b}.');
  const alts = expand(text, fail).map((a) => {
    if (!a) fail('has an empty alternative.');
    return compile(a, false, fold, fail);
  });
  return { text, line, alts, negate: false, dirOnly: false, anchored: true };
}

function gitRule(raw: string, line: number, fold: boolean): Rule | null {
  if (raw[0] === '#') return null;
  const text = trimEnd(raw);
  if (!text) return null;
  const fail = (m: string): never => refuse(`Line ${line}, “${clip(text)}”, ${m}`, 'patterns');
  let p = text;
  const negate = p[0] === '!';
  if (negate) p = p.slice(1);
  const dirOnly = p.endsWith('/');
  if (dirOnly) {
    p = p.slice(0, -1);
    if (/(^|[^\\])(\\\\)*\\$/.test(p)) fail('escapes a /, which is not supported.');
  }
  if (!p) fail('is empty.');
  const anchored = p.includes('/');
  if (p[0] === '/') p = p.slice(1);
  if (!p) fail('is empty.');
  return { text, line, alts: [compile(p, true, fold, fail)], negate, dirOnly, anchored };
}

export default defineFormula({
  title: 'Glob matcher',
  summary:
    'Tests file paths against glob patterns or gitignore rules and shows which pattern decided each one.',
  about:
    'Glob mode matches whole paths: * and ? stay within one folder, ** spans folders, [a-z], [!a], and [:digit:] match sets, {a,b} gives choices, and \\ escapes. A trailing /** needs at least one more segment, as in minimatch. Wildcards skip dotfiles unless allowed. Extended globs, brace ranges, negation, and ./ or trailing slashes are refused. Gitignore mode reads the patterns as one root .gitignore: # comments, ! to re-include, a leading or inner / to anchor, a trailing / for folders only, and the last match wins. Nothing inside an ignored folder can be re-included, and braces are literal. End a path with / to mark a folder. Matching never backtracks. ? matches one character, where git matches one byte. Up to 100 patterns and 500 paths.',
  tags: [
    'glob',
    'gitignore',
    'glob pattern',
    'wildcard',
    'file matching',
    'minimatch',
    'check-ignore',
    'globstar',
    'developer tools',
    'does this glob match',
  ],
  sources: [
    {
      title: 'Git documentation: gitignore pattern format',
      url: 'https://git-scm.com/docs/gitignore',
    },
    {
      title: 'POSIX pattern matching notation',
      url: 'https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html#tag_19_14',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Mode',
      options: { glob: 'Glob patterns', gitignore: 'Gitignore rules' },
      default: 'glob',
    }),
    patterns: f.code({
      label: 'Patterns',
      maxLength: 4000,
      help: 'One per line. A path matches when any pattern matches it.',
      follows: {
        mode: {
          gitignore: {
            label: 'Gitignore rules',
            help: 'The contents of a .gitignore file at the repository root.',
          },
        },
      },
    }),
    paths: f.bulk({
      label: 'Paths',
      maxLength: 15000,
      help: 'One per line, using / between folders.',
      follows: {
        mode: {
          gitignore: {
            help: 'One per line, relative to the repository root. End a path with / to mark it as a folder.',
          },
        },
      },
    }),
    dotfiles: f.boolean({
      label: 'Let wildcards match dotfiles',
      default: false,
      when: { mode: 'glob' },
      help: 'Off: names starting with . match only a pattern that spells out the dot, as in most shells and glob libraries.',
    }),
    ignoreCase: f.boolean({
      label: 'Ignore case',
      default: false,
      advanced: true,
      help: 'Treats A-Z and a-z alike. Other letters stay case-sensitive. In gitignore mode a lone capital in brackets, as in [A], matches nothing, as in git.',
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    count: f.hidden(
      f.integer({ label: 'Matched', follows: { mode: { gitignore: { label: 'Ignored' } } } }),
    ),
    results: f.table({
      label: 'Paths tested',
      max: MAX_PATHS,
      columns: {
        path: f.text({ label: 'Path' }),
        matched: f.boolean({
          label: 'Matched',
          follows: { mode: { gitignore: { label: 'Ignored' } } },
        }),
        pattern: f.text({ label: 'Deciding pattern' }),
        reason: f.text({ label: 'Why' }),
      },
    }),
    selected: f.code({
      label: 'Matching paths',
      maxLength: 20000,
      follows: { mode: { gitignore: { label: 'Ignored paths' } } },
    }),
    rest: f.code({
      label: 'Other paths',
      maxLength: 20000,
      follows: { mode: { gitignore: { label: 'Kept paths' } } },
    }),
    unused: f.list({
      label: 'Patterns that decided nothing',
      of: f.text({ label: 'Pattern' }),
    }),
  },
  compute: ({ mode, patterns, paths, dotfiles, ignoreCase: fold }) => {
    const git = mode === 'gitignore';
    const rules: Rule[] = [];
    let alts = 0;
    patterns.split(/\r?\n/).forEach((raw, i) => {
      const text = git ? raw : raw.trim();
      if (!text) return;
      check(
        text.length <= MAX_LEN,
        `Pattern on line ${i + 1} is longer than ${MAX_LEN} characters.`,
        'patterns',
      );
      const r = git ? gitRule(text, i + 1, fold) : globRule(text, i + 1, fold);
      if (!r) return;
      rules.push(r);
      alts += r.alts.length;
      check(rules.length <= MAX_PATTERNS, `Use at most ${MAX_PATTERNS} patterns.`, 'patterns');
      check(alts <= 300, 'The braces expand to more than 300 patterns in total.', 'patterns');
    });
    check(rules.length, 'Enter at least one pattern.', 'patterns');

    const lines = paths
      .split(/\r?\n/)
      .map((l) => (git ? l : l.trim()))
      .filter((l) => l.trim());
    check(lines.length, 'Enter at least one path.', 'paths');
    check(lines.length <= MAX_PATHS, `Use at most ${MAX_PATHS} paths.`, 'paths');

    const b: Budget = { left: STEPS };
    const used = new Set<Rule>();
    // Verdict for each folder seen, keyed by its path.
    const seen = new Map<string, Rule | null>();

    const decide = (path: Path, len: number, dir: boolean): Rule | null => {
      const base: Path = { abs: false, segs: [path.segs[len - 1]], codes: [path.codes[len - 1]] };
      for (let i = rules.length - 1; i >= 0; i--) {
        const r = rules[i];
        if (r.dirOnly && !dir) continue;
        if (
          r.anchored
            ? matches(r.alts[0], path, len, fold, true, b)
            : matches(r.alts[0], base, 1, fold, true, b)
        )
          return r;
      }
      return null;
    };

    const results = lines.map((line) => {
      const fail = (m: string): never => refuse(`Path “${clip(line)}” ${m}`, 'paths');
      if (line.length > MAX_LEN) fail(`is longer than ${MAX_LEN} characters.`);
      let p = line;
      const abs = p[0] === '/';
      if (abs) {
        if (git) fail('starts with /. Give paths relative to the repository root.');
        p = p.slice(1);
      }
      const dir = p.endsWith('/');
      if (dir) {
        if (!git) fail('ends with /. Remove the trailing slash in glob mode.');
        p = p.slice(0, -1);
      }
      const segs = p.split('/');
      for (const s of segs) {
        if (!s) fail('has an empty segment.');
        if (s === '.' || s === '..') fail(`contains a “${s}” segment. Write the path without it.`);
      }
      const path = makePath(segs, abs, fold);
      let rule: Rule | null = null;
      let reason = git ? 'No rule applies' : 'No pattern matches';
      let matched = false;
      if (git) {
        let key = '';
        for (let k = 1; k < segs.length; k++) {
          key += `/${segs[k - 1]}`;
          let r = seen.get(key);
          if (r === undefined) {
            r = decide(path, k, true);
            seen.set(key, r);
          }
          if (r && !r.negate) {
            rule = r;
            matched = true;
            reason = `Inside ignored folder ${segs.slice(0, k).join('/')}/ (line ${r.line})`;
            break;
          }
        }
        if (!rule) {
          rule = decide(path, segs.length, dir);
          if (rule) {
            matched = !rule.negate;
            reason = `${matched ? 'Ignored' : 'Re-included'} by line ${rule.line}`;
          }
        }
      } else
        for (const r of rules)
          if (r.alts.some((g) => matches(g, path, segs.length, fold, dotfiles, b))) {
            rule = r;
            matched = true;
            reason = `Matches line ${r.line}`;
            break;
          }
      if (rule) used.add(rule);
      return { path: line, matched, pattern: rule ? rule.text : '', reason };
    });
    const yes = results.filter((r) => r.matched).map((r) => r.path);
    return {
      result: `${yes.length} of ${plural(results.length, 'path')} ${git ? 'ignored' : 'matched'}`,
      count: yes.length,
      results,
      selected: yes.join('\n'),
      rest: results
        .filter((r) => !r.matched)
        .map((r) => r.path)
        .join('\n'),
      unused: rules.filter((r) => !used.has(r)).map((r) => r.text),
    };
  },
  checks: {
    'Count agrees with rows': (o) => o.count === o.results.filter((r) => r.matched).length,
  },
  probes: [
    {
      patterns: '*a*a*a*a*a*b\n**/*a*/**/*a*c',
      paths: Array.from({ length: 100 }, (_, i) => `a/aa/${'a'.repeat(80)}${i}`).join('\n'),
    },
    {
      mode: 'gitignore',
      patterns: Array.from({ length: 50 }, (_, i) => `**/x*${i}*/**/*.q${i}`).join('\n'),
      paths: Array.from({ length: 200 }, (_, i) => `d${i}/x1/x2/x3/file.q`).join('\n'),
    },
    { patterns: '{a,b}{a,b}{a,b}{a,b}{a,b}{a,b}*', paths: 'ababab\n'.repeat(400) },
  ],
  examples: [
    {
      title: 'Find source files',
      inputs: {
        patterns: 'src/**/*.{ts,tsx}\n*.config.js',
        paths:
          'src/index.ts\nsrc/ui/Button.tsx\nsrc/ui/styles.css\ntest/index.test.ts\nvite.config.js\nsrc/.hidden/a.ts',
      },
      outputs: { count: 3, selected: 'src/index.ts\nsrc/ui/Button.tsx\nvite.config.js' },
    },
    {
      title: 'Gitignore with an exception',
      inputs: {
        mode: 'gitignore',
        patterns: '# Build output\n/build/\n*.log\n!keep.log\nnode_modules/',
        paths:
          'build/app.js\nsrc/build/app.js\ndebug.log\nlogs/keep.log\npkg/node_modules/x/index.js\nREADME.md',
      },
      outputs: {
        count: 3,
        selected: 'build/app.js\ndebug.log\npkg/node_modules/x/index.js',
      },
    },
    {
      title: 'Cannot re-include inside an ignored folder',
      inputs: {
        mode: 'gitignore',
        patterns: 'logs/\n!logs/keep.txt\nout/*\n!out/keep.txt',
        paths: 'logs/keep.txt\nout/keep.txt\nout/drop.txt',
      },
      outputs: {
        results: [
          { matched: true, pattern: 'logs/' },
          { matched: false, pattern: '!out/keep.txt' },
          { matched: true, pattern: 'out/*' },
        ],
      },
    },
    {
      title: 'Character sets and dotfiles',
      inputs: {
        patterns: 'img/photo-202[0-4]-??.jpg\n**/*.env',
        paths: 'img/photo-2023-07.jpg\nimg/photo-2025-07.jpg\n.env\napp/.env',
        dotfiles: true,
      },
      outputs: { selected: 'img/photo-2023-07.jpg\n.env\napp/.env' },
    },
    {
      title: 'Documentation folders at any depth',
      inputs: {
        mode: 'gitignore',
        patterns: 'Documentation/**/*.html\n**/temp',
        paths:
          'Documentation/git.html\nDocumentation/ppc/ppc.html\ntools/perf/Documentation/perf.html\na/b/temp',
      },
      outputs: { selected: 'Documentation/git.html\nDocumentation/ppc/ppc.html\na/b/temp' },
    },
  ],
  refusals: [
    { inputs: { patterns: 'src/@(a|b).js', paths: 'src/a.js' }, message: 'Use {a,b}' },
    { inputs: { patterns: 'file[0-9', paths: 'file1' }, message: 'closing ]' },
  ],
});
