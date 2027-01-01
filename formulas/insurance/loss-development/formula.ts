import { check, defineFormula, f, sum } from 'formulast';
import { ACTUARIAL, num, pct, text } from '../_shared/fields';

const MAXN = 20;
const TRI = '1000 1500 1800 1890 1890\n1100 1705 2012 2100\n1200 1740 2123\n1300 2015\n1400';

function read(src: string, incremental: boolean): number[][] {
  const lines = src
    .split(/[\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  check(lines.length >= 2, 'Enter at least two rows, one per accident period.', 'triangle');
  check(lines.length <= MAXN, `Use at most ${MAXN} rows.`, 'triangle');
  // Commas separate values unless the triangle separates them with spaces.
  const spaced = lines.some((l) => /[^\s,]\s+[^\s,]/.test(l));
  return lines.map((l, i) => {
    const parts = spaced
      ? l.split(/[\s|]+/).map((p) => p.replace(/,$/, ''))
      : l.split(/\s*[,|]\s*/);
    const row = parts
      .filter((p) => p && !/^(-|na|n\/a)$/i.test(p))
      .map((p) => {
        const clean = p
          .replace(/^(\$?)−/, '$1-')
          .replace(/^(-?)\$/, '$1')
          .replace(/(\d),(?=\d{3}\b)/g, '$1');
        check(
          /^-?(\d+\.?\d*|\.\d+)$/.test(clean),
          `Row ${i + 1}: "${p.slice(0, 20)}" is not a number.`,
          'triangle',
        );
        const v = Number(clean);
        check(
          incremental || v >= 0,
          `Row ${i + 1}: cumulative claims can’t be negative. For increments, change "Values entered are" under More options.`,
          'triangle',
        );
        check(Math.abs(v) <= 1e13, `Row ${i + 1}: values must be at most 10 trillion.`, 'triangle');
        return v;
      });
    check(
      row.length >= 1 && row.length <= MAXN,
      `Row ${i + 1} needs 1 to ${MAXN} values.`,
      'triangle',
    );
    return row;
  });
}

export default defineFormula({
  title: 'Loss development',
  summary:
    'Projects ultimate losses and unpaid claims from a claims triangle with the chain ladder method.',
  about:
    'Paste a triangle of cumulative claims with one accident period per row, oldest first, and development periods across. Age-to-age factors measure how claims grew between periods, and each row’s latest value is multiplied by the factors still ahead of it plus any tail factor. The volume-weighted average is standard; a simple average treats every row alike. The method assumes past development patterns will continue and is volatile for the newest rows. With paid claims the difference is the unpaid reserve; with incurred claims it is IBNR.',
  tags: [
    'chain ladder',
    'loss triangle',
    'ibnr',
    'loss reserving',
    'age to age factors',
    'how to project ultimate losses',
    'link ratios',
    'ultimate losses',
    'run off triangle',
    'claims development',
  ],
  equation:
    'fⱼ = Σ Cᵢ,ⱼ₊₁ ÷ Σ Cᵢ,ⱼ\nCDFⱼ = fⱼ × fⱼ₊₁ × … × tail\nultimate = latest × CDF\ndevelopment = ultimate − latest',
  sources: [
    {
      title:
        'Mack, Distribution-free calculation of the standard error of chain ladder reserve estimates, ASTIN Bulletin 23 (1993)',
      url: 'https://doi.org/10.2143/AST.23.2.2005092',
    },
    {
      title:
        'Friedland, Estimating Unpaid Claims Using Basic Techniques, Casualty Actuarial Society (2010)',
    },
  ],
  caution: ACTUARIAL,
  inputs: {
    triangle: f.text({
      label: 'Cumulative claims triangle',
      multiline: true,
      maxLength: 6000,
      help: 'One row per line, oldest first. Separate values with spaces or tabs.',
    }),
    average: f.choice({
      label: 'Averaging',
      default: 'volume',
      options: { volume: 'Volume-weighted', simple: 'Simple average' },
    }),
    recent: f.optional(
      f.integer({
        label: 'Use only the latest N rows per factor',
        min: 1,
        max: MAXN,
        advanced: true,
      }),
    ),
    tail: f.number({
      label: 'Tail factor',
      help: 'Development beyond the last column.',
      min: 0.5,
      max: 10,
      default: 1,
      step: 0.01,
    }),
    basis: f.choice({
      label: 'Values entered are',
      default: 'cumulative',
      advanced: true,
      options: { cumulative: 'Cumulative', incremental: 'Incremental' },
    }),
    first: f.optional(
      f.integer({
        label: 'First accident year',
        min: 1900,
        max: 2200,
        grouping: false,
        advanced: true,
      }),
    ),
  },
  outputs: {
    reserve: num('Expected future development', 0),
    ultimate: num('Ultimate losses', 0),
    latest: num('Losses to date', 0),
    developed: pct('Share developed', 1),
    years: f.table({
      label: 'By accident period',
      columns: {
        period: text('Period'),
        latest: num('To date', 0),
        cdf: num('Factor to ultimate', 3),
        ultimate: num('Ultimate', 0),
        reserve: num('Development', 0),
      },
    }),
    factors: f.table({
      label: 'Development factors',
      columns: {
        age: text('Age'),
        factor: num('Age to age', 4),
        cdf: num('To ultimate', 4),
        reported: pct('Developed', 1),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'years',
    x: 'period',
    y: ['latest', 'ultimate'],
    title: 'Losses to date and ultimate',
  },
  compute: (i) => {
    const inc = i.basis === 'incremental';
    const T = read(i.triangle, inc);
    if (inc)
      T.forEach((r, k) => {
        for (let j = 0; j < r.length; j++) {
          if (j > 0) r[j] += r[j - 1];
          check(
            r[j] >= 0,
            `Row ${k + 1}: cumulative claims fall below zero at age ${j + 1}.`,
            'triangle',
          );
        }
      });
    const n = T[0].length;
    check(n >= 2, 'The first row needs at least two values.', 'triangle');
    for (let r = 1; r < T.length; r++)
      check(
        T[r].length <= T[r - 1].length,
        `Row ${r + 1} is longer than the row above it. Put the oldest period first.`,
        'triangle',
      );
    const fs: number[] = [];
    for (let j = 0; j < n - 1; j++) {
      let rows = T.filter((r) => r.length > j + 1);
      if (i.recent !== null) rows = rows.slice(-i.recent);
      if (i.average === 'volume') {
        const base = sum(rows.map((r) => r[j]));
        check(
          base > 0,
          `Claims at age ${j + 1} total zero, so no factor can be formed.`,
          'triangle',
        );
        fs.push(sum(rows.map((r) => r[j + 1])) / base);
      } else {
        check(
          rows.every((r) => r[j] > 0),
          `A value at age ${j + 1} is zero. Use volume weighting or fix the data.`,
          'triangle',
        );
        fs.push(sum(rows.map((r) => r[j + 1] / r[j])) / rows.length);
      }
    }
    const cdf = new Array<number>(n).fill(i.tail);
    for (let j = n - 2; j >= 0; j--) cdf[j] = cdf[j + 1] * fs[j];
    check(
      cdf.every((c) => c > 0 && c < 1e6),
      'The development factors are zero or implausibly large. Check the triangle.',
      'triangle',
    );
    const years = T.map((r, k) => {
      const latest = r[r.length - 1];
      const c = cdf[r.length - 1];
      return {
        period: String(i.first === null ? k + 1 : i.first + k),
        latest,
        cdf: c,
        ultimate: latest * c,
        reserve: latest * c - latest,
      };
    });
    const latest = sum(years.map((y) => y.latest));
    const ultimate = sum(years.map((y) => y.ultimate));
    return {
      reserve: ultimate - latest,
      ultimate,
      latest,
      developed: (latest / ultimate) * 100,
      years,
      factors: [
        ...fs.map((factor, j) => ({
          age: `${j + 1}–${j + 2}`,
          factor,
          cdf: cdf[j],
          reported: 100 / cdf[j],
        })),
        { age: `${n}–ult`, factor: i.tail, cdf: i.tail, reported: 100 / i.tail },
      ],
    };
  },
  examples: [
    {
      title: 'Five years of paid claims',
      inputs: { triangle: TRI, first: 2021 },
      outputs: {
        reserve: 1876.522,
        ultimate: 11404.522,
        latest: 9528,
        years: [
          { reserve: 0 },
          { reserve: 0 },
          { cdf: 1.046695 },
          { cdf: 1.256245 },
          { cdf: 1.900754 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'Simple average with a tail factor',
      inputs: { triangle: TRI, average: 'simple', tail: 1.05 },
      outputs: { reserve: 2446.384, ultimate: 11974.384 },
      tolerance: 0.01,
    },
    {
      title: 'Incremental claims',
      inputs: { triangle: '100 50 30\n200 100\n300', basis: 'incremental' },
      outputs: { latest: 780, ultimate: 1080, reserve: 300 },
    },
    {
      title: 'Increments with a recovery',
      inputs: { triangle: '100 50 -10\n200 100\n300', basis: 'incremental' },
      outputs: { ultimate: 840, reserve: 100 },
    },
  ],
  refusals: [
    { inputs: { triangle: '100 200\n100 200 300' }, message: 'longer than' },
    { inputs: { triangle: '100 -150\n200', basis: 'incremental' }, message: 'below zero' },
  ],
});
