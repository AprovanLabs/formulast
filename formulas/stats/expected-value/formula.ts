import { check, defineFormula, f, formatNumber } from 'formulast';
import { writeCsv } from 'formulast/lib/csv';

const MAX = 1e12;
const SLACK = 1e-6; // percentage points

type Outcome = { name: string; key: string; p: number; v: number };
type Choice = { name: string; outcomes: Outcome[] };

const keyOf = (s: string) => s.trim().toLowerCase();

function together(names: string[]) {
  if (names.length === 1) return names[0];
  if (names.length === 2) return `Tie: ${names[0]} and ${names[1]}`;
  return `Tie among ${names.length} choices`;
}

const row = (choice: string, outcome: string, probability: number, value: number) => ({
  choice,
  outcome,
  probability,
  value,
});

const market = (choice: string, a: number, b: number, c: number) => [
  row(choice, 'Market up', 50, a),
  row(choice, 'Market flat', 30, b),
  row(choice, 'Market down', 20, c),
];

const demand = (choice: string, a: number, b: number, c: number) => [
  row(choice, 'High demand', 30, a),
  row(choice, 'Medium demand', 50, b),
  row(choice, 'Low demand', 20, c),
];

export default defineFormula({
  title: 'Expected value',
  summary:
    'Compares choices with uncertain outcomes by expected value, spread, chance of loss, and the value of perfect information.',
  about:
    'List each possible outcome of every choice with its probability and payoff. Payoffs can be money, points, or any other measure where higher is better, so enter costs as negative numbers. Each choice’s probabilities must total 100%. Spread is the standard deviation of the payoff. Outcomes with 0% probability are left out of the best and worst cases. The expected value of perfect information (EVPI) is the most it is worth paying to learn the outcome before choosing. It needs every uncertain choice to face the same named outcomes with the same probabilities. A choice with a single possible outcome counts as certain in every scenario. Expected value ignores risk aversion, so a choice that wins on average can still carry a loss you cannot afford.',
  tags: [
    'expected value',
    'expected monetary value',
    'emv',
    'evpi',
    'value of information',
    'decision analysis',
    'payoff matrix',
    'probability',
    'risk',
    'which option has the best odds',
  ],
  equation:
    'EV = Σ pᵢ × vᵢ\nspread = √Σ pᵢ × (vᵢ − EV)²\nchance of loss = Σ pᵢ where vᵢ < threshold\nEVPI = Σ pⱼ × maxᵢ vᵢⱼ − maxᵢ EVᵢ',
  sources: [
    { title: 'Raiffa and Schlaifer, Applied Statistical Decision Theory, 1961' },
    {
      title: 'Expected value of perfect information (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Expected_value_of_perfect_information',
    },
  ],
  inputs: {
    outcomes: f.table({
      label: 'Outcomes',
      help: 'One row per outcome. Repeat the choice name to group rows. Use the same outcome names across choices to get EVPI.',
      min: 1,
      max: 200,
      columns: {
        choice: f.text({ label: 'Choice', maxLength: 60 }),
        outcome: f.text({ label: 'Outcome', maxLength: 60, default: '' }),
        probability: f.percent({ label: 'Probability', min: 0, max: 100 }),
        value: f.number({ label: 'Payoff', min: -MAX, max: MAX }),
      },
    }),
    threshold: f.number({
      label: 'Count as a loss below',
      help: 'Payoffs under this amount count toward the chance of loss.',
      min: -MAX,
      max: MAX,
      default: 0,
      advanced: true,
    }),
    rescale: f.boolean({
      label: 'Rescale probabilities to 100%',
      help: 'Off, each choice must total exactly 100%. On, any positive total is scaled to 100%.',
      default: false,
      advanced: true,
    }),
  },
  outputs: {
    best: f.text({ label: 'Best choice' }),
    bestValue: f.number({ label: 'Expected value' }),
    advantage: f.optional(f.number({ label: 'Lead over next choice' })),
    loss: f.optional(f.percent({ label: 'Chance of loss for this choice' })),
    evpi: f.optional(
      f.number({
        label: 'Value of perfect information (EVPI)',
        help: 'The most it is worth paying to know the outcome before choosing.',
      }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
    comparison: f.table({
      label: 'Choices compared',
      columns: {
        choice: f.text({ label: 'Choice' }),
        expected: f.number({ label: 'Expected value' }),
        spread: f.number({ label: 'Spread (std. dev.)' }),
        worst: f.number({ label: 'Worst' }),
        median: f.number({
          label: 'Median',
          help: 'The lowest payoff at which cumulative probability reaches 50%.',
        }),
        best: f.number({ label: 'Best' }),
        loss: f.percent({ label: 'Chance of loss' }),
      },
    }),
    scenarios: f.table({
      label: 'Best choice in each scenario',
      columns: {
        scenario: f.text({ label: 'Scenario' }),
        probability: f.percent({ label: 'Probability' }),
        choice: f.text({ label: 'Best choice' }),
        value: f.number({ label: 'Payoff' }),
        gain: f.number({ label: 'Gain from knowing' }),
      },
    }),
    csv: f.code({ label: 'Comparison as CSV', syntax: 'csv', maxLength: 50000 }),
    lead: f.text({ label: 'Lead' }),
  },
  headline: 'lead',
  chart: {
    type: 'bar',
    table: 'comparison',
    x: 'choice',
    y: ['expected'],
    title: 'Expected value by choice',
  },
  compute: ({ outcomes, threshold, rescale }) => {
    const groups = new Map<string, Choice>();
    outcomes.forEach((o, i) => {
      const name = o.choice.trim();
      check(name, `Row ${i + 1} needs a choice name.`, 'outcomes');
      const k = keyOf(name);
      let g = groups.get(k);
      if (!g) {
        g = { name, outcomes: [] };
        groups.set(k, g);
      }
      g.outcomes.push({
        name: o.outcome.trim(),
        key: keyOf(o.outcome),
        p: o.probability,
        v: o.value,
      });
    });

    const notes: string[] = [];
    let rescaled = false;

    const choices = [...groups.values()];
    for (const c of choices) {
      let total = 0;
      for (const o of c.outcomes) total += o.p;
      check(total > 0, `The probabilities for "${c.name}" add up to 0%.`, 'outcomes');
      if (Math.abs(total - 100) > SLACK) {
        check(
          rescale,
          `The probabilities for "${c.name}" add up to ${formatNumber(total)}%. Make them total 100%.`,
          'outcomes',
        );
        rescaled = true;
      }
      for (const o of c.outcomes) o.p /= total;
      c.outcomes = c.outcomes.filter((o) => o.p > 0);
    }
    if (rescaled) notes.push('Probabilities were rescaled to total 100%.');

    let scale = 0;
    for (const c of choices) for (const o of c.outcomes) scale = Math.max(scale, Math.abs(o.v));
    const eps = 1e-12 * scale;
    const tidy = (x: number, e = eps) => (Math.abs(x) <= e ? 0 : x);

    const stats = choices.map((c, index) => {
      let ev = 0;
      let worst = Infinity;
      let best = -Infinity;
      let loss = 0;
      for (const o of c.outcomes) {
        ev += o.p * o.v;
        if (o.v < worst) worst = o.v;
        if (o.v > best) best = o.v;
        if (o.v < threshold) loss += o.p;
      }
      const own = 1e-12 * Math.max(-worst, best);
      ev = Math.min(best, Math.max(worst, tidy(ev, own)));
      let variance = 0;
      for (const o of c.outcomes) variance += o.p * (o.v - ev) ** 2;
      const sorted = c.outcomes.slice().sort((a, b) => a.v - b.v);
      let cum = 0;
      let median = best;
      for (const o of sorted) {
        cum += o.p;
        if (cum >= 0.5 - 1e-12) {
          median = o.v;
          break;
        }
      }
      return {
        c,
        index,
        row: {
          choice: c.name,
          expected: ev,
          spread: tidy(Math.sqrt(variance), own),
          worst,
          median,
          best,
          loss: Math.min(100, loss * 100),
        },
      };
    });
    stats.sort((a, b) => b.row.expected - a.row.expected || a.index - b.index);
    const peak = stats[0].row.expected;
    const tied = stats
      .filter((s) => peak - s.row.expected <= eps)
      .sort((a, b) => a.index - b.index);
    const ordered = [...tied, ...stats.slice(tied.length)];
    const top = tied[0];

    // Perfect information needs one shared set of scenarios.
    let evpi: number | null = null;
    const scenarios: {
      scenario: string;
      probability: number;
      choice: string;
      value: number;
      gain: number;
    }[] = [];
    if (choices.length > 1) {
      const uncertain = choices.filter((c) => c.outcomes.length > 1);
      if (!uncertain.length) evpi = 0;
      else {
        const maps = uncertain.map((c) => new Map(c.outcomes.map((o) => [o.key, o])));
        const base = uncertain[0].outcomes;
        let why = '';
        uncertain.forEach((c, i) => {
          if (why) return;
          const m = maps[i];
          if (m.has('')) why = `"${c.name}" has an unnamed outcome`;
          else if (m.size < c.outcomes.length) why = `"${c.name}" repeats an outcome name`;
          else if (m.size !== base.length || base.some((o) => !m.has(o.key)))
            why = `"${c.name}" and "${uncertain[0].name}" have different outcomes`;
          else if (base.some((o) => Math.abs(m.get(o.key)!.p - o.p) > 1e-8))
            why = `"${c.name}" and "${uncertain[0].name}" give different probabilities`;
        });
        if (why)
          notes.push(
            `EVPI is unavailable because ${why}. Give every uncertain choice the same outcome names and probabilities.`,
          );
        else {
          const lookup = new Map(uncertain.map((c, i) => [c, maps[i]]));
          const payoff = (c: Choice, k: string) =>
            c.outcomes.length === 1 ? c.outcomes[0].v : lookup.get(c)!.get(k)!.v;
          let total = 0;
          for (const o of base) {
            let pick = top.c;
            let v = payoff(top.c, o.key);
            const mine = v;
            for (const c of choices) {
              const w = payoff(c, o.key);
              if (w > v) {
                v = w;
                pick = c;
              }
            }
            const gain = Math.max(0, tidy(v - mine));
            total += o.p * gain;
            scenarios.push({
              scenario: o.name,
              probability: Math.min(100, o.p * 100),
              choice: pick.name,
              value: v,
              gain,
            });
          }
          evpi = tidy(total);
        }
      }
    }

    const comparison = ordered.map((s) => s.row);
    const r = (x: number) => Number(x.toPrecision(12));
    return {
      lead: choices.length === 1 ? 'bestValue' : 'best',
      best: together(tied.map((s) => s.c.name)),
      bestValue: top.row.expected,
      advantage:
        tied.length > 1 ? 0 : ordered.length > 1 ? tidy(peak - ordered[1].row.expected) : null,
      loss: tied.length > 1 ? null : top.row.loss,
      evpi,
      note: notes.length ? notes.join(' ') : null,
      comparison,
      scenarios,
      csv: writeCsv([
        ['Choice', 'Expected value', 'Spread', 'Worst', 'Median', 'Best', 'Chance of loss (%)'],
        ...comparison.map((c) => [
          c.choice,
          r(c.expected),
          r(c.spread),
          c.worst,
          c.median,
          c.best,
          r(c.loss),
        ]),
      ]),
    };
  },
  checks: {
    'Expected value lies between worst and best': (o) =>
      o.comparison.every((c) => {
        const e = 1e-9 * Math.max(1, Math.abs(c.worst), Math.abs(c.best));
        return c.expected >= c.worst - e && c.expected <= c.best + e && c.spread >= 0;
      }),
    'Perfect information never hurts': (o) => o.evpi === null || o.evpi >= 0,
  },
  probes: [
    {
      outcomes: Array.from({ length: 200 }, (_, i) =>
        row(`C${i % 20}`, `S${Math.floor(i / 20)}`, 10, ((i * 7919) % 1000) - 500),
      ),
    },
    { outcomes: [row('A', 'x', 50, MAX), row('A', 'y', 50, -MAX), row('B', 'z', 100, 0)] },
  ],
  examples: [
    {
      title: 'Product launch with shared scenarios',
      inputs: {
        outcomes: [
          ...demand('Big launch', 500, 100, -300),
          ...demand('Pilot', 200, 120, -40),
          row('Hold', 'Any demand', 100, 50),
        ],
      },
      outputs: {
        best: 'Big launch',
        bestValue: 140,
        advantage: 28,
        loss: 20,
        evpi: 80,
        comparison: [
          { choice: 'Big launch', expected: 140, spread: 280, worst: -300, median: 100, best: 500 },
          { choice: 'Pilot', expected: 112, spread: 83.522452, loss: 20 },
          { choice: 'Hold', expected: 50, spread: 0, loss: 0 },
        ],
      },
    },
    {
      title: 'Textbook EVPI for three investments',
      inputs: {
        outcomes: [
          ...market('Stock', 1500, 300, -800),
          ...market('Mutual fund', 900, 600, -200),
          ...market('CD', 500, 500, 500),
        ],
      },
      outputs: {
        best: 'Stock',
        evpi: 350,
        comparison: [{ expected: 680 }, { expected: 590 }, { expected: 500 }],
      },
    },
    {
      title: 'Contract bids with separate outcomes',
      inputs: {
        outcomes: [
          row('Bid low', 'Win', 60, 40000),
          row('Bid low', 'Lose', 40, -5000),
          row('Bid high', 'Win', 25, 120000),
          row('Bid high', 'Lose', 75, -5000),
          row('Skip', 'No bid', 100, 0),
        ],
      },
      outputs: {
        best: 'Bid high',
        bestValue: 26250,
        advantage: 4250,
        loss: 75,
        evpi: null,
        comparison: [
          { spread: 54126.587737, median: -5000 },
          { spread: 22045.407685, median: 40000, loss: 40 },
          { expected: 0 },
        ],
      },
    },
    {
      title: 'Fairly priced insurance',
      inputs: {
        outcomes: [
          row('Insure', 'Premium', 100, -1200),
          row('Self-insure', 'No claim', 95, 0),
          row('Self-insure', 'Minor claim', 4, -15000),
          row('Self-insure', 'Major claim', 1, -60000),
        ],
      },
      outputs: {
        best: 'Tie: Insure and Self-insure',
        bestValue: -1200,
        evpi: 1140,
        comparison: [{ spread: 0 }, { spread: 6600, loss: 5 }],
      },
    },
    {
      title: 'One bet with odds and a target',
      inputs: {
        outcomes: [
          row('Stock', 'Up', 5, 1500),
          row('Stock', 'Flat', 3, 300),
          row('Stock', 'Down', 2, -800),
        ],
        threshold: 400,
        rescale: true,
      },
      outputs: { bestValue: 680, loss: 50, advantage: null },
    },
  ],
  refusals: [
    {
      inputs: { outcomes: [row('A', 'Win', 60, 10), row('A', 'Lose', 30, -10)] },
      message: 'add up to 90%',
    },
    { inputs: { outcomes: [row('A', 'Win', 0, 10)] }, message: 'add up to 0%' },
  ],
});
