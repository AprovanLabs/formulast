import { check, defineFormula, f, formatNumber } from 'formulast';

function perm(n: number, r: number): bigint {
  let v = 1n;
  for (let i = 0; i < r; i++) v *= BigInt(n - i);
  return v;
}
function comb(n: number, r: number): bigint {
  const k = Math.min(r, n - r);
  let v = 1n;
  for (let i = 1; i <= k; i++) v = (v * BigInt(n - k + i)) / BigInt(i);
  return v;
}
/** Exact up to 400 digits, otherwise scientific. */
function write(v: bigint): string {
  const s = String(v);
  if (s.length <= 400) return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${s[0]}.${s.slice(1, 10)} × 10^${s.length - 1}`;
}

export default defineFormula({
  title: 'Permutations and combinations',
  summary: 'Counts the ways to choose or arrange r items out of n.',
  about:
    'Use combinations when order doesn’t matter, as with a committee or a lottery ticket, and permutations when it does, as with finishing places or a PIN. Allow repetition when the same item can be picked again. All four counts are shown for comparison. Counts are exact; those longer than 400 digits are abbreviated in scientific notation.',
  tags: [
    'ncr',
    'npr',
    'combinations',
    'permutations',
    'choose',
    'binomial coefficient',
    'combinatorics',
    'factorial',
    'arrangements',
    'how many combinations',
  ],
  equation:
    'nPr = n! ÷ (n − r)!\nnCr = n! ÷ (r! (n − r)!)\nwith repetition: nʳ and C(n + r − 1, r)',
  inputs: {
    n: f.integer({ label: 'Items available (n)', min: 1, max: 1000 }),
    r: f.integer({ label: 'Items chosen (r)', min: 0, max: 1000 }),
    ordered: f.boolean({ label: 'Order matters', default: false }),
    repetition: f.boolean({ label: 'Repetition allowed', default: false }),
  },
  outputs: {
    ways: f.text({ label: 'Number of ways' }),
    kind: f.text({ label: 'Counted as' }),
    odds: f.text({ label: 'Chance of one particular outcome' }),
    combinations: f.optional(f.text({ label: 'Combinations (nCr)' })),
    permutations: f.optional(f.text({ label: 'Permutations (nPr)' })),
    permutationsRep: f.text({ label: 'Permutations with repetition' }),
    combinationsRep: f.text({ label: 'Combinations with repetition' }),
  },
  compute: ({ n, r, ordered, repetition }) => {
    check(repetition || r <= n, 'Without repetition, r can’t be larger than n.', 'r');
    const c = r <= n ? comb(n, r) : null;
    const p = r <= n ? perm(n, r) : null;
    const pr = BigInt(n) ** BigInt(r);
    const cr = comb(n + r - 1, r);
    const v = repetition ? (ordered ? pr : cr) : ordered ? p! : c!;
    const kind = `${ordered ? 'Permutations' : 'Combinations'} ${repetition ? 'with' : 'without'} repetition`;
    return {
      ways: write(v),
      kind,
      odds:
        repetition && !ordered
          ? 'Outcomes aren’t equally likely'
          : `1 in ${v < 10n ** 15n ? formatNumber(Number(v)) : write(v)}`,
      combinations: c === null ? null : write(c),
      permutations: p === null ? null : write(p),
      permutationsRep: write(pr),
      combinationsRep: write(cr),
    };
  },
  examples: [
    {
      title: 'Five-card poker hands',
      inputs: { n: 52, r: 5 },
      outputs: {
        ways: '2,598,960',
        permutations: '311,875,200',
        permutationsRep: '380,204,032',
        combinationsRep: '3,819,816',
      },
    },
    {
      title: 'Podium from eight runners',
      inputs: { n: 8, r: 3, ordered: true },
      outputs: { ways: '336', odds: '1 in 336', combinations: '56' },
    },
    {
      title: 'Four-digit PIN',
      inputs: { n: 10, r: 4, ordered: true, repetition: true },
      outputs: { ways: '10,000' },
    },
    {
      title: 'Scoops from three flavors',
      inputs: { n: 3, r: 5, repetition: true },
      outputs: { ways: '21', combinations: null },
    },
  ],
  refusals: [{ inputs: { n: 3, r: 5 }, message: 'can’t be larger' }],
});
