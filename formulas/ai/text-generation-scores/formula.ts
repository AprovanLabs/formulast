import { check, defineFormula, f } from 'formulast';

type Counts = Record<string, number>;
type PRF = { p: number; r: number; f: number };

function grams(xs: ArrayLike<string>, n: number): Counts {
  const out: Counts = Object.create(null);
  for (let i = 0; i + n <= xs.length; i++) {
    let g = xs[i];
    for (let j = 1; j < n; j++) g += `\u0001${xs[i + j]}`;
    out[g] = (out[g] ?? 0) + 1;
  }
  return out;
}

function overlap(a: Counts, b: Counts) {
  let m = 0;
  for (const g in a) {
    const c = b[g];
    if (c) m += Math.min(a[g], c);
  }
  return m;
}

const split = (s: string) => s.split(/\s+/).filter((t) => t);

/** The mteval-v13a tokenization used for BLEU. */
const bleuTokens = (s: string) =>
  split(
    ` ${s} `
      .replace(/([{-~[-` -&(-+:-@/])/g, ' $1 ')
      .replace(/([^0-9])([.,])/g, '$1 $2 ')
      .replace(/([.,])([^0-9])/g, ' $1 $2')
      .replace(/([0-9])(-)/g, '$1 $2 '),
  );

const rougeTokens = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

const prf = (m: number, h: number, r: number): PRF => {
  const p = h ? m / h : 0;
  const q = r ? m / r : 0;
  return { p, r: q, f: p + q ? (2 * p * q) / (p + q) : 0 };
};

function lcs(a: string[], b: string[]) {
  const row = new Int32Array(b.length + 1);
  for (let i = 0; i < a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = a[i] === b[j - 1] ? diag + 1 : Math.max(above, row[j - 1]);
      diag = above;
    }
  }
  return row[b.length];
}

const PUNCT = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';
function chrfWords(s: string) {
  const out: string[] = [];
  for (const w of split(s)) {
    const last = w[w.length - 1];
    if (w.length > 1 && PUNCT.includes(last)) out.push(w.slice(0, -1), last);
    else if (w.length > 1 && PUNCT.includes(w[0])) out.push(w[0], w.slice(1));
    else out.push(w);
  }
  return out;
}

export default defineFormula({
  title: 'Text generation scores',
  summary: 'Scores generated text against reference texts with BLEU, ROUGE, or chrF.',
  about:
    'These metrics measure surface overlap between a candidate and one or more references, so a good paraphrase can score low. BLEU, built for translation, combines clipped n-gram precisions with a penalty for short output. Smoothing and the effective order follow the usual sentence-level settings; corpus BLEU pools counts over many sentences and will differ. ROUGE, built for summaries, reports F1 for unigrams, bigrams, and the longest common subsequence, without stemming. chrF compares character n-grams and copes better with inflected languages. With several references, BLEU pools them and the others take the best match.',
  tags: [
    'bleu',
    'rouge',
    'chrf',
    'rouge-l',
    'machine translation',
    'summarization',
    'nlg evaluation',
    'how to calculate bleu score',
  ],
  equation:
    'BLEU = BP · exp(mean of ln pₙ), BP = min(1, exp(1 − r ÷ c))\nROUGE F1 = 2PR ÷ (P + R)\nchrF = (1 + β²)PR ÷ (β²P + R) over averaged character n-gram P and R',
  sources: [
    {
      title:
        'Papineni et al., BLEU: a Method for Automatic Evaluation of Machine Translation (2002)',
      url: 'https://aclanthology.org/P02-1040/',
    },
    {
      title: 'Lin, ROUGE: A Package for Automatic Evaluation of Summaries (2004)',
      url: 'https://aclanthology.org/W04-1013/',
    },
    {
      title: 'Popović, chrF: character n-gram F-score for automatic MT evaluation (2015)',
      url: 'https://aclanthology.org/W15-3049/',
    },
    {
      title: 'Post, A Call for Clarity in Reporting BLEU Scores (2018)',
      url: 'https://aclanthology.org/W18-6319/',
    },
  ],
  inputs: {
    metric: f.choice({
      label: 'Metric',
      default: 'bleu',
      options: { bleu: 'BLEU', rouge: 'ROUGE', chrf: 'chrF' },
    }),
    candidate: f.text({ label: 'Candidate text', multiline: true, maxLength: 1500 }),
    references: f.text({
      label: 'Reference texts',
      multiline: true,
      maxLength: 4000,
      help: 'One reference per line, up to five.',
    }),
    order: f.integer({
      label: 'Longest n-gram',
      min: 1,
      max: 6,
      default: 4,
      when: { metric: 'bleu' },
    }),
    smooth: f.boolean({
      label: 'Smooth zero counts',
      default: true,
      when: { metric: 'bleu' },
      help: 'Gives partial credit when a longer n-gram has no match.',
    }),
    beta: f.number({
      label: 'Beta',
      min: 0.1,
      max: 10,
      default: 2,
      when: { metric: 'chrf' },
      help: 'Above 1 favors recall.',
    }),
    plus: f.boolean({
      label: 'Add word n-grams (chrF++)',
      default: false,
      when: { metric: 'chrf' },
    }),
    lower: f.boolean({
      label: 'Ignore case',
      default: false,
      advanced: true,
      when: { metric: ['bleu', 'chrf'] },
    }),
  },
  outputs: {
    bleu: f.optional(f.number({ label: 'BLEU (0–100)', decimals: 2 })),
    rougeL: f.optional(f.number({ label: 'ROUGE-L F1', decimals: 4 })),
    rouge1: f.optional(f.number({ label: 'ROUGE-1 F1', decimals: 4 })),
    rouge2: f.optional(f.number({ label: 'ROUGE-2 F1', decimals: 4 })),
    chrf: f.optional(f.number({ label: 'chrF (0–100)', decimals: 2 })),
    precision: f.optional(f.percent({ label: 'Precision', decimals: 2 })),
    recall: f.optional(f.percent({ label: 'Recall', decimals: 2 })),
    brevity: f.optional(f.number({ label: 'Brevity penalty', decimals: 4 })),
    candLength: f.optional(f.integer({ label: 'Candidate length', unit: 'tokens' })),
    refLength: f.optional(f.integer({ label: 'Reference length', unit: 'tokens' })),
    ngrams: f.table({
      label: 'By n-gram length',
      columns: {
        n: f.text({ label: 'n-gram' }),
        matches: f.integer({ label: 'Matches' }),
        total: f.integer({ label: 'In candidate' }),
        prec: f.percent({ label: 'Precision', decimals: 1 }),
      },
    }),
    rouge: f.table({
      label: 'ROUGE detail',
      columns: {
        name: f.text({ label: 'Metric' }),
        p: f.percent({ label: 'Precision', decimals: 1 }),
        r: f.percent({ label: 'Recall', decimals: 1 }),
        f1: f.number({ label: 'F1', decimals: 4 }),
      },
    }),
  },
  headline: { metric: { bleu: 'bleu', rouge: 'rougeL', chrf: 'chrf' } },
  compute: (i) => {
    const fold = (s: string) => (i.lower ? s.toLowerCase() : s).replaceAll('\u0001', ' ');
    const cand = fold(i.candidate.trim());
    const refs = i.references
      .split('\n')
      .map((s) => fold(s.trim()))
      .filter((s) => s);
    check(cand, 'Enter the candidate text.', 'candidate');
    check(refs.length, 'Enter at least one reference.', 'references');
    check(refs.length <= 5, 'Use at most five references.', 'references');
    const out = {
      bleu: null as number | null,
      rougeL: null as number | null,
      rouge1: null as number | null,
      rouge2: null as number | null,
      chrf: null as number | null,
      precision: null as number | null,
      recall: null as number | null,
      brevity: null as number | null,
      candLength: null as number | null,
      refLength: null as number | null,
      ngrams: [] as { n: string; matches: number; total: number; prec: number }[],
      rouge: [] as { name: string; p: number; r: number; f1: number }[],
    };

    if (i.metric === 'bleu') {
      const h = bleuTokens(cand);
      const rs = refs.map(bleuTokens);
      let rl = rs[0].length;
      for (const r of rs) {
        const d = Math.abs(r.length - h.length) - Math.abs(rl - h.length);
        if (d < 0 || (d === 0 && r.length < rl)) rl = r.length;
      }
      const bp = h.length >= rl ? 1 : Math.exp(1 - rl / h.length);
      let logs = 0;
      let used = 0;
      let sm = 1;
      let any = false;
      for (let n = 1; n <= i.order && n <= h.length; n++) {
        const pool: Counts = Object.create(null);
        for (const r of rs) {
          const g = grams(r, n);
          for (const k in g) if (!(pool[k] >= g[k])) pool[k] = g[k];
        }
        const m = overlap(grams(h, n), pool);
        const t = h.length - n + 1;
        let p = m / t;
        if (m) any = true;
        else if (i.smooth) {
          sm *= 2;
          p = 1 / (sm * t);
        }
        logs += p > 0 ? Math.log(p) : -Infinity;
        used = n;
        out.ngrams.push({ n: String(n), matches: m, total: t, prec: p * 100 });
      }
      out.bleu = any ? 100 * bp * Math.exp(logs / used) : 0;
      out.brevity = bp;
      out.candLength = h.length;
      out.refLength = rl;
    } else if (i.metric === 'rouge') {
      const h = rougeTokens(cand);
      check(h.length, 'The candidate has no words.', 'candidate');
      const rs = refs.map(rougeTokens);
      check(
        rs.every((r) => r.length),
        'Every reference needs at least one word.',
        'references',
      );
      const work = rs.reduce((s, r) => s + r.length * h.length, 0);
      check(
        work <= 150000,
        'These texts are too long for ROUGE-L. Shorten them or use fewer references.',
        'references',
      );
      const best = (fn: (r: string[]) => PRF) => rs.map(fn).reduce((a, b) => (b.f > a.f ? b : a));
      const ng = (n: number) => {
        const hg = grams(h, n);
        return best((r) =>
          prf(
            overlap(hg, grams(r, n)),
            Math.max(0, h.length - n + 1),
            Math.max(0, r.length - n + 1),
          ),
        );
      };
      const all: [string, PRF][] = [
        ['ROUGE-1', ng(1)],
        ['ROUGE-2', ng(2)],
        ['ROUGE-L', best((r) => prf(lcs(r, h), h.length, r.length))],
      ];
      out.rouge1 = all[0][1].f;
      out.rouge2 = all[1][1].f;
      out.rougeL = all[2][1].f;
      out.rouge = all.map(([name, s]) => ({ name, p: s.p * 100, r: s.r * 100, f1: s.f }));
    } else {
      const prep = (s: string) => {
        const cs = Array.from(s.replace(/\s+/g, ''));
        const list: { n: string; g: Counts; t: number }[] = [];
        for (let n = 1; n <= 6; n++)
          list.push({ n: `${n} char`, g: grams(cs, n), t: Math.max(0, cs.length - n + 1) });
        if (i.plus) {
          const ws = chrfWords(s);
          for (let n = 1; n <= 2; n++)
            list.push({ n: `${n} word`, g: grams(ws, n), t: Math.max(0, ws.length - n + 1) });
        }
        return list;
      };
      const h = prep(cand);
      const b2 = i.beta * i.beta;
      let top = -1;
      for (const ref of refs) {
        const r = prep(ref);
        let p = 0,
          q = 0,
          used = 0;
        const rows = h.map((x, j) => {
          const m = overlap(x.g, r[j].g);
          if (x.t && r[j].t) {
            p += m / x.t;
            q += m / r[j].t;
            used++;
          }
          return { n: x.n, matches: m, total: x.t, prec: x.t ? (m / x.t) * 100 : 0 };
        });
        if (used) {
          p /= used;
          q /= used;
        }
        const s = p + q ? (100 * (1 + b2) * p * q) / (b2 * p + q) : 0;
        if (s > top) {
          top = s;
          out.chrf = s;
          out.precision = p * 100;
          out.recall = q * 100;
          out.ngrams = rows;
        }
      }
    }
    return out;
  },
  examples: [
    {
      title: 'BLEU for a translation',
      inputs: {
        candidate: 'The committee approved the new budget on Tuesday, after a long debate.',
        references: 'On Tuesday the committee approved the new budget after a lengthy debate.',
      },
      outputs: { bleu: 34.98761149, brevity: 1, candLength: 14, refLength: 13 },
    },
    {
      title: 'BLEU with two references, no smoothing',
      inputs: {
        candidate: 'The committee approved the new budget on Tuesday, after a long debate.',
        references:
          'On Tuesday the committee approved the new budget after a lengthy debate.\nAfter a long debate, the committee passed the new budget on Tuesday.',
        smooth: false,
        order: 3,
      },
      outputs: { bleu: 70.9491706, brevity: 1, candLength: 14, refLength: 14 },
    },
    {
      title: 'Shortened candidate',
      inputs: {
        candidate: 'the cat sat on the mat',
        references: 'the cat is sitting on the mat by the door',
      },
      outputs: { bleu: 19.50563243, brevity: 0.513417119, candLength: 6, refLength: 10 },
    },
    {
      title: 'ROUGE for a headline',
      inputs: {
        metric: 'rouge',
        candidate: 'police killed the gunman',
        references: 'police kill the gunman',
      },
      outputs: { rouge1: 0.75, rouge2: 0.3333333333, rougeL: 0.75 },
    },
    {
      title: 'ROUGE with two references',
      inputs: {
        metric: 'rouge',
        candidate: 'The committee approved the new budget on Tuesday, after a long debate.',
        references:
          'On Tuesday the committee approved the new budget after a lengthy debate.\nAfter a long debate, the committee passed the new budget on Tuesday.',
      },
      outputs: { rouge1: 0.9166666667, rouge2: 0.7272727273, rougeL: 0.75 },
    },
    {
      title: 'chrF',
      inputs: {
        metric: 'chrf',
        candidate: 'The committee approved the new budget on Tuesday, after a long debate.',
        references:
          'On Tuesday the committee approved the new budget after a lengthy debate.\nAfter a long debate, the committee passed the new budget on Tuesday.',
      },
      outputs: { chrf: 76.53591615 },
    },
    {
      title: 'chrF++',
      inputs: {
        metric: 'chrf',
        candidate: 'Israeli officials are responsible for airport security',
        references: 'Israeli officials responsibility of airport safety',
        plus: true,
      },
      outputs: { chrf: 55.87292921 },
    },
  ],
});
