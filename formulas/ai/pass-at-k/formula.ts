import { check, defineFormula, f } from 'formulast';
import { numbers } from '../_shared/evalkit';

const passAt = (n: number, c: number, k: number) => {
  if (n - c < k) return 1;
  let miss = 1;
  for (let j = n - c + 1; j <= n; j++) miss *= 1 - k / j;
  return 1 - miss;
};

export default defineFormula({
  title: 'Pass@k',
  summary: 'Estimates the chance that at least one of k generated samples solves a problem.',
  about:
    'Pass@k is the standard score for code generation and other tasks where several attempts are allowed. For each problem, draw n samples and count the c that pass. The unbiased estimator from the Codex paper gives the probability that a random subset of k of those samples contains at least one success, and the score is the average over problems. Taking 1 − (1 − c/n)^k instead underestimates the true value. Generate more samples than k for a steadier estimate.',
  tags: [
    'pass@k',
    'pass at k',
    'humaneval',
    'code generation',
    'llm evaluation',
    'benchmark',
    'codex',
    'how to calculate pass@k',
  ],
  equation: 'pass@k = E[1 − C(n − c, k) ÷ C(n, k)]',
  sources: [
    {
      title: 'Chen et al., Evaluating Large Language Models Trained on Code (2021)',
      url: 'https://arxiv.org/abs/2107.03374',
    },
  ],
  inputs: {
    correct: numbers('Correct samples per problem', { whole: true, max: 1000, hi: 10000 }),
    samples: f.integer({ label: 'Samples per problem (n)', min: 1, max: 10000 }),
    k: f.integer({ label: 'k', min: 1, max: 10000, default: 10 }),
  },
  outputs: {
    score: f.percent({ label: 'Pass@k', decimals: 2 }),
    pass1: f.percent({ label: 'Pass@1', decimals: 2 }),
    solved: f.integer({ label: 'Problems solved at least once' }),
    problems: f.integer({ label: 'Problems' }),
    each: f.list({
      label: 'Pass@k per problem',
      of: f.number({ label: 'Probability', decimals: 4 }),
      max: 1000,
    }),
  },
  compute: ({ correct, samples, k }) => {
    const n = samples;
    check(k <= n, 'k can’t be larger than the number of samples.', 'k');
    let sum = 0;
    let one = 0;
    let solved = 0;
    let work = 0;
    const each = correct.map((c, j) => {
      check(c <= n, `Problem ${j + 1} has more correct samples than samples.`, 'correct');
      if (n - c >= k) work += c;
      check(
        work <= 200000,
        'Too many samples to evaluate. Use fewer problems or samples.',
        'samples',
      );
      const p = passAt(n, c, k);
      sum += p;
      one += c / n;
      if (c > 0) solved++;
      return p;
    });
    const m = correct.length;
    return { score: (sum / m) * 100, pass1: (one / m) * 100, solved, problems: m, each };
  },
  examples: [
    {
      title: 'Eight coding problems',
      inputs: { correct: [12, 0, 3, 20, 7, 1, 0, 15], samples: 20, k: 5 },
      outputs: {
        score: 59.55237358,
        pass1: 36.25,
        each: [0.9963880289, 0, 0.600877193, 1, 0.9169891641, 0.25, 0, 0.9999355005],
      },
    },
    {
      title: 'One success in 100 samples',
      inputs: { correct: [1], samples: 100, k: 10 },
      outputs: { score: 10.0, pass1: 1, each: [0.1] },
    },
    {
      title: 'Large sample counts',
      inputs: { correct: [150, 40, 600], samples: 1000, k: 100 },
      outputs: { score: 99.54932728, pass1: 26.33333333, each: [0.9999999659, 0.9864798526, 1] },
    },
  ],
  refusals: [{ inputs: { correct: [3], samples: 5, k: 10 }, message: 'k can’t be larger' }],
});
