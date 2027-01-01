import { check, defineFormula, f, plural, refuse } from 'formulast';
import { currencyInput } from 'formulast/lib/money';
import { clip, evaluateSheet, show, type Val } from './sheet';

const text = (label: string) => f.optional(f.text({ label }));
const number = (label: string, help?: string) => f.optional(f.number({ label, help }));

export default defineFormula({
  title: 'Calculation notepad',
  summary:
    'Works through a page of calculations line by line, with variables, percentages, and totals.',
  about:
    'Type one calculation per line. Name values with rate = $85, label lines with Rent: 1,450, and add notes after //. Amounts such as $1,200, 40 EUR, and 2.5k work. Inside a function, commas separate arguments, as in max(1,200), unless a currency sign, decimals, or spaced commas show otherwise, as in sum(1,200, 800). Use 15% of 80, 200 + 10%, 20% off 80, 30 as % of 120, 60 as % off 80, 50 to 75 as %, or 20 is 10% of what. 12% / 12 stays a percentage. 10% * 200 is 20, but after + or - it scales the rate, so 100 + 10% * 2 is 120. Lines add up into a running total. A blank line or a # heading starts a new section. total (or subtotal) is the current section, avg its average, grandtotal every section, prev the last result, and #3 or line3 the result of line 3. A line that builds on total replaces the section total. Variables and bare percentages stay out of totals. Use one currency per sheet.',
  tags: [
    'calculator with notes',
    'notepad calculator',
    'running total',
    'add up a list of numbers',
    'how to calculate with variables',
    'scratchpad',
    'subtotal',
    'percentage calculator',
    'budget worksheet',
  ],
  equation:
    'a + p% = a × (1 + p/100)\np% off a = a × (1 − p/100)\na as % of b = a ÷ b\na as % off b = (b − a) ÷ b\na to b as % = (b − a) ÷ |a|',
  inputs: {
    notes: f.code({
      label: 'Calculations',
      syntax: 'text',
      maxLength: 6000,
      help: 'One per line. Try rate = $85, Design: 12 * rate, total + 8%, 20% off 60, or 30 as % of 120. # starts a section and // a comment.',
    }),
    style: f.choice({
      label: 'Show numbers as',
      options: { auto: 'As typed', money: 'All money', plain: 'Plain numbers' },
      default: 'auto',
    }),
    currency: {
      spec: { ...currencyInput().spec, advanced: false, when: { style: 'money' } },
    } as ReturnType<typeof currencyInput>,
    places: f.optional(
      f.integer({
        label: 'Decimal places',
        min: 0,
        max: 10,
        advanced: true,
        help: 'Leave empty to choose automatically.',
      }),
    ),
    countVariables: f.boolean({
      label: 'Count variables in totals',
      default: false,
      advanced: true,
    }),
    strict: f.boolean({
      label: 'Stop at the first mistake',
      default: false,
      advanced: true,
      help: 'Otherwise a faulty line is marked and the rest still runs.',
    }),
    angles: f.choice({
      label: 'Angles',
      options: { radians: 'Radians', degrees: 'Degrees' },
      default: 'radians',
      advanced: true,
    }),
  },
  outputs: {
    result: f.text({ label: 'Total' }),
    value: f.number({
      label: 'Total as a number',
      help: 'The sum of every section, or the last result when nothing was added up. Percentages are fractions.',
    }),
    last: text('Last result'),
    counted: f.integer({ label: 'Lines counted' }),
    problems: text('Problems'),
    lines: f.table({
      label: 'Lines',
      columns: {
        line: f.integer({ label: 'Line' }),
        kind: f.choice({
          label: 'Kind',
          options: {
            heading: 'Heading',
            item: 'Item',
            variable: 'Variable',
            subtotal: 'Subtotal',
            aside: 'Not counted',
            error: 'Error',
          },
        }),
        label: text('Label'),
        expression: f.text({ label: 'Expression' }),
        result: text('Result'),
        value: number('Value'),
        running: number('Running total'),
        error: text('Error'),
      },
    }),
    sections: f.table({
      label: 'Section totals',
      columns: {
        section: f.text({ label: 'Section' }),
        result: f.text({ label: 'Total' }),
        value: f.number({ label: 'Value' }),
        items: f.integer({ label: 'Lines' }),
      },
    }),
    variables: f.table({
      label: 'Variables',
      columns: {
        name: f.text({ label: 'Name' }),
        result: f.text({ label: 'Value' }),
        value: f.number({ label: 'Number' }),
        line: f.integer({ label: 'Set on line' }),
        uses: f.integer({ label: 'Uses' }),
      },
    }),
    sheet: f.code({ label: 'Sheet with results', syntax: 'text', maxLength: 40000 }),
    lead: f.hidden(f.text({ label: 'What the total is' })),
    runningText: f.hidden(f.json({ label: 'Running totals as text', shape: 'array' })),
    currencyCode: f.hidden(text('Currency')),
  },
  compute: ({ notes, style, currency, places, countVariables, strict, angles }) => {
    const r = evaluateSheet(notes, { countVariables, strict, degrees: angles === 'degrees' });
    const bad = r.rows.filter((x) => x.error);
    if (!r.last) {
      if (bad.length) refuse(`Line ${bad[0].line}: ${bad[0].error}`, 'notes');
      refuse('Add at least one calculation, such as 12 * 4.', 'notes');
    }
    const last = r.last ?? r.grand;
    const code = style === 'money' ? currency : (r.currency ?? 'USD');
    const fmt = (x: Val) =>
      show(
        style === 'auto' || x.k === 'percent'
          ? x
          : { v: x.v, k: style === 'money' ? 'money' : 'number' },
        code,
        places,
      );
    check(Number.isFinite(r.grand.v), 'The total is too large.', 'notes');
    const head = r.count ? r.grand : last;
    const lines = r.rows.map((x) => ({
      line: x.line,
      kind: x.kind,
      label: x.label,
      expression: x.text,
      result: x.val ? fmt(x.val) : null,
      value: x.val ? x.val.v : null,
      running: x.running ? x.running.v : null,
      error: x.error,
    }));

    // The original text with results aligned on the right.
    const byLine = new Map(lines.map((l: any) => [l.line, l]));
    const src = notes.replace(/\s+$/, '').split(/\r?\n/);
    const left = (t: string) => clip(t.trimEnd(), 60);
    const width = Math.min(60, Math.max(0, ...lines.map((l: any) => left(src[l.line - 1]).length)));
    const sheet = src
      .slice(0, 600)
      .map((t, i) => {
        const l = byLine.get(i + 1);
        if (!l || l.kind === 'heading') return left(t);
        return `${left(t).padEnd(width)}  ${l.error ? `! ${l.error}` : `= ${l.result}`}`;
      })
      .join('\n');

    return {
      result: fmt(head),
      value: head.v,
      last: r.count ? fmt(last) : null,
      counted: r.count,
      problems: bad.length
        ? `${plural(bad.length, 'line')} skipped. Line ${bad[0].line}: ${bad[0].error}`
        : null,
      lines,
      sections: r.parts.map((p) => ({
        section: p.title,
        result: fmt(p.total),
        value: p.total.v,
        items: p.items,
      })),
      variables: r.vars.map((v) => ({
        name: v.name,
        result: fmt(v),
        value: v.v,
        line: v.line,
        uses: v.uses,
      })),
      sheet: sheet.length > 40000 ? `${sheet.slice(0, 39990)}\n…` : sheet,
      lead: r.count ? (r.parts.length > 1 ? 'Grand total' : 'Total') : 'Last result',
      runningText: r.rows.map((x) => (x.running ? fmt(x.running) : null)),
      currencyCode: style === 'money' ? currency : style === 'auto' ? r.currency : null,
    };
  },
  checks: {
    'Sections add up to the total': (o) =>
      !o.counted ||
      Math.abs(o.sections.reduce((t, s) => t + s.value, 0) - o.value) <=
        1e-9 * Math.max(1, ...o.sections.map((s) => Math.abs(s.value))),
    'Every line has a result or a reason': (o) =>
      o.lines.every((l: any) => l.kind === 'heading' || (l.value === null) !== (l.error === null)),
    'One running total per line': (o) => (o.runningText as unknown[]).length === o.lines.length,
  },
  probes: [
    {
      notes: Array.from(
        { length: 150 },
        (_, i) => `v${i} = ${i ? `v${i - 1} + ` : ''}1.5% of (20 + 3)`,
      ).join('\n'),
    },
    { notes: Array.from({ length: 100 }, () => 'fact(20) / fact(19) + 10% - 5% + 2%').join('\n') },
    { notes: `${'1+'.repeat(140)}1\n`.repeat(20) },
    { notes: `${'(('.repeat(140)}\n2` },
    { notes: '1e308\n1e308\n-1e308\n1e308 * 10' },
    { notes: `${'1%+'.repeat(90)}1%\n`.repeat(21) },
    { notes: `${'if(1,2,$3)+'.repeat(25)}1\n`.repeat(21) },
    { notes: `${'$('.repeat(14)}1${')'.repeat(14)}\n`.repeat(100) },
    { notes: `${'(1)'.repeat(90)}\n`.repeat(21) },
  ],
  refusals: [{ inputs: { notes: 'price * 2' }, message: 'no value yet' }],
  examples: [
    {
      title: 'Project quote',
      inputs: {
        notes:
          '# Website redesign\nrate = $85 // per hour\nDesign: 12 * rate\nBuild: 30 * rate\nStock photos: 4 x $60\nWith tax: total + 8%',
      },
      outputs: {
        result: '$4,114.80',
        value: 4114.8,
        counted: 3,
        variables: [{ name: 'rate', value: 85, uses: 2 }],
      },
    },
    {
      title: 'Monthly budget in sections',
      inputs: {
        notes:
          '# Home\nRent: $1,450\nUtilities: $120\nInternet: $64.50\n\n# Living\nGroceries: $400\nTransit: 2 * $85.25',
      },
      outputs: { value: 2205, sections: [{ value: 1634.5 }, { value: 570.5 }] },
    },
    {
      title: 'Percentage questions',
      inputs: {
        notes:
          'Share: 45 as % of 180\nGrowth: 120 to 150 as %\nSale: 25% off 120\nMarkup: 15% on 200',
      },
      outputs: {
        value: 320,
        lines: [{ result: '25%' }, { result: '25%' }, { value: 90 }, { value: 230 }],
      },
    },
    {
      title: 'Everything in euros',
      inputs: { notes: '2.5k * 12\n3% of 1.2M', style: 'money', currency: 'EUR' },
      outputs: { result: '€66,000.00', value: 66000 },
    },
    {
      title: 'Referring to earlier lines',
      inputs: { notes: '10\nprev * 2\n#1 / 2', style: 'plain', places: 2 },
      outputs: { result: '35.00', value: 35 },
    },
    {
      title: 'Only variables',
      inputs: { notes: 'width = 4.2\ndepth = 3.5\narea = width * depth\narea += 1.3' },
      outputs: { value: 16, counted: 0, last: null },
    },
    {
      title: 'A mistake on one line',
      inputs: { notes: 'Coffee: 4.50\nLunch: 12 *\nBus: 2.75' },
      outputs: { value: 7.25, lines: [{ value: 4.5 }, { kind: 'error' }, { running: 7.25 }] },
    },
  ],
});
