import { addDays, check, compose, defineFormula, f, formatNumber, plural, round } from 'formulast';
import { normCdf, normInv, normIsf } from 'formulast/lib/stats';
import sampleSize from '../sample-size/formula';

const LONGEST = 3650;
const up = (n: number) => Math.max(2, Math.ceil(n - 1e-9));
const pct = (x: number) => `${formatNumber(round(x, 1))}%`;

export default defineFormula({
  title: 'Experiment plan',
  summary: 'Plans the sample size, running time, and traffic split of an A/B test.',
  about:
    'Give the smallest change worth detecting to find how long a test must run, or fix the running time to find the smallest change it can detect. Conversion rates use the normal approximation with pooled variance under the null (Fleiss), extended to unequal groups. Averages use a normal approximation with one standard deviation for every group. With several variants, each is compared with the control and the significance level is divided among them (Bonferroni). Rounding up to whole weeks covers weekday and weekend behavior. The plan assumes steady traffic, one observation per visitor, independent visitors, and a single look at the results at the end. Stopping early when a result looks good raises false positives.',
  tags: [
    'a/b test duration',
    'minimum detectable effect',
    'mde',
    'traffic split',
    'power analysis',
    'sample size',
    'split test',
    'how long to run an a/b test',
    'how much traffic do i need',
  ],
  equation:
    'k = variant size ÷ control size\nconversion: n_c = [z_α √((1 + 1/k) p̄(1 − p̄)) + z_β √(p₁(1 − p₁) + p₂(1 − p₂)/k)]² ÷ (p₂ − p₁)²\np̄ = (p₁ + k p₂) ÷ (1 + k)\naverage: n_c = (z_α + z_β)² σ² (1 − ρ²)(1 + 1/k) ÷ δ²\ndays = max(n_c ÷ daily control traffic, k n_c ÷ daily variant traffic)',
  sources: [
    {
      title:
        'J. L. Fleiss, B. Levin, M. C. Paik, Statistical Methods for Rates and Proportions, 3rd ed. (2003), chapter 4',
    },
    {
      title:
        'R. Kohavi, D. Tang, Y. Xu, Trustworthy Online Controlled Experiments (2020), chapter 17',
    },
    {
      title:
        'A. Deng et al., Improving the Sensitivity of Online Controlled Experiments by Utilizing Pre-Experiment Data (2013)',
      url: 'https://doi.org/10.1145/2433396.2433413',
    },
  ],
  steps: [
    {
      title: 'Goal',
      help: 'Say what you measure and what you want to find out.',
      inputs: [
        'goal',
        'metric',
        'baseline',
        'average',
        'sd',
        'direction',
        'scale',
        'lift',
        'change',
        'fixedDays',
      ],
    },
    {
      title: 'Traffic',
      help: 'Count each visitor once over the whole test.',
      inputs: ['traffic', 'per', 'included', 'variants', 'split', 'controlShare'],
      outputs: ['total', 'splitText'],
    },
    {
      title: 'Rigor',
      inputs: ['confidence', 'power', 'oneSided', 'bonferroni', 'correlation'],
      outputs: ['alphaUsed'],
    },
    {
      title: 'Schedule',
      inputs: ['minDays', 'wholeWeeks', 'start'],
      outputs: ['days', 'end'],
    },
  ],
  headline: { goal: { effect: 'detectable' } },
  inputs: {
    goal: f.choice({
      label: 'Find',
      default: 'duration',
      options: {
        duration: 'How long to run the test',
        effect: 'What a fixed time can detect',
      },
    }),
    metric: f.choice({
      label: 'Metric',
      default: 'rate',
      options: { rate: 'Conversion rate', mean: 'Average per visitor' },
    }),
    baseline: f.percent({
      label: 'Current conversion rate',
      min: 0.1,
      max: 99.9,
      when: { metric: 'rate' },
    }),
    average: f.number({
      label: 'Current average',
      help: 'Such as revenue or minutes per visitor.',
      min: 0.001,
      max: 1e9,
      when: { metric: 'mean' },
    }),
    sd: f.number({
      label: 'Standard deviation',
      help: 'Spread of the metric across visitors, in the same units.',
      min: 0.000001,
      max: 1e10,
      when: { metric: 'mean' },
    }),
    direction: f.choice({
      label: 'Change to detect',
      default: 'up',
      options: { up: 'An increase', down: 'A decrease' },
    }),
    scale: f.choice({
      label: 'Size of change given as',
      default: 'relative',
      options: { relative: 'Relative change', absolute: 'Absolute change' },
      when: { goal: 'duration' },
    }),
    lift: f.percent({
      label: 'Smallest change worth detecting',
      help: 'Relative to the current value: 10% takes a 5% rate to 5.5%.',
      min: 0.1,
      max: 1000,
      when: { goal: 'duration', scale: 'relative' },
    }),
    change: f.number({
      label: 'Smallest change worth detecting',
      help: 'In percentage points: 0.5 takes a 5% rate to 5.5%.',
      unit: 'pts',
      min: 0.01,
      max: 99.8,
      when: { goal: 'duration', scale: 'absolute' },
      follows: {
        metric: {
          mean: { unit: '', min: 0.000001, max: 1e10, help: 'In the same units as the average.' },
        },
      },
    }),
    fixedDays: f.integer({
      label: 'Time available',
      unit: 'days',
      min: 1,
      max: LONGEST,
      default: 28,
      when: { goal: 'effect' },
    }),
    traffic: f.integer({ label: 'Eligible visitors', min: 1, max: 1e9 }),
    per: f.choice({
      label: 'Counted',
      default: 'day',
      options: { day: 'Per day', week: 'Per week', month: 'Per 30 days' },
    }),
    included: f.percent({
      label: 'Share entering the test',
      min: 1,
      max: 100,
      default: 100,
    }),
    variants: f.integer({
      label: 'Variants besides the control',
      min: 1,
      max: 10,
      default: 1,
    }),
    split: f.choice({
      label: 'Traffic split',
      default: 'even',
      options: { even: 'Even across groups', custom: 'Set the control’s share' },
    }),
    controlShare: f.percent({
      label: 'Control’s share of test traffic',
      help: 'Variants divide the rest equally. With one variant an even split needs the least traffic; with several, a somewhat larger control can save some.',
      min: 5,
      max: 95,
      default: 80,
      when: { split: 'custom' },
    }),
    confidence: f.percent({
      label: 'Confidence level',
      help: '95% means a 5% chance of a false positive.',
      min: 80,
      max: 99.9,
      default: 95,
    }),
    power: f.percent({
      label: 'Power',
      help: 'Chance of detecting a change that is really there.',
      min: 50,
      max: 99,
      default: 80,
    }),
    oneSided: f.boolean({
      label: 'One-sided test',
      help: 'Only when a change the other way would be treated the same as no change.',
      default: false,
    }),
    bonferroni: f.boolean({
      label: 'Correct for several variants',
      help: 'Divides the significance level by the number of variants.',
      default: true,
      when: { variants: { above: 1 } },
    }),
    correlation: f.number({
      label: 'Correlation with past behavior',
      help: 'For variance reduction from pre-test data (CUPED). 0 for none.',
      min: 0,
      max: 0.95,
      step: 0.05,
      default: 0,
      when: { metric: 'mean' },
    }),
    minDays: f.integer({
      label: 'Shortest acceptable run',
      unit: 'days',
      min: 1,
      max: 365,
      default: 7,
      when: { goal: 'duration' },
    }),
    wholeWeeks: f.boolean({
      label: 'Round up to whole weeks',
      default: true,
      when: { goal: 'duration' },
    }),
    start: f.optional(f.date({ label: 'Start date' })),
  },
  outputs: {
    days: f.integer({ label: 'Run the test for', unit: 'days' }),
    detectable: f.optional(
      f.percent({
        label: 'Smallest detectable change',
        help: 'Relative to the current value, over the full run.',
        decimals: 2,
        follows: { direction: { down: { label: 'Smallest detectable decrease' } } },
      }),
    ),
    total: f.integer({
      label: 'Visitors needed',
      follows: { goal: { effect: { label: 'Visitors in the test' } } },
    }),
    controlSize: f.integer({ label: 'Visitors in control' }),
    variantSize: f.integer({ label: 'Visitors per variant' }),
    splitText: f.text({ label: 'Traffic split' }),
    target: f.percent({
      label: 'Rate the test is sized for',
      decimals: 2,
      follows: {
        metric: { mean: { format: 'plain', decimals: 3, label: 'Average the test is sized for' } },
      },
    }),
    minRun: f.optional(
      f.integer({ label: 'Days to reach that sample', help: 'Before any minimum or rounding.' }),
    ),
    achieved: f.optional(f.percent({ label: 'Power over the full run', decimals: 1 })),
    alphaUsed: f.optional(f.percent({ label: 'Significance level per comparison', decimals: 2 })),
    end: f.optional(f.date({ label: 'Last day of the test' })),
    note: f.optional(f.text({ label: 'Note' })),
    arms: f.table({
      label: 'Groups',
      max: 11,
      columns: {
        group: f.text({ label: 'Group' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
        daily: f.number({ label: 'Per day', decimals: 0 }),
        needed: f.integer({
          label: 'Needed',
          follows: { goal: { effect: { label: 'Expected' } } },
        }),
        byEnd: f.integer({ label: 'By the end' }),
      },
    }),
    options: f.table({
      label: 'Other running times',
      max: 10,
      columns: {
        length: f.integer({ label: 'Days' }),
        visitors: f.integer({ label: 'Visitors' }),
        effect: f.optional(f.percent({ label: 'Detectable change', decimals: 2 })),
      },
    }),
    curve: f.hidden(
      f.table({
        label: 'Detectable change by running time',
        max: 40,
        columns: {
          day: f.integer({ label: 'Days' }),
          effect: f.percent({ label: 'Detectable change', decimals: 2 }),
          wanted: f.optional(f.percent({ label: 'Change you chose', decimals: 2 })),
        },
      }),
    ),
  },
  chart: {
    type: 'line',
    table: 'curve',
    title: 'Smallest detectable change by running time',
    x: 'day',
    y: ['effect', 'wanted'],
    lines: [{ x: 'days', label: 'Plan' }],
  },
  compute: (i) => {
    const isRate = i.metric === 'rate';
    const fixed = i.goal === 'effect';
    const base = isRate ? i.baseline : i.average;
    const baseField = isRate ? 'baseline' : 'average';
    const sign = i.direction === 'up' ? 1 : -1;
    const m = i.variants;
    const alpha = (100 - i.confidence) / 100 / (i.bonferroni ? m : 1);
    const c = i.split === 'even' ? 1 / (m + 1) : i.controlShare / 100;
    const t = (1 - c) / m;
    const even = Math.abs(t / c - 1) < 1e-9;
    const k = even ? 1 : t / c;
    const daily = (i.traffic / { day: 1, week: 7, month: 30 }[i.per]) * (i.included / 100);
    const room = isRate ? (sign > 0 ? 99.9 - base : base - 0.1) : sign > 0 ? Infinity : base;

    const sized = (d: number, field: string) =>
      compose(
        sampleSize,
        {
          goal: 'compare',
          level: 100 - alpha * 100,
          baseline: base,
          target: Math.min(99.9, Math.max(0.1, base + sign * d)),
          power: i.power,
          oneSided: i.oneSided,
        },
        { baseline: 'baseline', '*': field },
      );

    let wanted = 0;
    let za: number;
    let evenSize = 0;
    if (!fixed) {
      const field = i.scale === 'relative' ? 'lift' : 'change';
      wanted = i.scale === 'relative' ? (base * i.lift) / 100 : i.change;
      if (isRate) {
        check(
          wanted <= room + 1e-9,
          `That change takes the rate outside 0.1% to 99.9%. Choose a change of at most ${formatNumber(round(Math.max(room, 0), 2))} points.`,
          field,
        );
        check(wanted >= 0.01 - 1e-9, 'Choose a change of at least 0.01 percentage points.', field);
        wanted = Math.min(wanted, room);
        ({ size: evenSize, critical: za } = sized(wanted, field));
      } else {
        check(wanted <= room, 'A decrease can’t be larger than the current average.', field);
        za = normIsf(i.oneSided ? alpha : alpha / 2);
      }
    } else if (isRate) {
      check(
        room >= 0.01,
        `The rate is already near ${sign > 0 ? '99.9' : '0.1'}%, so there is no room for that change.`,
        baseField,
      );
      za = sized(Math.min(room, 1), baseField).critical;
    } else za = normIsf(i.oneSided ? alpha : alpha / 2);
    const zb = normInv(i.power / 100);

    // Spread under the null (scaled by z_α) and under the alternative, per √n of control.
    const spreadAt = (r: number) =>
      isRate ? 0 : i.sd * Math.sqrt((1 - i.correlation ** 2) * (1 + 1 / r));
    const spreadMean = spreadAt(k);
    const parts = (d: number, r = k): [number, number, number] => {
      if (!isRate) {
        const s = r === k ? spreadMean : spreadAt(r);
        return [za * s, s, d];
      }
      const p = base / 100;
      const q = (base + sign * d) / 100;
      const bar = (p + r * q) / (1 + r);
      return [
        za * Math.sqrt((1 + 1 / r) * bar * (1 - bar)),
        Math.sqrt(p * (1 - p) + (q * (1 - q)) / r),
        d / 100,
      ];
    };
    const need = (d: number, r = k) => {
      const [a, b, gap] = parts(d, r);
      return ((a + zb * b) / gap) ** 2;
    };
    /** Smallest change that `n` control visitors can detect. */
    const smallest = (n: number): number | null => {
      if (n < 2) return null;
      if (!isRate) {
        const d = ((za + zb) * spreadMean) / Math.sqrt(n);
        return d <= room ? d : null;
      }
      if (room <= 0 || need(room) > n) return null;
      let lo = 0;
      let hi = room;
      for (let s = 0; s < 50; s++) {
        const mid = (lo + hi) / 2;
        if (need(mid) > n) lo = mid;
        else hi = mid;
      }
      return hi;
    };
    const rel = (d: number | null) => (d === null ? null : (d / base) * 100);
    const gathered = (days: number) => Math.floor(daily * days + 1e-9);

    let days: number;
    let minRun: number | null = null;
    let nc: number;
    let nt: number;
    let effect: number;
    let found: number | null;
    if (fixed) {
      days = i.fixedDays;
      nc = Math.floor(daily * c * days + 1e-9);
      nt = Math.floor(daily * t * days + 1e-9);
      found = smallest(daily * c * days);
      check(
        found !== null,
        'Too little traffic to detect any change in that time. Allow more days or more traffic.',
        'fixedDays',
      );
      effect = found;
    } else {
      effect = wanted;
      const n = need(effect);
      nc = isRate && even ? evenSize : up(n);
      nt = even ? nc : up(n * k);
      minRun = Math.max(1, Math.ceil(Math.max(nc / (daily * c), nt / (daily * t)) - 1e-9));
      days = Math.max(minRun, i.minDays);
      if (i.wholeWeeks) days = Math.ceil(days / 7) * 7;
      check(
        days <= LONGEST,
        `This test would take ${formatNumber(minRun)} days, more than ten years. Look for a larger change or add traffic.`,
        i.scale === 'relative' ? 'lift' : 'change',
      );
      found = smallest(daily * c * days);
    }
    const total = nc + m * nt;
    const [a, b, gap] = parts(effect);

    const notes: string[] = [];
    if (minRun !== null && days > minRun)
      notes.push(
        `The sample is reached after ${plural(minRun, 'day')}; the rest fills out the schedule.`,
      );
    if (days > 56)
      notes.push('Runs longer than eight weeks are exposed to seasonal shifts and lost tracking.');
    if (days < 7)
      notes.push('A run under a week can miss differences between weekdays and weekends.');
    if (isRate) {
      const rarer = (n: number, rate: number) => (n * Math.min(rate, 100 - rate)) / 100;
      if (Math.min(rarer(nc, base), rarer(nt, base + sign * effect)) < 10)
        notes.push(
          'Fewer than 10 expected conversions or non-conversions in a group makes this approximation rough.',
        );
    } else if (Math.min(nc, nt) < 30)
      notes.push(
        'With fewer than 30 visitors in a group, this approximation understates the sample.',
      );
    if (m > 1 && !i.bonferroni)
      notes.push(
        `Without a correction, the chance of at least one false positive across ${m} variants can approach ${pct((1 - (1 - alpha) ** m) * 100)}.`,
      );
    if (!even) {
      const extra = (need(effect) * (1 + m * k)) / (need(effect, 1) * (1 + m)) - 1;
      if (extra >= 0.001)
        notes.push(
          `This split needs ${pct(extra * 100)} more total traffic than an even one for the same power.`,
        );
    }

    const arms = Array.from({ length: m + 1 }, (_, g) => {
      const s = g ? t : c;
      return {
        group: g === 0 ? 'Control' : m === 1 ? 'Variant' : `Variant ${g}`,
        share: s * 100,
        daily: daily * s,
        needed: g ? nt : nc,
        byEnd: Math.floor(daily * s * days + 1e-9),
      };
    });

    const options = [7, 14, 21, 28, 42, 56, 84].map((length) => ({
      length,
      visitors: gathered(length),
      effect: rel(smallest(daily * c * length)),
    }));

    const from = Math.max(1, Math.floor(days / 3));
    const to = Math.max(from + 6, Math.ceil(days * 2));
    const marks = new Set<number>([days]);
    for (let s = 0; s <= 24; s++) marks.add(Math.round(from + ((to - from) * s) / 24));
    const curve = [...marks]
      .sort((x, y) => x - y)
      .flatMap((day) => {
        const e = rel(smallest(daily * c * day));
        return e === null ? [] : [{ day, effect: e, wanted: fixed ? null : rel(wanted) }];
      });

    return {
      days,
      detectable: rel(found),
      total,
      controlSize: nc,
      variantSize: nt,
      splitText:
        m === 1
          ? `${pct(c * 100)} control, ${pct(t * 100)} variant`
          : `${pct(c * 100)} control, ${pct(t * 100)} each for ${m} variants`,
      target: base + sign * effect,
      minRun: minRun === days ? null : minRun,
      achieved: fixed ? null : normCdf((gap * Math.sqrt(daily * c * days) - a) / b) * 100,
      alphaUsed: m > 1 && i.bonferroni ? alpha * 100 : null,
      end: i.start === null ? null : addDays(i.start, days - 1),
      note: notes.length ? notes.join(' ') : null,
      arms,
      options,
      curve,
    };
  },
  checks: {
    'Groups add up to the total': (o) => o.arms.reduce((s, r) => s + r.needed, 0) === o.total,
    'Shares add up to 100%': (o) => Math.abs(o.arms.reduce((s, r) => s + r.share, 0) - 100) < 1e-6,
    'The run gathers the sample': (o) => o.arms.every((r) => r.byEnd >= r.needed),
    'The run reaches the chosen power': (o, i) =>
      o.achieved === null || o.achieved >= i.power - 1e-6,
  },
  probes: [{ baseline: 0.1, lift: 10, traffic: 1e7, variants: 10, confidence: 99.9, power: 99 }],
  examples: [
    {
      title: 'Checkout test for a 10% lift',
      inputs: { baseline: 4, lift: 10, traffic: 6000, start: '2027-03-01' },
      outputs: {
        days: 14,
        controlSize: 39475,
        total: 78950,
        target: 4.4,
        detectable: 9.687832516,
        achieved: 82.37744116,
        end: '2027-03-14',
      },
    },
    {
      title: 'From 10% to 12%, no rounding',
      inputs: {
        baseline: 10,
        scale: 'absolute',
        change: 2,
        traffic: 1000,
        minDays: 1,
        wholeWeeks: false,
      },
      outputs: { days: 8, controlSize: 3841, total: 7682, detectable: 19.58186635 },
    },
    {
      title: 'Three variants to cut cancellations',
      inputs: {
        baseline: 25,
        direction: 'down',
        lift: 8,
        traffic: 40000,
        per: 'week',
        included: 50,
        variants: 3,
        power: 90,
      },
      outputs: {
        days: 21,
        minRun: 18,
        total: 49276,
        alphaUsed: 1.666666667,
        target: 23,
        achieved: 95.17447542,
      },
    },
    {
      title: 'Cautious 80/20 split, one-sided',
      inputs: {
        baseline: 8,
        lift: 15,
        traffic: 1500,
        split: 'custom',
        controlShare: 80,
        oneSided: true,
        confidence: 90,
      },
      outputs: {
        days: 14,
        controlSize: 12199,
        variantSize: 3050,
        detectable: 12.72880956,
        splitText: '80% control, 20% variant',
      },
    },
    {
      title: 'Revenue per visitor',
      inputs: { metric: 'mean', average: 12, sd: 40, lift: 5, traffic: 8000, correlation: 0.5 },
      outputs: { days: 14, controlSize: 52326, target: 12.6, detectable: 4.833193676 },
    },
    {
      title: 'Two minutes off handling time',
      inputs: {
        metric: 'mean',
        average: 50,
        sd: 20,
        direction: 'down',
        scale: 'absolute',
        change: 2,
        traffic: 30000,
        per: 'month',
        oneSided: true,
      },
      outputs: { days: 7, minRun: 3, controlSize: 1237, target: 48, detectable: 2.377524712 },
    },
    {
      title: 'What four weeks can detect',
      inputs: { goal: 'effect', baseline: 5, fixedDays: 28, traffic: 4000 },
      outputs: { detectable: 7.424851045, total: 112000, target: 5.371242552, minRun: null },
    },
    {
      title: 'Fixed time, two variants, shared control',
      inputs: {
        goal: 'effect',
        metric: 'mean',
        average: 60,
        sd: 30,
        fixedDays: 21,
        traffic: 2000,
        variants: 2,
        split: 'custom',
        controlShare: 50,
        bonferroni: false,
      },
      outputs: { detectable: 1.674267402, controlSize: 21000, variantSize: 10500, alphaUsed: null },
    },
  ],
  refusals: [
    { inputs: { baseline: 95, lift: 10, traffic: 1000 }, message: 'outside 0.1% to 99.9%' },
    { inputs: { baseline: 2, lift: 1, traffic: 100 }, message: 'more than ten years' },
    {
      inputs: { goal: 'effect', baseline: 5, fixedDays: 1, traffic: 4 },
      message: 'Too little traffic',
    },
  ],
});
