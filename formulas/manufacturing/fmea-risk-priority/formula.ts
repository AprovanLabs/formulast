import { defineFormula, f } from 'formulast';

const score = (label: string) => f.integer({ label, min: 1, max: 10 });

export default defineFormula({
  title: 'FMEA risk priority number',
  summary: 'Scores and ranks failure modes by severity, occurrence, and detection.',
  about:
    'Failure mode and effects analysis rates each way a design or process can fail on three scales from 1 to 10. High severity means serious harm, high occurrence means it happens often, and high detection means current controls are unlikely to catch it. Their product is the risk priority number, from 1 to 1,000. Equal scores can hide very different risks, so any failure at or above the severity cutoff is flagged whatever its product, and ties go to the more severe one. The newer AIAG-VDA handbook replaces this number with action priority tables, which are not reproduced here.',
  tags: [
    'fmea',
    'rpn',
    'risk priority number',
    'pfmea',
    'dfmea',
    'failure modes and effects',
    'severity occurrence detection',
  ],
  equation: 'RPN = severity × occurrence × detection\ncriticality = severity × occurrence',
  sources: [{ title: 'IEC 60812:2018, Failure modes and effects analysis (FMEA and FMECA)' }],
  headline: { order: { criticality: 'topCriticality' } },
  inputs: {
    modes: f.table({
      label: 'Failure modes',
      help: 'Rate each from 1 (best) to 10 (worst).',
      min: 1,
      max: 100,
      columns: {
        mode: f.text({ label: 'Failure mode', maxLength: 80 }),
        s: score('Severity'),
        o: score('Occurrence'),
        d: score('Detection'),
      },
    }),
    limit: f.integer({
      label: 'Act at an RPN of',
      min: 1,
      max: 1000,
      default: 100,
      help: 'Use your own team’s threshold.',
    }),
    severe: f.integer({ label: 'Always act at a severity of', min: 1, max: 10, default: 9 }),
    order: f.choice({
      label: 'Rank by',
      default: 'rpn',
      options: { rpn: 'RPN', criticality: 'Severity × occurrence' },
      advanced: true,
    }),
  },
  outputs: {
    top: f.integer({ label: 'Highest RPN' }),
    topCriticality: f.optional(f.integer({ label: 'Highest criticality (S × O)' })),
    first: f.text({ label: 'Top-ranked failure mode' }),
    actions: f.integer({ label: 'Failure modes needing action' }),
    ranked: f.table({
      label: 'Ranked failure modes',
      columns: {
        rank: f.integer({ label: 'Rank' }),
        mode: f.text({ label: 'Failure mode' }),
        rpn: f.integer({ label: 'RPN' }),
        criticality: f.integer({ label: 'S × O' }),
        s: f.integer({ label: 'S' }),
        o: f.integer({ label: 'O' }),
        d: f.integer({ label: 'D' }),
        action: f.text({ label: 'Action' }),
      },
    }),
  },
  compute: ({ modes, limit, severe, order }) => {
    const rows = modes.map((m, i) => ({
      ...m,
      i,
      rpn: m.s * m.o * m.d,
      criticality: m.s * m.o,
      action:
        m.s >= severe
          ? 'Act: high severity'
          : m.s * m.o * m.d >= limit
            ? 'Act: high RPN'
            : 'Monitor',
    }));
    rows.sort((a, b) => b[order] - a[order] || b.s - a.s || b.o - a.o || a.i - b.i);
    return {
      top: Math.max(...rows.map((r) => r.rpn)),
      topCriticality: order === 'criticality' ? rows[0].criticality : null,
      first: rows[0].mode,
      actions: rows.filter((r) => r.action !== 'Monitor').length,
      ranked: rows.map(({ i: _, ...r }, k) => ({ rank: k + 1, ...r })),
    };
  },
  examples: [
    {
      title: 'Pump assembly process',
      headline: { order: { criticality: 'topCriticality' } },
      inputs: {
        modes: [
          { mode: 'Under-torqued bolt', s: 8, o: 4, d: 5 },
          { mode: 'Missing seal', s: 7, o: 3, d: 6 },
          { mode: 'Cracked housing', s: 9, o: 2, d: 3 },
          { mode: 'Smudged label', s: 3, o: 5, d: 2 },
        ],
      },
      outputs: {
        top: 160,
        first: 'Under-torqued bolt',
        actions: 3,
        ranked: [
          { rpn: 160 },
          { rpn: 126 },
          { rpn: 54, action: 'Act: high severity' },
          { rpn: 30, action: 'Monitor' },
        ],
      },
    },
    {
      title: 'Ranked by criticality',
      headline: { order: { criticality: 'topCriticality' } },
      inputs: {
        order: 'criticality',
        limit: 150,
        modes: [
          { mode: 'Late signal', s: 5, o: 4, d: 8 },
          { mode: 'Overheating', s: 8, o: 5, d: 3 },
        ],
      },
      outputs: {
        top: 160,
        topCriticality: 40,
        first: 'Overheating',
        actions: 1,
        ranked: [{ criticality: 40, rpn: 120 }, { criticality: 20 }],
      },
    },
  ],
});
