import { check, dayNumber, defineFormula, f, fromDayNumber, steps, sum } from 'formulast';
import { clean, currencyInput, inCurrency } from 'formulast/lib/money';

const MAX = 1e12;
const money = (label: string, help?: string) => f.money({ label, help, follows: inCurrency() });

type Curve = (g: number) => number;

/** Present value at log growth g = ln(1 + r), measured at the first or last date so nothing overflows. */
function valueAt(t: number[], v: number[], g: number): number {
  const at = g >= 0 ? 0 : t[t.length - 1];
  let total = 0;
  for (let i = 0; i < t.length; i++) total += v[i] * Math.exp(-g * (t[i] - at));
  return total;
}

/** Value and slope at g, both measured at the date `ref` and scaled alike. */
function slopeAt(t: number[], v: number[], g: number, ref: number) {
  const at = g >= 0 ? 0 : t[t.length - 1];
  let value = 0;
  let slope = 0;
  let size = 0;
  for (let i = 0; i < t.length; i++) {
    const x = v[i] * Math.exp(-g * (t[i] - at));
    value += x;
    slope -= x * (t[i] - ref);
    size += Math.abs(x);
  }
  return { value, slope, size };
}

/** Illinois false position inside a bracket. */
function refine(f: Curve, a: number, fa: number, b: number, fb: number) {
  let side = 0;
  for (let i = 0; i < 120 && b - a > 1e-14; i++) {
    let c = (a * fb - b * fa) / (fb - fa);
    if (!(c > a && c < b)) c = (a + b) / 2;
    const fc = f(c);
    if (fc === 0) return c;
    if (fc < 0 === fb < 0) {
      b = c;
      fb = fc;
      if (side === -1) fa /= 2;
      side = -1;
    } else {
      a = c;
      fa = fc;
      if (side === 1) fb /= 2;
      side = 1;
    }
  }
  return (a + b) / 2;
}

/** Rates between -99.99% and 1,000,000% a year at which the flows break even. */
function rates(t: number[], v: number[]): number[] {
  const lo = Math.log(1e-4);
  const hi = Math.log(10001);
  const n = t.length > 100 ? 160 : 300;
  const value: Curve = (g) => valueAt(t, v, g);
  let turns = 0;
  for (let i = 1; i < v.length; i++) if (v[i] < 0 !== v[i - 1] < 0) turns++;
  const several = turns > 1;
  const ref = t[t.length - 1] / 2;
  const slope: Curve = (g) => slopeAt(t, v, g, ref).slope;
  const out: number[] = [];
  const add = (g: number) => out.push(Math.expm1(g));
  let a = lo;
  let fa = value(a);
  let sa = several ? slope(a) : 0;
  for (let i = 1; i <= n && out.length < 6; i++) {
    const b = lo + ((hi - lo) * i) / n;
    let fb: number;
    let sb = 0;
    if (several) ({ value: fb, slope: sb } = slopeAt(t, v, b, ref));
    else fb = value(b);
    if (fa === 0) add(a);
    else if (fb !== 0 && fa < 0 !== fb < 0) add(refine(value, a, fa, b, fb));
    // The curve heads toward zero and turns back inside this step, which can hide two roots.
    else if (
      several &&
      fb !== 0 &&
      sa !== 0 &&
      sa < 0 !== fa < 0 &&
      (sb === 0 || sb < 0 === fb < 0)
    ) {
      const m = sb === 0 ? b : refine(slope, a, sa, b, sb);
      const mid = slopeAt(t, v, m, ref);
      if (Math.abs(mid.value) <= 1e-13 * mid.size) add(m);
      else if (mid.value < 0 !== fa < 0) {
        add(refine(value, a, fa, m, mid.value));
        add(refine(value, m, mid.value, b, fb));
      }
    }
    a = b;
    fa = fb;
    sa = sb;
  }
  return out;
}

const pct = (r: number) => `${(r * 100).toFixed(2)}%`;

export default defineFormula({
  title: 'Irregular return (XIRR)',
  summary:
    'Finds the annualized return and net present value of cash flows that fall on irregular dates.',
  about:
    'Use XIRR when money goes in and comes out on uneven dates, as with a brokerage account, a fund, or a property. Enter deposits as negative amounts and withdrawals as positive ones, and add what the holding is worth today as a final positive flow. Rows can be in any order. Time is counted in actual days over a 365-day year, the convention spreadsheets use for XIRR and XNPV, and present value is measured at the earliest date. If flows change direction more than once, several rates can break even. The one nearest 10% is shown and the others are listed. Rates from −99.99% to 1,000,000% a year are searched. Annualizing a span of a few weeks exaggerates small gains.',
  tags: [
    'xirr',
    'xnpv',
    'money-weighted return',
    'irr',
    'annualized return',
    'cash flow',
    'npv',
    'dollar-weighted return',
    'what is my annual return',
  ],
  equation: 'XNPV = Σ CFᵢ ÷ (1 + r)^((dᵢ − d₀) ÷ 365)\nXIRR = the r that makes XNPV zero',
  sources: [
    {
      title: 'Microsoft Support, XIRR function',
      url: 'https://support.microsoft.com/en-us/office/xirr-function-de1242ec-6477-445b-b11b-a303ad9adc9d',
    },
    {
      title: 'Microsoft Support, XNPV function',
      url: 'https://support.microsoft.com/en-us/office/xnpv-function-1b42bbf6-370f-4532-a0eb-d67c16b664b7',
    },
  ],
  caution:
    'An estimate for education and planning. Past returns do not predict future ones, and this is not investment advice.',
  inputs: {
    flows: f.table({
      label: 'Cash flows',
      help: 'Negative for money paid in, positive for money received. End with the current value.',
      min: 2,
      max: 300,
      columns: {
        date: f.date({ label: 'Date' }),
        amount: f.money({ label: 'Amount', min: -MAX, max: MAX, follows: inCurrency() }),
      },
    }),
    discount: f.percent({
      label: 'Annual discount rate',
      help: 'Used for net present value.',
      min: -50,
      max: 100,
      default: 8,
    }),
    currency: currencyInput(),
  },
  outputs: {
    xirr: f.percent({ label: 'Annualized return (XIRR)', decimals: 2 }),
    xnpv: money('Net present value (XNPV)'),
    gain: money('Net gain'),
    invested: money('Total paid in'),
    received: money('Total received'),
    multiple: f.number({
      label: 'Money multiple',
      unit: '×',
      decimals: 2,
      help: 'Total received divided by total paid in.',
    }),
    days: f.integer({ label: 'Days covered' }),
    note: f.optional(f.text({ label: 'Note' })),
    others: f.list({
      label: 'Other break-even rates',
      of: f.percent({ label: 'Rate', decimals: 2 }),
    }),
    profile: f.hidden(
      f.table({
        label: 'XNPV across discount rates',
        columns: {
          rate: f.percent({ label: 'Discount rate', decimals: 1 }),
          value: money('XNPV'),
        },
      }),
    ),
    schedule: f.table({
      label: 'Discounted cash flows',
      max: 300,
      columns: {
        date: f.date({ label: 'Date' }),
        amount: money('Amount'),
        present: money('Present value'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'profile',
    x: 'rate',
    y: ['value'],
    title: 'XNPV across discount rates',
    lines: [{ x: 'xirr', label: 'XIRR' }],
  },
  compute: ({ flows, discount }) => {
    const byDay = new Map<number, number>();
    const gross = new Map<number, number>();
    let invested = 0;
    let received = 0;
    for (const { date, amount } of flows) {
      const d = dayNumber(date);
      byDay.set(d, (byDay.get(d) ?? 0) + amount);
      gross.set(d, (gross.get(d) ?? 0) + Math.abs(amount));
      if (amount < 0) invested -= amount;
      else received += amount;
    }
    check(
      invested > 0 && received > 0,
      'Include at least one negative and one positive cash flow.',
      'flows',
    );
    const all = [...byDay.keys()].sort((a, b) => a - b);
    // Flows that cancel on one day can leave a rounding residue, which far-off rates would magnify.
    for (const d of all) if (Math.abs(byDay.get(d)!) <= 1e-12 * gross.get(d)!) byDay.set(d, 0);
    const first = all[0];
    const days = all[all.length - 1] - first;
    check(days > 0, 'Enter cash flows on at least two different dates.', 'flows');
    check(days <= 36525, 'Keep the cash flows within 100 years of each other.', 'flows');
    const scale = Math.max(invested, received);
    const live = all.filter((d) => byDay.get(d) !== 0);
    const t0 = live.length ? live[0] : first;
    const t = live.map((d) => (d - t0) / 365);
    const v = live.map((d) => byDay.get(d)! / scale);
    const found = v.some((x) => x < 0) && v.some((x) => x > 0) ? rates(t, v) : [];
    check(
      found.length > 0,
      'No annual rate between −99.99% and 1,000,000% makes these cash flows break even.',
      'flows',
    );
    const r = found.reduce((a, b) => (Math.abs(b - 0.1) < Math.abs(a - 0.1) ? b : a));
    const others = found.filter((x) => x !== r);

    const years = all.map((d) => (d - first) / 365);
    const amounts = all.map((d) => byDay.get(d)!);
    const g = Math.log1p(discount / 100);
    const schedule = all.map((d, i) => ({
      date: fromDayNumber(d),
      amount: amounts[i],
      present: amounts[i] * Math.exp(-g * years[i]),
    }));

    const width = Math.max(0.1, Math.abs(r) * 0.5);
    const lo = Math.max(-0.9, Math.min(0, r - width));
    const hi = Math.max(r + width, 0.1);
    const profile = steps(Math.min(lo, r), hi, 41)
      .map((x) => {
        const k = Math.log1p(x);
        let total = 0;
        for (let i = 0; i < years.length; i++) total += amounts[i] * Math.exp(-k * years[i]);
        return { rate: x * 100, value: total };
      })
      .filter((p) => Math.abs(p.value) < 1e100);

    const notes: string[] = [];
    if (others.length)
      notes.push(
        `More than one rate breaks even (also ${others.map(pct).join(', ')}). Judge these flows by net present value.`,
      );
    if (days < 90) notes.push('Annualizing fewer than 90 days magnifies small gains and losses.');
    return {
      xirr: r * 100,
      xnpv: clean(sum(schedule.map((s) => s.present)), scale),
      gain: received - invested,
      invested,
      received,
      multiple: received / invested,
      days,
      note: notes.length ? notes.join(' ') : null,
      others: others.map((x) => x * 100),
      profile,
      schedule,
    };
  },
  examples: [
    {
      title: 'Spreadsheet XIRR and XNPV example',
      inputs: {
        flows: [
          { date: '2008-01-01', amount: -10000 },
          { date: '2008-03-01', amount: 2750 },
          { date: '2008-10-30', amount: 4250 },
          { date: '2009-02-15', amount: 3250 },
          { date: '2009-04-01', amount: 2750 },
        ],
        discount: 9,
      },
      outputs: { xirr: 37.3362535, xnpv: 2086.647602, gain: 3000, multiple: 1.3, days: 456 },
    },
    {
      title: 'Brokerage account with deposits',
      inputs: {
        flows: [
          { date: '2024-02-10', amount: -5000 },
          { date: '2024-08-01', amount: -2500 },
          { date: '2025-03-15', amount: -3000 },
          { date: '2026-01-20', amount: 1200 },
          { date: '2026-12-31', amount: 11500 },
        ],
        discount: 7,
      },
      outputs: { xirr: 8.3160783, xnpv: 302.083697, invested: 10500, received: 12700 },
    },
    {
      title: 'A loss, entered out of order',
      inputs: {
        flows: [
          { date: '2026-12-31', amount: 12000 },
          { date: '2023-06-30', amount: -20000 },
          { date: '2025-06-30', amount: 4000 },
        ],
        discount: 5,
        currency: 'EUR',
      },
      outputs: { xirr: -6.8480678, xnpv: -6259.516994, gain: -4000, multiple: 0.8 },
    },
    {
      title: 'Two break-even rates',
      inputs: {
        flows: [
          { date: '2025-01-01', amount: -1000 },
          { date: '2026-01-01', amount: 2300 },
          { date: '2027-01-01', amount: -1320 },
        ],
      },
      outputs: { xirr: 10, others: [20] },
      tolerance: 1e-6,
    },
  ],
  refusals: [
    {
      inputs: {
        flows: [
          { date: '2026-01-01', amount: 100 },
          { date: '2027-01-01', amount: 200 },
        ],
      },
      message: 'negative',
    },
    {
      inputs: {
        flows: [
          { date: '2026-01-01', amount: -100 },
          { date: '2026-01-01', amount: 200 },
        ],
      },
      message: 'two different dates',
    },
  ],
  probes: [
    {
      flows: Array.from({ length: 300 }, (_, i) => ({
        date: fromDayNumber(10000 + i * 100),
        amount: i % 2 ? 150 : -100,
      })),
      discount: -50,
    },
  ],
});
