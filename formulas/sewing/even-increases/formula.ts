import { check, defineFormula, f } from 'formulast';
import { spread, write } from './spacing';

const MOST = 200;
/** Longer spread-out instructions are regrouped to stay readable. */
const LONGEST = 300;

export default defineFormula({
  title: 'Even increases and decreases',
  summary: 'Writes out how to space increases or decreases evenly across a row or round.',
  about:
    'Enter the stitches you have and the stitches you want. The plain stitches are shared among the increases or decreases, and any leftover stitches are spread along the row, so gaps differ by at most one stitch. For shorter instructions, group the longer gaps together. That happens on its own when the spread-out version would be very long. In the round, each increase or decrease ends its share. Worked flat, each sits in the middle of its share, which keeps the shaping away from the edges. A make-one increase goes between stitches and uses none. An increase worked into a stitch, such as knit front and back, uses one stitch and makes two. A decrease uses two and makes one. The instructions always use exactly your starting stitches and end on your target. Up to 200 changes fit in one row.',
  tags: [
    'increase evenly',
    'decrease evenly',
    'knitting',
    'crochet',
    'k2tog',
    'm1',
    'stitch spacing',
    'how to increase evenly',
  ],
  equation:
    'changes = |target − start|\nplain stitches = start − changes × stitches each change uses\nspread out, stitches before change i in the round = round(i × plain ÷ changes)\nspread out, stitches before change i worked flat = round((i − ½) × plain ÷ changes)',
  sources: [
    {
      title: 'Modern Daily Knitting, Techniques in Depth: Evenly Across',
      url: 'https://www.moderndailyknitting.com/community/techniques-in-depth-evenly-across-part-i/',
    },
    {
      title: 'Modern Daily Knitting, Techniques in Depth: Less Evenly Across?',
      url: 'https://www.moderndailyknitting.com/community/techniques-in-depth-less-evenly-across/',
    },
  ],
  inputs: {
    start: f.integer({ label: 'Stitches now', min: 1, max: 5000 }),
    target: f.integer({ label: 'Stitches wanted', min: 1, max: 5000 }),
    shape: f.choice({
      label: 'Worked',
      default: 'round',
      options: { round: 'In the round', flat: 'Flat, in rows' },
    }),
    craft: f.choice({
      label: 'Craft',
      default: 'knit',
      options: { knit: 'Knitting', crochet: 'Crochet' },
    }),
    increase: f.choice({
      label: 'Kind of increase',
      default: 'between',
      when: { craft: 'knit' },
      options: {
        between: 'Between stitches (m1)',
        into: 'Into a stitch (kfb)',
      },
      help: 'Used only when increasing. Crochet increases always go into a stitch.',
    }),
    order: f.choice({
      label: 'Longer gaps',
      default: 'spread',
      options: { spread: 'Spread along the row', grouped: 'Grouped for shorter instructions' },
      advanced: true,
    }),
    edge: f.integer({
      label: 'Edge stitches on each side',
      min: 0,
      max: 50,
      default: 0,
      when: { shape: 'flat' },
      advanced: true,
      help: 'Stitches at each edge kept out of the shaping, such as a border.',
    }),
  },
  outputs: {
    instructions: f.text({ label: 'Instructions' }),
    note: f.optional(f.text({ label: 'Note' })),
    action: f.text({ label: 'Shaping' }),
    changes: f.integer({ label: 'Number of changes' }),
    spacing: f.text({ label: 'Plain stitches between changes' }),
    used: f.integer({ label: 'Stitches worked from' }),
    result: f.integer({ label: 'Stitches after' }),
    legend: f.text({ label: 'Abbreviations' }),
  },
  compute: ({ start, target, shape, craft, increase, order, edge }) => {
    check(
      start !== target,
      'The two stitch counts are the same, so there is nothing to change.',
      'target',
    );
    const up = target > start;
    const n = Math.abs(target - start);
    const knit = craft === 'knit';
    const between = up && knit && increase === 'between';
    const uses = up ? (between ? 0 : 1) : 2;
    const makes = up ? (between ? 1 : 2) : 1;
    const body = start - 2 * edge;
    check(body > 0, 'The edge stitches use up the whole row.', 'edge');
    const plain = body - uses * n;
    if (up && !between)
      check(plain >= 0, `One row can at most double these stitches, to ${start + body}.`, 'target');
    if (!up)
      check(
        plain >= 0,
        `One row can at most halve these stitches, to ${start - Math.floor(body / 2)}.`,
        'target',
      );
    const flat = shape === 'flat';
    if (between)
      check(
        flat ? n <= plain - 1 : n <= plain,
        `That is too many m1 increases for one ${flat ? 'row' : 'round'}. The most is ${flat ? plain - 1 : plain}.`,
        'target',
      );
    check(
      n <= MOST,
      `That is ${n} changes. Spread them over several rows of at most ${MOST}.`,
      'target',
    );

    const centered = (flat && plain > 0) || edge > 0;
    const layout = (grouped: boolean) => {
      const p = spread(plain, n, centered, grouped);
      p.lead += edge;
      p.tail += edge;
      return p;
    };
    const work = (k: number) => (knit ? `k${k}` : `sc ${k}`);
    const change = up ? (between ? 'm1' : knit ? 'kfb' : 'inc') : knit ? 'k2tog' : 'dec';
    let plan = layout(order === 'grouped');
    let instructions = write(plan, centered, work, change);
    let note: string | null = null;
    if (instructions.length > LONGEST) {
      plan = layout(true);
      instructions = write(plan, centered, work, change);
      note = 'The longer gaps are grouped to keep the instructions readable.';
    }
    const lo = plan.gaps.length ? Math.min(...plan.gaps) : 0;
    const hi = plan.gaps.length ? Math.max(...plan.gaps) : 0;
    const meaning = {
      m1: 'm1: make one stitch between stitches',
      kfb: 'kfb: knit into the front and back of one stitch',
      inc: 'inc: work two stitches into one',
      k2tog: 'k2tog: knit two stitches together',
      dec: 'dec: work two stitches together',
    }[change];
    return {
      instructions,
      note,
      action: up ? 'Increase' : 'Decrease',
      changes: n,
      spacing: n === 1 ? 'Only one change' : lo === hi ? `${lo}` : `${lo} or ${hi}`,
      used: start,
      result: plain + 2 * edge + makes * n,
      legend: `${knit ? 'k: knit' : 'sc: single crochet'}. ${meaning}.`,
    };
  },
  examples: [
    {
      title: 'Eight increases in the round',
      inputs: { start: 64, target: 72 },
      outputs: { instructions: '(k8, m1) 8 times', changes: 8, spacing: '8', result: 72 },
    },
    {
      title: 'Eight increases worked flat',
      inputs: { start: 64, target: 72, shape: 'flat' },
      outputs: { instructions: 'k4, m1, (k8, m1) 7 times, k4', result: 72 },
    },
    {
      title: 'Seven increases over 50 stitches',
      inputs: { start: 50, target: 57 },
      outputs: { instructions: '(k7, m1) 3 times, k8, m1, (k7, m1) 3 times', spacing: '7 or 8' },
    },
    {
      title: 'Decreasing for a hat crown',
      inputs: { start: 96, target: 84 },
      outputs: { instructions: '(k6, k2tog) 12 times', action: 'Decrease' },
    },
    {
      title: 'Crochet increases with edge stitches',
      inputs: { start: 44, target: 52, shape: 'flat', craft: 'crochet', edge: 2 },
      outputs: { instructions: 'sc 4, inc, (sc 4, inc) 7 times, sc 4' },
    },
    {
      title: 'Doubling with kfb',
      inputs: { start: 20, target: 40, increase: 'into' },
      outputs: { instructions: '(kfb) 20 times', spacing: '0' },
    },
    {
      title: 'Grouped gaps for a shorter line',
      inputs: { start: 100, target: 112, order: 'grouped' },
      outputs: { instructions: '(k9, m1) 4 times, (k8, m1) 8 times' },
    },
  ],
  refusals: [
    { inputs: { start: 50, target: 50 }, message: 'the same' },
    { inputs: { start: 50, target: 20 }, message: 'halve' },
    { inputs: { start: 10, target: 25, craft: 'crochet' }, message: 'double' },
    { inputs: { start: 1000, target: 1300 }, message: 'at most 200' },
  ],
});
