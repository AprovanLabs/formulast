import { check, defineFormula, f } from 'formulast';
import { jsonSize, linesOf } from '../_shared/w1-text-util';
import {
  editSimilarity,
  encoder,
  indelSimilarity,
  jaroWinkler,
  type Pattern,
  prepare,
  type Seq,
  scratch,
} from './metrics';

const MOST_QUERIES = 50;
const MOST_CANDIDATES = 1000;
const MOST_LEN = 100;
const MOST_WORK = 110_000;

type Metric = 'edit' | 'jaroWinkler' | 'tokenSort' | 'tokenSet';

const ASCII = /^[\x20-\x7e]*$/;

function byCodePoint(a: string, b: string) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; ) {
    const x = a.codePointAt(i)!;
    const y = b.codePointAt(i)!;
    if (x !== y) return x - y;
    i += x > 0xffff ? 2 : 1;
  }
  return a.length - b.length;
}

/** Words split at spaces and punctuation. An entry of punctuation alone keeps it. */
const tokensOf = (s: string) =>
  (s.match(/[^\s\p{P}]+/gu) ?? s.match(/\S+/gu) ?? []).sort(byCodePoint);

type Entry = { text: string; seq: Seq; set: string[]; parts: Seq[] };

/** Joins encoded words with spaces, starting after `head` when given. */
function joined(parts: Seq[], head?: Seq): Seq {
  let n = head ? head.length : -1;
  for (const x of parts) n += x.length + 1;
  const out = new Int32Array(Math.max(0, n));
  let at = 0;
  if (head) {
    out.set(head);
    at = head.length;
    out[at++] = 32;
  }
  for (let i = 0; i < parts.length; i++) {
    if (i) out[at++] = 32;
    out.set(parts[i], at);
    at += parts[i].length;
  }
  return out;
}

export default defineFormula({
  title: 'Fuzzy match',
  summary: 'Finds the closest entries in a candidate list for each query, tolerating typos.',
  about:
    'Scores every candidate against each query, one entry per line, and keeps the top matches at or above the threshold. Edit distance similarity is 1 minus the Levenshtein distance over the longer length. Jaro-Winkler adds a bonus for up to 4 shared leading characters when the Jaro score exceeds 0.7, which suits names. Token sort ignores word order. Token set also forgives repeated and extra words, so "red apple" fully matches "apple". Token scores split words at spaces and punctuation and compare them sorted by insertions and deletions, using the RapidFuzz formulas. Text is compared in NFC form, ignoring case by default. Ties keep candidate order. Up to 50 queries and 1000 candidates of 100 characters each; comparisons too large for one run are refused.',
  tags: [
    'fuzzy match',
    'fuzzy search',
    'text tools',
    'closest match',
    'approximate string matching',
    'jaro winkler',
    'record linkage',
    'find closest string in list',
  ],
  equation:
    'edit = 1 − Levenshtein(a, b) ÷ max(|a|, |b|)\nJaro = (m/|a| + m/|b| + (m − t)/m) ÷ 3\nJaro-Winkler = Jaro + 0.1 ℓ (1 − Jaro) when Jaro > 0.7\ntoken = 2 LCS(a, b) ÷ (|a| + |b|)',
  sources: [
    {
      title:
        'W. Winkler, String Comparator Metrics and Enhanced Decision Rules in the Fellegi-Sunter Model of Record Linkage (1990)',
      url: 'https://eric.ed.gov/?id=ED325505',
    },
    {
      title:
        'G. Myers, A Fast Bit-Vector Algorithm for Approximate String Matching Based on Dynamic Programming (1999)',
      url: 'https://doi.org/10.1145/316542.316550',
    },
    {
      title: 'RapidFuzz documentation: fuzz.token_sort_ratio and fuzz.token_set_ratio',
      url: 'https://rapidfuzz.github.io/RapidFuzz/reference/fuzz.html',
    },
  ],
  inputs: {
    queries: f.text({
      label: 'Queries',
      multiline: true,
      maxLength: 5100,
      help: 'One per line.',
    }),
    candidates: f.bulk({ label: 'Candidates', maxLength: 30000, help: 'One per line.' }),
    metric: f.choice({
      label: 'Metric',
      default: 'edit',
      options: {
        edit: 'Edit distance',
        jaroWinkler: 'Jaro-Winkler',
        tokenSort: 'Token sort (any word order)',
        tokenSet: 'Token set (ignores extra words)',
      },
    }),
    threshold: f.percent({
      label: 'Minimum similarity',
      min: 0,
      max: 100,
      default: 60,
      help: 'Candidates scoring below this are left out.',
      follows: { metric: { jaroWinkler: { default: 85 } } },
    }),
    topK: f.integer({ label: 'Matches per query', min: 1, max: 10, default: 3 }),
    ignoreCase: f.boolean({ label: 'Ignore case', default: true }),
    ignoreAccents: f.boolean({
      label: 'Ignore accents',
      default: false,
      advanced: true,
      help: 'Treats é as e by removing the combining diacritical marks used in Latin, Greek, and Cyrillic.',
    }),
  },
  outputs: {
    closest: f.optional(f.text({ label: 'Closest match' })),
    matched: f.integer({ label: 'Queries matched' }),
    missed: f.integer({ label: 'Queries without a match' }),
    results: f.table({
      label: 'Closest matches',
      max: 500,
      columns: {
        query: f.text({ label: 'Query' }),
        rank: f.integer({ label: 'Rank' }),
        candidate: f.text({ label: 'Candidate' }),
        score: f.percent({ label: 'Similarity', decimals: 1 }),
      },
    }),
    unmatched: f.list({ label: 'No match found', of: f.text({ label: 'Query' }) }),
  },
  compute: ({ queries, candidates, metric, threshold, topK, ignoreCase, ignoreAccents }) => {
    const qs = linesOf(queries);
    const cs = linesOf(candidates);
    check(qs.length, 'Enter at least one query.', 'queries');
    check(cs.length, 'Enter at least one candidate.', 'candidates');
    check(qs.length <= MOST_QUERIES, `Enter at most ${MOST_QUERIES} queries.`, 'queries');
    check(
      cs.length <= MOST_CANDIDATES,
      `Enter at most ${MOST_CANDIDATES} candidates.`,
      'candidates',
    );
    const how: Metric = metric;
    const tokens = how === 'tokenSort' || how === 'tokenSet';

    const { encode, size: ids } = encoder();
    const entry = (text: string, field: string): Entry => {
      check(text.length <= MOST_LEN, `Keep each line to ${MOST_LEN} characters.`, field);
      let key = text;
      if (!ASCII.test(key)) {
        key = ignoreAccents
          ? key
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .normalize('NFC')
          : key.normalize('NFC');
      }
      if (ignoreCase) key = key.toLowerCase();
      if (!tokens) return { text, seq: encode(key), set: [], parts: [] };
      const t = tokensOf(key);
      if (how === 'tokenSort') return { text, seq: encode(t.join(' ')), set: [], parts: [] };
      const set = t.filter((x, i) => !i || x !== t[i - 1]);
      const parts = set.map(encode);
      return { text, seq: joined(parts), set, parts };
    };
    const Q = qs.map((q) => entry(q, 'queries'));
    const C = cs.map((c) => entry(c, 'candidates'));

    // Estimate the work before starting, in thousandths of a sandbox tick.
    let total = 0;
    let words = 0;
    for (const c of C) {
      total += c.seq.length;
      words += c.set.length;
    }
    const avg = total / C.length;
    let work = 0;
    for (const q of Q) {
      const n = q.seq.length;
      const blocks = (n + 31) >> 5;
      let each = 4;
      if (how === 'jaroWinkler') each += (n <= 32 && avg <= 32 ? 1.3 : 2.5) * avg;
      else if (how === 'tokenSet')
        each += 6 + 1.5 * (q.set.length + words / C.length) + (n <= 64 ? 0.6 : blocks) * avg;
      else each += (n <= 32 ? 0.5 : n <= 64 ? 0.9 : 0.9 * blocks) * avg;
      work += C.length * each;
    }
    check(
      work <= MOST_WORK,
      'Too many comparisons for one run. Use fewer queries or candidates, or shorter entries.',
      'candidates',
    );

    const w = scratch();
    const width = ids();
    const floor = threshold / 100 - 1e-12;
    let spare: Pattern | undefined;

    const scorer = (q: Entry): ((c: Entry) => number) => {
      const n = q.seq.length;
      const p = prepare(q.seq, width);
      if (how === 'jaroWinkler') return (c) => jaroWinkler(c.seq, p, w);
      if (how === 'tokenSet') {
        const mine = q.set;
        return (c) => {
          const theirs = c.set;
          if (!mine.length || !theirs.length) return 0;
          const both: Seq[] = [];
          const left: Seq[] = [];
          const right: Seq[] = [];
          let i = 0;
          let j = 0;
          while (i < mine.length && j < theirs.length) {
            const x = mine[i];
            const y = theirs[j];
            if (x === y) {
              both.push(q.parts[i++]);
              j++;
            } else if (byCodePoint(x, y) < 0) left.push(q.parts[i++]);
            else right.push(c.parts[j++]);
          }
          if (!both.length) return indelSimilarity(p, c.seq, w);
          for (; i < mine.length; i++) left.push(q.parts[i]);
          for (; j < theirs.length; j++) right.push(c.parts[j]);
          if (!left.length || !right.length) return 1;
          const head = joined(both);
          const len = head.length;
          const a = joined(left, head);
          const b = joined(right, head);
          spare = prepare(a, width, spare);
          return Math.max(
            indelSimilarity(spare, b, w),
            (2 * len) / (len + a.length),
            (2 * len) / (len + b.length),
          );
        };
      }
      if (how === 'tokenSort')
        return (c) => {
          const m = c.seq.length;
          if (n + m && (2 * Math.min(n, m)) / (n + m) < floor) return -1;
          return indelSimilarity(p, c.seq, w);
        };
      return (c) => {
        const m = c.seq.length;
        const most = Math.max(n, m);
        if (most && 1 - Math.abs(n - m) / most < floor) return -1;
        return editSimilarity(p, c.seq, w);
      };
    };

    const results: { query: string; rank: number; candidate: string; score: number }[] = [];
    const unmatched: string[] = [];
    let size = 0;
    for (const q of Q) {
      const score = scorer(q);
      const best: { i: number; s: number }[] = [];
      for (let i = 0; i < C.length; i++) {
        const s = score(C[i]);
        if (s < floor) continue;
        if (best.length === topK && s <= best[topK - 1].s) continue;
        let at = best.length;
        while (at > 0 && best[at - 1].s < s) at--;
        best.splice(at, 0, { i, s });
        if (best.length > topK) best.pop();
      }
      if (!best.length) unmatched.push(q.text);
      const qSize = jsonSize(q.text);
      for (let r = 0; r < best.length; r++) {
        const candidate = C[best[r].i].text;
        size += qSize + jsonSize(candidate) + 60;
        results.push({
          query: q.text,
          rank: r + 1,
          candidate,
          score: Math.min(100, best[r].s * 100),
        });
      }
      check(size <= 150_000, 'The results are too large. Ask for fewer matches per query.', 'topK');
    }
    return {
      closest: Q.length === 1 && results.length ? results[0].candidate : null,
      matched: Q.length - unmatched.length,
      missed: unmatched.length,
      results,
      unmatched,
    };
  },
  checks: {
    'Matches meet the threshold and descend': (o, i) =>
      o.results.every(
        (r, k) =>
          r.score >= i.threshold - 1e-9 &&
          r.rank <= i.topK &&
          (r.rank === 1 || r.score <= o.results[k - 1].score),
      ),
    'Every query is accounted for': (o, i) =>
      o.matched + o.missed === linesOf(i.queries).length &&
      o.results.filter((r) => r.rank === 1).length === o.matched,
  },
  probes: [
    {
      queries: 'jonathan smithers\n'.repeat(12),
      candidates: 'johnathan smyth\n'.repeat(600),
      threshold: 0,
      topK: 10,
    },
    {
      queries: 'jonathan smithers\n'.repeat(8),
      candidates: 'johnathan smyth\n'.repeat(500),
      metric: 'jaroWinkler',
      threshold: 0,
    },
    {
      queries: 'acme trading company limited\n'.repeat(5),
      candidates: 'acme holdings company inc\n'.repeat(300),
      metric: 'tokenSet',
      threshold: 0,
    },
    {
      queries: `${'abcdefghij klmnop '.repeat(5)}\n`,
      candidates: `${'abcdefghij klmnop '.repeat(5)}\n`.repeat(300),
      threshold: 0,
    },
    {
      queries: 'москва\n東京',
      candidates: 'Москва санкт-петербург\n'.repeat(1000),
      metric: 'tokenSort',
      ignoreAccents: true,
    },
  ],
  examples: [
    {
      title: 'Misspelled city names',
      inputs: {
        queries: 'San Fransisco\nSeatle\nLos Angelas\nToronto',
        candidates:
          'San Francisco\nSan Diego\nSan Antonio\nSan Jose\nSacramento\nLos Angeles\nSeattle\nSanta Fe\nPhoenix',
      },
      outputs: {
        matched: 3,
        missed: 1,
        results: [
          { query: 'San Fransisco', candidate: 'San Francisco', score: 92.3077 },
          { query: 'Seatle', candidate: 'Seattle', score: 85.7143 },
          { query: 'Los Angelas', candidate: 'Los Angeles', score: 90.9091 },
        ],
        unmatched: ['Toronto'],
      },
      tolerance: 0.001,
    },
    {
      title: 'Classic Jaro-Winkler name pairs',
      inputs: {
        queries: 'MARTHA\nDWAYNE\nDIXON',
        candidates: 'MARHTA\nDUANE\nDICKSONX\nJACKSON',
        metric: 'jaroWinkler',
        threshold: 80,
      },
      outputs: {
        results: [
          { candidate: 'MARHTA', score: 96.1111 },
          { candidate: 'DUANE', score: 84 },
          { candidate: 'DICKSONX', score: 81.3333 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Surname first with token sort',
      inputs: {
        queries: 'Smith, John',
        candidates: 'John Smith\nJon Smith\nJohnny Smith\nJane Doe',
        metric: 'tokenSort',
      },
      outputs: {
        closest: 'John Smith',
        results: [
          { candidate: 'John Smith', score: 100 },
          { candidate: 'Jon Smith', score: 94.7368 },
          { candidate: 'Johnny Smith', score: 90.9091 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Company names with extra words',
      inputs: {
        queries: 'Acme Trading',
        candidates: 'Acme Trading Company Ltd\nAcme Traders\nGlobal Trading Partners\nZenith Foods',
        metric: 'tokenSet',
      },
      outputs: {
        closest: 'Acme Trading Company Ltd',
        results: [
          { candidate: 'Acme Trading Company Ltd', score: 100 },
          { candidate: 'Acme Traders', score: 75 },
          { candidate: 'Global Trading Partners', score: 73.6842 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Ignoring accents',
      inputs: {
        queries: 'Zurich',
        candidates: 'Zürich\nGenève\nBern',
        ignoreAccents: true,
        threshold: 100,
      },
      outputs: { closest: 'Zürich', results: [{ score: 100 }] },
    },
  ],
  refusals: [
    { inputs: { queries: ' ', candidates: 'Paris' }, message: 'at least one query' },
    {
      inputs: { queries: 'Paris', candidates: 'x'.repeat(101) },
      message: '100 characters',
    },
  ],
});
