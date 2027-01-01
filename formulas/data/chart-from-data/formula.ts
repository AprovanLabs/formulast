import { check, dayNumber, defineFormula, f, median, readDay, refuse, sum } from 'formulast';
import { parseCsv } from 'formulast/lib/csv';
import {
  blank,
  clip,
  decimalComma,
  delimiterOf,
  fitRows,
  inRange,
  near,
  readNumber,
  svgOk,
  svgOutput,
  titleInput,
  trimmed,
} from '../_shared/w3-charts-svg';
import { draw } from './draw';
import { type Axis, type Kind, type Plot, xText } from './model';

const ROWS = 1000;
const POINTS = 800;
const SERIES = 8;
const KINDS = { bar: 'Bar', line: 'Line', scatter: 'Scatter', area: 'Area' };

const isDay = (t: string) => readDay(t) !== null;
const isMonth = (t: string) => /^\d{4}-\d{2}$/.test(t) && isDay(`${t}-01`);
const isYear = (v: unknown) =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1000 && v < 3000;

/** A code written in digits, such as a ZIP code or a long ID. Two digits such as 08 are
 * usually hours or months. */
const longId = (t: string) => /^\d{16,}$/.test(t);
const isCode = (t: string) => /^0\d{2,}$/.test(t) || longId(t);

const HEADINGS =
  /^(?:|x|id|name|label|item|month|quarter|week|day|date|period|time|season|term|category|group|type|segment|region|country|state|province|city|town|county|area|market|location|store|branch|office|team|department|dept|division|unit|product|brand|channel|source|company|customer|client|account|metric|measure|indicator|project|program|school|subject|class|grade|player|person|employee|sector|industry|line item)$/i;

const headingYear = (t: string) => (/^(?:19|20)\d\d$/.test(t) ? Number(t) : null);

const ONE_YEAR = /^(month|quarter|week|day|date|period|category|region|name)$/i;

/**
 * Whether the first row names the columns: 'text' when a word heads a column of numbers or
 * dates, 'years' when the headings are themselves years, as in "Month,2026,2027", and
 * 'maybe' when they could be years but are read as data.
 */
function headerOf(
  rows: string[][],
  w: number,
  comma: boolean,
  hw: number,
): 'text' | 'years' | 'maybe' | null {
  if (rows.length < 2) return null;
  const head = rows[0];
  const num = (t: string) => readNumber(t, comma);
  const typed = (t: string) => num(t) !== null || isDay(t) || isMonth(t);
  const sample = rows.slice(1, 21);
  const under = (j: number) => sample.map((r) => r[j] ?? '').filter((t) => !blank(t));
  for (let j = 0; j < w; j++) {
    const h = head[j] ?? '';
    if (blank(h) || typed(h)) continue;
    const below = under(j);
    const k = below.filter(typed).length;
    if (k && k * 2 >= below.length) return 'text';
  }
  const lead = head[0] ?? '';
  if (hw < 2 || typed(lead)) return null;
  const years: number[] = [];
  for (let j = 1; j < hw; j++) {
    const y = headingYear(head[j] ?? '');
    if (y === null) {
      const all = head.slice(1, hw);
      return all.length > 1 &&
        new Set(all).size === all.length &&
        all.every((t) => /^[12]\d{3}$/.test(t))
        ? 'maybe'
        : null;
    }
    years.push(y);
  }
  const known = HEADINGS.test(lead);
  const cells = years.flatMap((_, j) => under(j + 1));
  const below = cells.map(num).filter((v): v is number => v !== null);
  if (!below.length || below.length * 2 < cells.length) return null;
  // Data that itself sits among the years gives no reason to read the first row as headings.
  const apart = below.every((v) => v < 1900 || v > 2099);
  if (years.length === 1) {
    if (ONE_YEAR.test(lead) || (known && apart)) return 'years';
    return known ? 'maybe' : null;
  }
  const step = years[1] - years[0];
  const ordered = step !== 0 && years.every((y, j) => !j || (y - years[j - 1]) * step > 0);
  if (!ordered) return new Set(years).size === years.length ? 'maybe' : null;
  if (known) return 'years';
  const even = years.every((y, j) => !j || y - years[j - 1] === step);
  return even && (Math.abs(step) === 1 || (Math.abs(step) <= 10 && apart)) ? 'years' : 'maybe';
}

/**
 * Whether every row has one cell more than the header because rows carry unnamed labels,
 * as R writes them: `"mpg","cyl"` over `"Mazda",21,6`.
 */
function rowNamed(src: string, rows: string[][]): boolean {
  const w = rows[0].length;
  if (rows.length < 2 || !rows.slice(1).every((r) => r.length === w + 1)) return false;
  const body = rows.slice(1);
  if (!rows[0].every((c) => c !== '') || !body.every((r) => r[0] !== '' && r[w] !== ''))
    return false;
  const words = body.every((r) => readNumber(r[0]) === null);
  // R quotes the header and every row name, even a number.
  const lines = src.split(/\r\n?|\n/).filter((l) => l.trim());
  if (lines.length === rows.length && lines.every((l) => l[0] === '"')) return true;
  // Otherwise text labels count only when the extra cells can't be split numbers.
  return words && body.some((r) => !r.slice(2).some((c) => /^\d{3}(?:\.\d+)?$/.test(c)));
}

function find(cols: string[], want: string, field: string): number {
  const t = want.trim().toLowerCase();
  const i = cols.findIndex((c) => c.toLowerCase() === t);
  if (i >= 0) return i;
  if (/^\d+$/.test(t) && +t >= 1 && +t <= cols.length) return +t - 1;
  return refuse(
    `No column "${clip(want, 30)}". Columns are: ${clip(cols.slice(0, 12).join(', '), 200)}.`,
    field,
  );
}

/** Least-squares line and Pearson correlation. */
function regress(xs: number[], ys: number[]) {
  const k = xs.length;
  if (k < 2) return { slope: null, intercept: null, r: null };
  const [mx, my] = [sum(xs) / k, sum(ys) / k];
  let [sxx, syy, sxy] = [0, 0, 0];
  for (let i = 0; i < k; i++) {
    const [a, b] = [xs[i] - mx, ys[i] - my];
    sxx += a * a;
    syy += b * b;
    sxy += a * b;
  }
  if (xs.every((v) => v === xs[0]) || sxx === 0) return { slope: null, intercept: null, r: null };
  const slope = sxy / sxx;
  const flat = ys.every((v) => v === ys[0]) || syy === 0;
  return {
    slope,
    intercept: my - slope * mx,
    r: flat ? null : Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx) / Math.sqrt(syy))),
  };
}

const opt = (label: string, help?: string) => f.optional(f.text({ label, help, maxLength: 200 }));
const maybe = (label: string, decimals?: number) => f.optional(f.number({ label, decimals }));
const pct = (a: number, b: number) => (a > 0 ? (100 * (b - a)) / a : null);

const ANSCOMBE =
  'x,y\n10,8.04\n8,6.95\n13,7.58\n9,8.81\n11,8.33\n14,9.96\n6,7.24\n4,4.26\n12,10.84\n7,4.82\n5,5.68';

const many = (rows: number, cols: number) =>
  [`x,${Array.from({ length: cols }, (_, j) => `Series ${j + 1}`).join(',')}`]
    .concat(
      Array.from({ length: rows }, (_, i) =>
        [i + 1, ...Array.from({ length: cols }, (_, j) => ((i * 37 + j * 11) % 997) + 1)].join(','),
      ),
    )
    .join('\n');

export default defineFormula({
  title: 'Chart from data',
  summary:
    'Turns pasted or uploaded table data into a bar, line, scatter, or area chart you can download as SVG.',
  about:
    'Paste spreadsheet cells or open a CSV file, one row per category, date, or observation. The first column runs along the bottom and each other column of numbers becomes a series, up to eight series and 800 values. Numbers may carry $, €, £, ¥, %, or thousands commas. Decimal commas are read in semicolon- and tab-separated data. Blank cells, NA, #N/A, None, and dashes are gaps. Bar charts keep labels as written; other charts sort numbers and dates like 2027-03-14. Dates are spaced evenly. Headline figures for change, correlation, and slope describe the first series. Slopes are least-squares fits on the raw values, per unit of x for numbers, per day for dates, per month for months, and per row otherwise. Correlation is Pearson’s r. Tied highs and lows name the earliest.',
  tags: [
    'chart maker',
    'graph maker',
    'bar chart',
    'line chart',
    'scatter plot',
    'area chart',
    'csv to chart',
    'how do i make a chart',
    'plot my data',
    'svg chart',
  ],
  equation:
    'change = last − first\nslope = Σ(x − x̄)(y − ȳ) ÷ Σ(x − x̄)²\nintercept = ȳ − slope × x̄\nr = Σ(x − x̄)(y − ȳ) ÷ √(Σ(x − x̄)² Σ(y − ȳ)²)',
  sources: [
    {
      title: 'Anscombe, F. J.: Graphs in Statistical Analysis (The American Statistician, 1973)',
      url: 'https://doi.org/10.1080/00031305.1973.10478966',
    },
  ],
  headline: { kind: { bar: 'total', area: 'total', line: 'change', scatter: 'correlation' } },
  inputs: {
    data: f.bulk({
      label: 'Data',
      syntax: 'csv',
      maxLength: 30000,
      help: 'Comma- or tab-separated rows, ideally with column names on the first line.',
    }),
    kind: f.choice({ label: 'Chart type', options: KINDS, default: 'bar' }),
    xColumn: opt('Bottom axis column', 'A column name or number. Blank uses the first column.'),
    yColumns: opt(
      'Columns to plot',
      'Names or numbers separated by commas. Blank uses every number column, or the next one in a scatter plot.',
    ),
    stacked: f.boolean({ label: 'Stack series', default: false, when: { kind: ['bar', 'area'] } }),
    order: f.choice({
      label: 'Bar order',
      options: { given: 'As entered', high: 'Largest first', low: 'Smallest first' },
      default: 'given',
      help: 'Sorts by the first series, or by the row total when stacked.',
      when: { kind: 'bar' },
    }),
    stepped: f.boolean({ label: 'Stepped line', default: false, when: { kind: 'line' } }),
    trend: f.boolean({
      label: 'Trend line',
      default: true,
      help: 'Least-squares line through the first series.',
      when: { kind: 'scatter' },
    }),
    labelColumn: f.optional(
      f.text({
        label: 'Point labels column',
        maxLength: 200,
        help: 'Names each point. Blank uses a leading text column when there is one.',
        when: { kind: 'scatter' },
      }),
    ),
    scale: f.choice({
      label: 'Vertical scale',
      options: { auto: 'Automatic', fit: 'Fit to data', log: 'Logarithmic' },
      default: 'auto',
      help: 'Automatic starts lines at zero and fits scatter plots to the data.',
      when: { kind: ['line', 'scatter'] },
      advanced: true,
    }),
    logX: f.boolean({
      label: 'Logarithmic bottom axis',
      default: false,
      when: { kind: 'scatter' },
      advanced: true,
    }),
    target: f.optional(
      f.number({
        label: 'Target line',
        min: -1e15,
        max: 1e15,
        help: 'Draws a dashed line at this value.',
        advanced: true,
      }),
    ),
    header: f.choice({
      label: 'First row',
      options: { auto: 'Detect', names: 'Column names', values: 'Data' },
      default: 'auto',
    }),
    title: titleInput(),
  },
  outputs: {
    total: maybe('Total of all values'),
    change: maybe('Change from first to last'),
    changeShare: f.optional(f.percent({ label: 'Change in percent', decimals: 1 })),
    correlation: maybe('Correlation (r)', 3),
    slope: maybe('Slope of first series'),
    highest: f.number({ label: 'Highest value' }),
    highestAt: f.text({ label: 'Highest at' }),
    lowest: f.number({ label: 'Lowest value' }),
    lowestAt: f.text({ label: 'Lowest at' }),
    average: f.number({ label: 'Average of all values' }),
    notes: f.optional(f.text({ label: 'Notes on the data' })),
    series: f.table({
      label: 'Summary by series',
      columns: {
        name: f.text({ label: 'Series' }),
        count: f.integer({ label: 'Values' }),
        total: f.number({ label: 'Total' }),
        mean: f.number({ label: 'Mean' }),
        median: f.number({ label: 'Median' }),
        min: f.number({ label: 'Min' }),
        max: f.number({ label: 'Max' }),
      },
    }),
    trends: f.table({
      label: 'Trend by series',
      columns: {
        name: f.text({ label: 'Series' }),
        change: f.optional(f.number({ label: 'Change' })),
        slope: f.optional(f.number({ label: 'Slope' })),
        intercept: f.optional(f.number({ label: 'Intercept' })),
        r: f.optional(f.number({ label: 'r', decimals: 3 })),
        r2: f.optional(f.number({ label: 'R²', decimals: 3 })),
      },
    }),
    plotted: f.grid({ label: 'Plotted data', max: ROWS }),
    layout: f.hidden(f.json({ label: 'Chart settings', shape: 'object' })),
    svg: svgOutput(),
  },
  chart: (['bar', 'line', 'scatter', 'area'] as const).map((kind) => ({
    type: kind,
    table: 'plotted',
    when: { kind },
  })),
  compute: (inp) => {
    const kind: Kind = inp.kind;
    const src = inp.data.trim();
    check(src, 'Paste some data to chart.', 'data');
    const delimiter = delimiterOf(src);
    let raw = parseCsv(src, delimiter, 'data').map((r) => r.map((c) => c.trim()));
    check(raw.length, 'Paste some data to chart.', 'data');
    check(raw.length <= ROWS + 1, `Chart at most ${ROWS} rows at a time.`, 'data');
    const widest = (rows: string[][]) => rows.reduce((m, r) => Math.max(m, r.length), 0);
    check(widest(raw) <= 60, 'Use at most 60 columns.', 'data');
    const comma = decimalComma(raw, delimiter);
    if (inp.header !== 'values' && rowNamed(src, raw)) raw = [['', ...raw[0]], ...raw.slice(1)];
    const guess =
      inp.header === 'auto' ? headerOf(raw, widest(raw), comma, trimmed(raw[0]).length) : null;
    const named = inp.header === 'names' || guess === 'text' || guess === 'years';
    const said: string[] = [];
    if (guess === 'years')
      said.push('Read the first row as year headings (change "First row" to plot it)');
    if (guess === 'maybe')
      said.push('Plotted the first row as data (change "First row" if it holds year headings)');
    // Only a header shows how many cells a row should have.
    if (delimiter === ',' && named) {
      const got = fitRows(raw.slice(1), raw[0].length, 2);
      raw = [raw[0], ...got.rows];
      if (got.fixed)
        said.push(
          `Read unquoted thousands commas in ${got.fixed} ${got.fixed === 1 ? 'row' : 'rows'}`,
        );
    }
    const w = widest(raw);
    const cells = raw.map((r) => Array.from({ length: w }, (_, j) => r[j] ?? ''));
    const body = named ? cells.slice(1) : cells;
    check(body.length, 'Add at least one row of data under the column names.', 'data');
    check(body.length <= ROWS, `Chart at most ${ROWS} rows at a time.`, 'data');
    const seen = new Set<string>();
    const cols = cells[0].map((c, j) => {
      const base = (named && clip(c, 60)) || (w === 1 ? 'Value' : `Column ${j + 1}`);
      let name = base;
      for (let k = 2; seen.has(name.toLowerCase()); k++) name = `${base} (${k})`;
      seen.add(name.toLowerCase());
      return name;
    });
    const nums = cols.map((_, j) => body.map((r) => readNumber(r[j], comma)));
    const numeric = nums.map(
      (c, j) => c.some((v) => v !== null) && c.every((v, i) => v !== null || blank(body[i][j])),
    );
    const stray = (j: number) => nums[j].findIndex((v, i) => v === null && !blank(body[i][j]));
    /** Where a mostly numeric column goes wrong. */
    const culprit = (j: number) => {
      const good = nums[j].filter((v) => v !== null).length;
      if (!good || numeric[j]) return '';
      const bad = nums[j].filter((v, i) => v === null && !blank(body[i][j])).length;
      if (good < bad) return '';
      const i = stray(j);
      return `"${clip(body[i][j], 30)}" in data row ${i + 1}`;
    };
    const codes = cols.map(
      (_, j) =>
        body.some((r) => isCode(r[j])) &&
        (numeric[j] || body.every((r, i) => nums[j][i] !== null || blank(r[j]) || longId(r[j]))),
    );
    const notes: string[] = [];

    let xi = inp.xColumn?.trim() ? find(cols, inp.xColumn, 'xColumn') : w === 1 ? -1 : 0;
    let li = -1;
    if (kind === 'scatter') {
      if (inp.labelColumn?.trim()) li = find(cols, inp.labelColumn, 'labelColumn');
      if (
        !inp.xColumn?.trim() &&
        xi === 0 &&
        (!numeric[0] || (codes[0] && numeric.filter(Boolean).length > 2))
      ) {
        const free = cols.map((_, j) => j).filter((j) => j > 0 && numeric[j]);
        check(free.length >= 2, 'A scatter plot needs two columns of numbers.', 'data');
        if (li < 0) li = 0;
        xi = free[0];
      }
      check(xi >= 0, 'A scatter plot needs two columns of numbers.', 'data');
      check(
        numeric[xi],
        culprit(xi)
          ? `A scatter plot needs numbers along the bottom, but "${cols[xi]}" has ${culprit(xi)}.`
          : `A scatter plot needs numbers along the bottom, and "${cols[xi]}" holds text or dates.`,
        'xColumn',
      );
    }

    const written = xi < 0 ? [] : body.map((r) => r[xi]).filter((t) => t !== '');
    check(xi < 0 || written.length, `"${cols[xi]}" is empty.`, 'xColumn');
    const filled = written.filter((t) => !blank(t));
    let axis: Axis =
      xi < 0 || (numeric[xi] && kind !== 'bar' && (kind === 'scatter' || !codes[xi]))
        ? 'number'
        : filled.length && filled.every(isDay)
          ? 'date'
          : filled.length && filled.every(isMonth)
            ? 'month'
            : 'text';
    if (axis === 'number' && xi >= 0 && nums[xi].every((v) => v === null || isYear(v)))
      axis = 'year';
    const isNum = axis === 'number' || axis === 'year';
    // Among words, "NA" or "None" is a category of its own.
    const gaps = axis !== 'text' || (xi >= 0 && (numeric[xi] || codes[xi]));
    const hasX = body.map(
      (r, i) => xi < 0 || (isNum ? nums[xi][i] !== null : gaps ? !blank(r[xi]) : r[xi] !== ''),
    );
    const usable = (j: number) => nums[j].some((v, i) => v !== null && hasX[i]);
    const dropIdle = (js: number[]) => {
      const idle = js.filter((j) => !usable(j));
      if (!idle.length) return js;
      check(idle.length < js.length, 'No row has both a position and a value.', 'data');
      const some = idle.slice(0, 5).map((j) => cols[j]);
      notes.push(`no values in usable rows: ${some.join(', ')}${idle.length > 5 ? '…' : ''}`);
      return js.filter(usable);
    };

    let yi: number[];
    if (inp.yColumns?.trim()) {
      const whole = cols.findIndex((c) => c.toLowerCase() === inp.yColumns!.trim().toLowerCase());
      yi =
        whole >= 0
          ? [whole]
          : inp.yColumns
              .split(',')
              .filter((t) => t.trim())
              .map((t) => find(cols, t, 'yColumns'));
      yi = [...new Set(yi)];
      check(yi.length, 'Name at least one column to plot.', 'yColumns');
      check(!yi.includes(xi), `"${cols[xi]}" is already on the bottom axis.`, 'yColumns');
      check(yi.length <= SERIES, `Plot at most ${SERIES} columns at once.`, 'yColumns');
      for (const j of yi) {
        const bad = stray(j);
        if (bad >= 0)
          refuse(
            `"${cols[j]}" needs numbers, but data row ${bad + 1} has "${clip(body[bad][j], 30)}".`,
            'yColumns',
          );
        check(numeric[j], `"${cols[j]}" has no numbers.`, 'yColumns');
      }
      yi = dropIdle(yi);
    } else {
      const free = cols.map((_, j) => j).filter((j) => j !== xi && j !== li);
      const plottable = cols.map(
        (_, j) => numeric[j] && !(codes[j] && body.some((r) => longId(r[j]))),
      );
      yi = free.filter((j) => plottable[j]);
      if (!yi.length) {
        const j = free.find((c) => culprit(c));
        const big = free.find((c) => numeric[c]);
        if (j === undefined && big !== undefined)
          inRange(nums[big].find((v) => v !== null && v > 1e15)!, 'data');
        refuse(
          j === undefined
            ? 'No column of numbers to plot. Check that values are plain numbers.'
            : `No column of numbers to plot. "${cols[j]}" has ${culprit(j)}.`,
          'data',
        );
      }
      yi = dropIdle(yi);
      const text = free.filter((j) => !plottable[j]);
      if (kind === 'scatter') yi = yi.slice(0, 1);
      else {
        if (text.length)
          notes.push(
            `not numbers: ${text
              .slice(0, 5)
              .map((j) => (culprit(j) ? `${cols[j]} (${culprit(j)})` : cols[j]))
              .join(', ')}${text.length > 5 ? '…' : ''}`,
          );
        if (yi.length > SERIES)
          notes.push(`${yi.length - SERIES} more columns beyond the first ${SERIES}`);
        yi = yi.slice(0, SERIES);
      }
    }

    let rows: number[] = [];
    for (let i = 0; i < body.length; i++) {
      if (hasX[i] && yi.some((j) => nums[j][i] !== null)) rows.push(i);
    }
    if (rows.length < body.length) {
      const k = body.length - rows.length;
      notes.unshift(`${k} empty ${k === 1 ? 'row' : 'rows'}`);
    }
    check(rows.length * yi.length <= POINTS, `Chart at most ${POINTS} values at a time.`, 'data');
    check(
      kind === 'bar' || kind === 'scatter' || rows.length > 1,
      'Line and area charts need at least two rows.',
      'data',
    );

    const xOf = (i: number): number | string =>
      xi < 0 ? i + 1 : isNum ? inRange(nums[xi][i]!, 'data') : clip(body[i][xi], 80);
    const stacked = inp.stacked && yi.length > 1 && (kind === 'bar' || kind === 'area');
    if (kind === 'bar') {
      if (inp.order !== 'given') {
        const key = (i: number) =>
          stacked ? sum(yi.map((j) => nums[j][i] ?? 0)) : (nums[yi[0]][i] ?? -Infinity);
        const dir = inp.order === 'high' ? -1 : 1;
        rows = rows.sort((a, b) => {
          const [u, v] = [key(a), key(b)];
          if (u === -Infinity || v === -Infinity) return u === v ? a - b : u === -Infinity ? 1 : -1;
          return dir * (u - v) || a - b;
        });
      }
    } else if (axis !== 'text')
      rows.sort((a, b) => {
        const [u, v] = [xOf(a), xOf(b)];
        return (u < v ? -1 : u > v ? 1 : 0) || a - b;
      });

    const xs = rows.map(xOf);
    const ys = yi.map((j) =>
      rows.map((i) => (nums[j][i] === null ? null : inRange(nums[j][i]!, 'data'))),
    );
    const names = yi.map((j) => cols[j]);
    const scale = kind === 'line' || kind === 'scatter' ? inp.scale : 'auto';
    const logX = kind === 'scatter' && inp.logX;
    const target = inp.target === null ? null : inRange(inp.target, 'target');
    if (scale === 'log') {
      check(
        ys.every((s) => s.every((v) => v === null || v > 0)),
        'A logarithmic scale needs every value above zero.',
        'scale',
      );
      check(
        target === null || target > 0,
        'On a logarithmic scale the target must be above zero.',
        'target',
      );
    }
    if (logX)
      check(
        xs.every((v) => (v as number) > 0),
        'A logarithmic bottom axis needs every x above zero.',
        'logX',
      );

    const pos = xs.map((v, i) =>
      isNum
        ? (v as number)
        : axis === 'date'
          ? dayNumber(v as string)
          : axis === 'month'
            ? Number((v as string).slice(0, 4)) * 12 + Number((v as string).slice(5))
            : i + 1,
    );
    const timed = kind === 'line' || kind === 'area';
    const all: number[] = [];
    let top = { v: -Infinity, i: 0, j: 0 };
    let bot = { v: Infinity, i: 0, j: 0 };
    const series = ys.map((s, j) => {
      const [px, py]: number[][] = [[], []];
      s.forEach((v, i) => {
        if (v === null) return;
        px.push(pos[i]);
        py.push(v);
        all.push(v);
        if (v > top.v || (v === top.v && i < top.i)) top = { v, i, j };
        if (v < bot.v || (v === bot.v && i < bot.i)) bot = { v, i, j };
      });
      const g = kind === 'bar' ? { slope: null, intercept: null, r: null } : regress(px, py);
      const total = sum(py);
      return {
        name: names[j],
        count: py.length,
        total,
        mean: total / py.length,
        median: median(py),
        min: py.reduce((m, v) => Math.min(m, v)),
        max: py.reduce((m, v) => Math.max(m, v)),
        change: timed && py.length > 1 ? py[py.length - 1] - py[0] : null,
        slope: g.slope,
        intercept: kind === 'scatter' ? g.intercept : null,
        r: g.r,
        r2: g.r === null ? null : g.r * g.r,
      };
    });
    const labels = li < 0 ? null : rows.map((i) => clip(body[i][li], 80));
    const where = (p: { i: number; j: number }) =>
      `${labels?.[p.i] || xText(xs[p.i], axis)}${names.length > 1 ? ` (${names[p.j]})` : ''}`;
    const first = ys[0].filter((v): v is number => v !== null);
    const lead = series[0];
    const g0 =
      kind === 'scatter' && inp.trend
        ? regress(
            pos.filter((_, i) => ys[0][i] !== null),
            first,
          )
        : null;
    const plot: Plot = {
      kind,
      axis,
      xName: xi < 0 ? 'Row' : cols[xi],
      names,
      xs,
      ys,
      labels,
      stacked,
      stepped: kind === 'line' && inp.stepped,
      scale,
      logX,
      target,
      trend: g0 && g0.slope !== null ? [g0.slope, g0.intercept!] : null,
    };
    const total = sum(all);
    return {
      total: kind === 'bar' || kind === 'area' ? total : null,
      change: lead.change,
      changeShare: timed && first.length > 1 ? pct(first[0], first[first.length - 1]) : null,
      correlation: kind === 'scatter' ? lead.r : null,
      slope: kind === 'scatter' || kind === 'line' ? lead.slope : null,
      highest: top.v,
      highestAt: where(top),
      lowest: bot.v,
      lowestAt: where(bot),
      average: total / all.length,
      notes:
        said.length || notes.length
          ? clip(
              [...said, ...(notes.length ? [`Left out: ${notes.join('; ')}`] : [])].join('. '),
              1500,
            )
          : null,
      series: series.map(({ name, count, total, mean, median, min, max }) => ({
        name,
        count,
        total,
        mean,
        median,
        min,
        max,
      })),
      trends:
        kind === 'bar'
          ? []
          : series.map(({ name, change, slope, intercept, r, r2 }) => ({
              name,
              change,
              slope,
              intercept,
              r,
              r2,
            })),
      plotted: {
        columns: [plot.xName, ...names, ...(li < 0 ? [] : [cols[li]])],
        rows: xs.map((v, i) => [v, ...ys.map((s) => s[i]), ...(labels ? [labels[i]] : [])]),
      },
      layout: {
        kind,
        axis,
        stacked,
        stepped: plot.stepped,
        scale,
        logX,
        target,
        trend: plot.trend,
        series: names.length,
        labeled: li >= 0,
      },
      svg: draw(plot, inp.title),
    };
  },
  checks: {
    'Series totals add up': (o) =>
      o.total === null ||
      near(
        sum(o.series.map((s) => s.total)),
        o.total,
        Math.max(Math.abs(o.highest), Math.abs(o.lowest)) * POINTS,
      ),
    'Extremes bound every series': (o) =>
      o.series.every((s) => s.min >= o.lowest && s.max <= o.highest && s.min <= s.max),
    'SVG fits': (o) => svgOk(o.svg),
  },
  probes: [
    { data: many(800, 1), kind: 'scatter', scale: 'log', logX: true, title: 'Worst case' },
    { data: many(800, 1), kind: 'line', stepped: true },
    { data: many(100, 8), kind: 'bar' },
    { data: many(100, 8), kind: 'area', stacked: true },
    { data: many(300, 1), kind: 'scatter' },
    { data: many(100, 8), kind: 'line', stepped: true },
    { data: many(60, 5), kind: 'bar', stacked: true },
  ],
  examples: [
    {
      title: 'Sales by product and channel',
      inputs: {
        data: 'Product,Online,In store\nCoffee beans,48200,31500\nEspresso machines,39600,44800\nGrinders,21300,17900\nMugs,12800,16400\nFilters,9400,6100\nGift boxes,7700,11200',
        kind: 'bar',
        title: 'Sales by product',
      },
      outputs: {
        total: 266900,
        highest: 48200,
        highestAt: 'Coffee beans (Online)',
        lowest: 6100,
        lowestAt: 'Filters (In store)',
        average: 22241.666667,
        series: [
          { name: 'Online', total: 139000, median: 17050 },
          { name: 'In store', total: 127900, median: 17150 },
        ],
      },
    },
    {
      title: 'Monthly visits, two years',
      inputs: {
        data: 'Month,2026,2027\nJan,1200,1450\nFeb,1350,1610\nMar,1280,1720\nApr,1500,1890\nMay,1640,2100\nJun,1580,2260\nJul,1720,2190\nAug,1810,2480\nSep,1900,2650\nOct,2050,2810\nNov,2300,3120\nDec,2600,3540',
        kind: 'line',
        target: 3000,
      },
      outputs: {
        change: 1400,
        changeShare: 116.666667,
        highest: 3540,
        highestAt: 'Dec (2027)',
        series: [
          { mean: 1744.166667, median: 1680 },
          { mean: 2318.333333, median: 2225 },
        ],
      },
    },
    {
      title: 'Anscombe’s first data set',
      inputs: { data: ANSCOMBE, kind: 'scatter' },
      outputs: {
        correlation: 0.816421,
        slope: 0.500091,
        average: 7.500909,
        trends: [{ intercept: 3.000091, r2: 0.666542 }],
      },
    },
    {
      title: 'Stacked weekly traffic',
      inputs: {
        data: 'Week,Search,Social,Email\n2027-03-01,420,180,90\n2027-03-08,460,210,95\n2027-03-15,450,260,110\n2027-03-22,510,300,105\n2027-03-29,560,280,130\n2027-04-05,600,350,140\n2027-04-12,640,390,150\n2027-04-19,700,420,170',
        kind: 'area',
        stacked: true,
      },
      outputs: {
        total: 7720,
        change: 280,
        highestAt: 'Apr 19, 2027 (Search)',
        series: [{ total: 4340, median: 535 }, { total: 2390 }, { total: 990, median: 120 }],
      },
    },
    {
      title: 'Ranked bars with currency',
      inputs: {
        data: 'Team,Spend\nDesign,"$1,200"\nOps,"$3,400"\nLegal,NA\nSupport,"$2,000"',
        kind: 'bar',
        order: 'high',
      },
      outputs: {
        total: 6600,
        notes: 'Left out: 1 empty row',
        plotted: {
          columns: ['Team', 'Spend'],
          rows: [
            ['Ops', 3400],
            ['Support', 2000],
            ['Design', 1200],
          ],
        },
      },
    },
    {
      title: 'Labeled points on log scales',
      inputs: {
        data: 'Town,People,Shops\nAshby,1000,4\nBrook,10000,40\nCalder,100000,400',
        kind: 'scatter',
        scale: 'log',
        logX: true,
      },
      outputs: { correlation: 1, slope: 0.004, highestAt: 'Calder' },
    },
    {
      title: 'Stepped prices',
      inputs: {
        data: '2027-01,20\n2027-02,20\n2027-04,26',
        kind: 'line',
        stepped: true,
        scale: 'fit',
      },
      outputs: { change: 6, slope: 15 / 7, highestAt: 'Apr 2027' },
    },
  ],
  refusals: [
    { inputs: { data: 'a,b\nx,y\nz,w' }, message: 'No column of numbers' },
    { inputs: { data: ANSCOMBE, kind: 'scatter', yColumns: 'z' }, message: 'No column "z"' },
    { inputs: { data: 'x,y\n1,0\n2,5', kind: 'line', scale: 'log' }, message: 'above zero' },
  ],
});
