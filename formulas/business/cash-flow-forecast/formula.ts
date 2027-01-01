import {
  addMonths,
  check,
  dayNumber,
  defineFormula,
  f,
  formatNumber,
  fromDayNumber,
  MONTHS,
  parseDate,
  plural,
  round,
  sum,
} from 'formulast';
import { writeCsv } from 'formulast/lib/csv';
import { currencyInput, inCurrency } from 'formulast/lib/money';

const REPEATS = {
  once: 'Once',
  weekly: 'Weekly',
  biweekly: 'Every 2 weeks',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};
type Repeat = keyof typeof REPEATS;
const MONTH_STEP: Partial<Record<Repeat, number>> = { monthly: 1, quarterly: 3, yearly: 12 };

const money = (label: string, help?: string) => f.money({ label, help, follows: inCurrency() });
const amount = (label: string, o: { default?: number; min?: number; help?: string } = {}) =>
  f.money({ label, min: 0, max: 1e11, ...o, follows: inCurrency() });
const cents = (v: number) => Math.round(round(v, 2) * 100);
const per = { horizon: { months: { unit: 'months' } } };

const flows = (label: string) =>
  f.table({
    label,
    max: 40,
    default: [],
    columns: {
      name: f.text({ label: 'Item', maxLength: 50 }),
      amount: amount('Amount'),
      repeats: f.choice({ label: 'Repeats', options: REPEATS, default: 'monthly' }),
      date: f.date({ label: 'First date' }),
    },
  });

const row = (name: string, amt: number, repeats: Repeat, date: string) => ({
  name,
  amount: amt,
  repeats,
  date,
});

function inRange(d: string, field: string) {
  check(d >= '1900-01-01' && d <= '2199-12-31', 'Use dates between 1900 and 2199.', field);
}

/** Day numbers of a flow in [from, to). */
function dates(anchor: string, rep: Repeat, from: number, to: number, start: string): number[] {
  const a = dayNumber(anchor);
  const out: number[] = [];
  if (rep === 'once') return a >= from && a < to ? [a] : out;
  const step = MONTH_STEP[rep];
  if (!step) {
    const gap = rep === 'weekly' ? 7 : 14;
    for (let d = a + Math.max(0, Math.ceil((from - a) / gap)) * gap; d < to; d += gap) out.push(d);
    return out;
  }
  const x = parseDate(anchor);
  const y = parseDate(start);
  const behind = (y.year - x.year) * 12 + y.month - x.month;
  for (let k = Math.max(0, Math.floor(behind / step) - 1); ; k++) {
    const d = dayNumber(addMonths(anchor, k * step));
    if (d >= to) return out;
    if (d >= from) out.push(d);
  }
}

/** Keeps spreadsheet programs from running a name as a formula. */
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

export default defineFormula({
  title: 'Cash flow forecast',
  summary:
    'Builds a 13-week or 12-month cash forecast from itemized receipts and payments, with the low point and runway.',
  about:
    'A direct cash forecast: list money on the date it actually reaches or leaves the bank, so enter customer receipts on their expected payment date. Periods start on the chosen date; start on the 1st for calendar months. Repeating items may have a first date in the past, and only payments inside the forecast count. Outflows appear as negative amounts in the grid. Runway is the number of full periods before closing cash first drops below zero. If cash lasts the whole forecast but is falling, runway extends it at the average net burn. Growth compounds monthly on repeating items from the first period. Dips within a period are not visible.',
  tags: [
    '13 week cash flow',
    'cash forecast',
    'cash flow projection',
    'runway',
    'liquidity',
    'working capital',
    'when will we run out of cash',
    'how much cash will we have',
    'treasury',
  ],
  equation:
    'closing cash = opening cash + inflows − outflows\nfunding gap = max(0, reserve − minimum cash)\nrunway beyond the forecast = periods + closing cash ÷ average net burn',
  inputs: {
    cash: amount('Opening cash', { min: -1e11 }),
    start: f.date({ label: 'Forecast starts' }),
    horizon: f.choice({
      label: 'Horizon',
      options: { weeks: '13 weeks', months: '12 months' },
      default: 'weeks',
    }),
    reserve: amount('Cash reserve to hold', {
      default: 0,
      help: 'The least cash you want on hand. Periods closing below it are flagged.',
    }),
    inflows: flows('Inflows'),
    outflows: flows('Outflows'),
    inflowGrowth: f.percent({
      label: 'Inflow growth per month',
      min: -20,
      max: 20,
      step: 0.5,
      default: 0,
      advanced: true,
    }),
    outflowGrowth: f.percent({
      label: 'Outflow growth per month',
      min: -20,
      max: 20,
      step: 0.5,
      default: 0,
      advanced: true,
    }),
    currency: currencyInput(),
  },
  outputs: {
    closing: money('Closing cash'),
    minimum: money('Minimum cash', 'Lowest closing balance of any period.'),
    minimumOn: f.date({ label: 'Minimum in period starting' }),
    runwayText: f.text({ label: 'Runway' }),
    runway: f.hidden(
      f.optional(f.number({ label: 'Runway length', unit: 'weeks', decimals: 1, follows: per })),
    ),
    gap: money('Funding gap to hold reserve'),
    firstBelow: f.optional(f.date({ label: 'First period below reserve' })),
    totalIn: money('Total inflows'),
    totalOut: money('Total outflows'),
    net: money('Net cash flow'),
    averageNet: money('Average net flow per period'),
    grid: f.grid({
      label: 'Forecast',
      labels: true,
      of: f.money({ label: 'Amount', decimals: 0, follows: inCurrency() }),
    }),
    periods: f.table({
      label: 'Period summary',
      columns: {
        begins: f.date({ label: 'Period starting' }),
        opening: money('Opening'),
        inflow: money('Inflows'),
        outflow: money('Outflows'),
        change: money('Net'),
        end: money('Closing cash'),
      },
    }),
    // The grid has its own download; this copy is for agents.
    csv: f.hidden(f.code({ label: 'Forecast CSV', syntax: 'csv', maxLength: 50000 })),
  },
  chart: {
    type: 'line',
    table: 'periods',
    x: 'begins',
    y: ['end'],
    title: 'Closing cash by period',
    lines: [{ y: 'reserve', label: 'Reserve' }],
  },
  compute: (i) => {
    inRange(i.start, 'start');
    check(
      i.inflows.length + i.outflows.length > 0,
      'Add at least one inflow or outflow.',
      'inflows',
    );
    const weekly = i.horizon === 'weeks';
    const n = weekly ? 13 : 12;
    const s = dayNumber(i.start);
    const edges = Array.from({ length: n + 1 }, (_, k) =>
      weekly ? s + 7 * k : dayNumber(addMonths(i.start, k)),
    );
    const begins = edges.slice(0, n).map(fromDayNumber);
    const seen = new Set<string>();

    const lay = (rows: typeof i.inflows, field: string, growth: number) => {
      const total = new Array<number>(n).fill(0);
      const lines = rows.map((r, k) => {
        const name = r.name.trim();
        check(name, `Give row ${k + 1} a name.`, field);
        check(
          !seen.has(name.toLowerCase()),
          `"${name}" is listed twice. Give each item its own name.`,
          field,
        );
        seen.add(name.toLowerCase());
        inRange(r.date, field);
        const cells = new Array<number>(n).fill(0);
        let p = 0;
        for (const d of dates(r.date, r.repeats, s, edges[n], i.start)) {
          while (d >= edges[p + 1]) p++;
          const g =
            growth && r.repeats !== 'once' ? (1 + growth / 100) ** (weekly ? (p * 12) / 52 : p) : 1;
          const c = cents(r.amount * g);
          cells[p] += c;
          total[p] += c;
        }
        return { name, cells };
      });
      return { lines, total };
    };
    const inn = lay(i.inflows, 'inflows', i.inflowGrowth);
    const out = lay(i.outflows, 'outflows', i.outflowGrowth);

    const open0 = cents(i.cash);
    const floor = cents(i.reserve);
    let bal = open0;
    let low = Infinity;
    let lowAt = 0;
    let dry = -1;
    let below = -1;
    const opens: number[] = [];
    const nets: number[] = [];
    const ends: number[] = [];
    for (let k = 0; k < n; k++) {
      opens.push(bal);
      nets.push(inn.total[k] - out.total[k]);
      bal += nets[k];
      ends.push(bal);
      if (bal < low) [low, lowAt] = [bal, k];
      if (bal < 0 && dry < 0) dry = k;
      if (bal < floor && below < 0) below = k;
    }
    const tin = sum(inn.total);
    const tout = sum(out.total);
    const net = tin - tout;
    const unit = weekly ? 'week' : 'month';
    const runway = dry >= 0 ? dry : net < 0 ? n + bal / (-net / n) : null;
    const runwayText =
      dry >= 0
        ? `${plural(dry, `full ${unit}`)} before cash runs out`
        : runway !== null
          ? `About ${formatNumber(runway, { decimals: 1 })} ${unit}s at the average burn`
          : 'Cash is not running down';

    const $ = (c: number) => c / 100 + 0;
    const flowRow = (cells: number[], sign = 1) => [
      ...cells.map((c) => $(sign * c)),
      $(sign * sum(cells)),
    ];
    const labels = [
      'Opening cash',
      ...inn.lines.map((l) => l.name),
      'Total inflows',
      ...out.lines.map((l) => l.name),
      'Total outflows',
      'Net cash flow',
      'Closing cash',
    ];
    const rows: number[][] = [
      [...opens.map($), $(open0)],
      ...inn.lines.map((l) => flowRow(l.cells)),
      flowRow(inn.total),
      ...out.lines.map((l) => flowRow(l.cells, -1)),
      flowRow(out.total, -1),
      flowRow(nets),
      [...ends.map($), $(bal)],
    ];
    const columns = begins.map((d) => {
      const { year, month, day } = parseDate(d);
      const m = MONTHS[month - 1].slice(0, 3);
      return !weekly && day === 1 ? `${m} ${year}` : `${m} ${day}`;
    });

    return {
      closing: $(bal),
      minimum: $(low),
      minimumOn: begins[lowAt],
      runwayText,
      runway,
      gap: $(Math.max(0, floor - low)),
      firstBelow: below < 0 ? null : begins[below],
      totalIn: $(tin),
      totalOut: $(tout),
      net: $(net),
      averageNet: $(net) / n,
      grid: { columns: [...columns, 'Total'], labels, rows },
      periods: begins.map((b, k) => ({
        begins: b,
        opening: $(opens[k]),
        inflow: $(inn.total[k]),
        outflow: $(out.total[k]),
        change: $(nets[k]),
        end: $(ends[k]),
      })),
      csv: writeCsv([
        [`Item (${i.currency})`, ...begins, 'Total'],
        ...rows.map((r, k) => [safe(labels[k]), ...r]),
      ]),
    };
  },
  checks: {
    'Cash rolls forward': (o, i) =>
      Math.abs(cents(i.cash) / 100 + o.totalIn - o.totalOut - o.closing) < 0.05 &&
      o.periods.every((p) => p.end >= o.minimum),
  },
  probes: [
    {
      horizon: 'months',
      inflowGrowth: 5,
      outflowGrowth: -5,
      inflows: Array.from({ length: 40 }, (_, k) => row(`In ${k}`, 1000, 'weekly', '1950-01-01')),
      outflows: Array.from({ length: 40 }, (_, k) => row(`Out ${k}`, 900, 'monthly', '1950-01-31')),
    },
  ],
  examples: [
    {
      title: '13 weeks for a small agency',
      inputs: {
        cash: 85000,
        start: '2027-03-01',
        reserve: 25000,
        inflows: [
          row('Card sales', 9000, 'weekly', '2027-03-05'),
          row('Retainers', 42000, 'monthly', '2027-03-15'),
          row('Project milestone', 18000, 'once', '2027-04-20'),
        ],
        outflows: [
          row('Payroll', 21000, 'biweekly', '2027-03-12'),
          row('Rent', 7500, 'monthly', '2027-03-01'),
          row('Suppliers', 6500, 'weekly', '2027-03-03'),
          row('Equipment', 45000, 'once', '2027-03-26'),
          row('Estimated tax', 12000, 'quarterly', '2027-04-30'),
        ],
      },
      outputs: {
        closing: 56000,
        minimum: 19000,
        minimumOn: '2027-04-05',
        totalIn: 261000,
        totalOut: 290000,
        net: -29000,
        runway: 38.10345,
        gap: 6000,
        firstBelow: '2027-04-05',
      },
    },
    {
      title: '12 months for a startup',
      inputs: {
        cash: 400000,
        start: '2027-01-01',
        horizon: 'months',
        inflows: [
          row('Subscriptions', 22000, 'monthly', '2027-01-10'),
          row('Grant', 50000, 'once', '2027-06-01'),
        ],
        outflows: [
          row('Team and hosting', 55000, 'monthly', '2027-01-25'),
          row('Contractors', 15000, 'quarterly', '2027-03-31'),
        ],
      },
      outputs: {
        closing: -6000,
        minimum: -6000,
        totalIn: 314000,
        runway: 11,
        runwayText: '11 full months before cash runs out',
      },
    },
    {
      title: 'Steady burn beyond the year',
      inputs: {
        cash: 100000,
        start: '2027-01-01',
        horizon: 'months',
        currency: 'GBP',
        inflows: [row('Sales', 10000, 'monthly', '2027-01-05')],
        outflows: [row('Costs', 15000, 'monthly', '2027-01-05')],
      },
      outputs: { closing: 40000, runway: 20, averageNet: -5000 },
    },
    {
      title: 'Growing revenue',
      inputs: {
        cash: 200000,
        start: '2027-01-01',
        horizon: 'months',
        inflowGrowth: 5,
        outflowGrowth: 1,
        inflows: [row('Sales', 20000, 'monthly', '2027-01-01')],
        outflows: [row('Costs', 30000, 'monthly', '2027-01-01')],
      },
      outputs: { closing: 137867.45, minimum: 137130.71, minimumOn: '2027-11-01' },
      tolerance: 0.05,
    },
    {
      title: 'Cash is growing',
      inputs: {
        cash: 20000,
        start: '2027-07-05',
        inflows: [row('Sales', 5000, 'weekly', '2027-07-09')],
        outflows: [row('Costs', 3000, 'weekly', '2027-07-07')],
      },
      outputs: { closing: 46000, minimum: 22000, runway: null },
    },
  ],
  refusals: [{ inputs: { cash: 100, start: '2027-01-01' }, message: 'at least one' }],
});
