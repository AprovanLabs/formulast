import { writeDuration } from './clock';
import { MONTHS, readDay } from './dates';
import { type Grid, holdsNull, type Spec, type Value } from './fields';

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const exponent = (x: number, places: number) => {
  const [m, e] = x.toExponential(places).split('e');
  return `${m.includes('.') ? m.replace(/\.?0+$/, '') : m}e${e}`;
};

/** Symbols shown before an amount. Other currencies show their code. */
export const CURRENCIES: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  INR: '₹',
  CAD: 'CA$',
  AUD: 'A$',
  NZD: 'NZ$',
  CNY: 'CN¥',
  KRW: '₩',
  BRL: 'R$',
  MXN: 'MX$',
  CHF: 'CHF ',
  SEK: 'SEK ',
  NOK: 'NOK ',
  DKK: 'DKK ',
  PLN: 'PLN ',
  SGD: 'S$',
  HKD: 'HK$',
  ZAR: 'R',
};
export const currencySign = (s?: Partial<Spec>) =>
  !s?.currency
    ? '$'
    : Object.hasOwn(CURRENCIES, s.currency)
      ? CURRENCIES[s.currency]
      : `${s.currency} `;

/** Whether a number reads as a calendar year, such as 2027 in a field labelled "Year". */
const isYear = (x: number, s?: Partial<Spec>) =>
  !!s?.label &&
  !s.unit &&
  (!s.format || s.format === 'plain') &&
  Number.isInteger(x) &&
  x >= 1000 &&
  x <= 9999 &&
  /^((calendar|fiscal|tax|birth|start|end|starting|ending|leap|iso|iso week|week) )?year( of birth)?$/i.test(
    s.label,
  );

/** Formats a number the same way everywhere, without `Intl`. */
export function formatNumber(x: number, s?: Partial<Spec>): string {
  if (s?.format === 'duration') return writeDuration(x);
  const a = Math.abs(x);
  if (a !== 0 && (a >= 1e15 || (a < 1e-6 && s?.decimals === undefined)))
    return exponent(x, s?.decimals ?? 4);
  let places = s?.decimals;
  let fixed = places !== undefined;
  // Small percentages keep two significant digits so they don't collapse to zero.
  const shown = places ?? 2;
  if (s?.format === 'percent' && shown > 0 && a >= 1e-12 && a < 10 / 10 ** shown) {
    if (a < 1e-6) return exponent(x, 1);
    places = 1 - Math.floor(Math.log10(a));
    fixed = false;
  } else if (
    s?.format === 'percent' &&
    places === undefined &&
    x < 100 &&
    100 - x < 0.05 &&
    100 - x >= 1e-9
  ) {
    // Likewise just below 100, as for availability, so it doesn't read as a full 100.
    places = 1 - Math.floor(Math.log10(100 - x));
  } else if (places === undefined) {
    if (s?.format === 'money') {
      places = s.currency === 'JPY' || s.currency === 'KRW' ? 0 : 2;
      fixed = true;
    } else if (s?.integer) places = 0;
    else if (s?.format === 'percent') places = 2;
    else if (a === 0) places = 0;
    else if (a >= 1000) places = 2;
    else places = Math.min(10, Math.max(2, 4 - Math.floor(Math.log10(a))));
  }
  let text = a.toFixed(Math.min(places, 20));
  if (!fixed && text.includes('.')) text = text.replace(/\.?0+$/, '');
  const [whole, frac] = text.split('.');
  const neg = x < 0 && /[1-9]/.test(text);
  const bare = s?.grouping === false || (s?.grouping === undefined && isYear(x, s));
  return `${neg ? '-' : ''}${bare ? whole : group(whole)}${frac ? `.${frac}` : ''}`;
}

const SI = ['f', 'p', 'n', 'µ', 'm', '', 'k', 'M', 'G', 'T', 'P'];
const SI_UNITS = [
  'm',
  'g',
  's',
  'A',
  'K',
  'mol',
  'L',
  'N',
  'Pa',
  'J',
  'W',
  'Wh',
  'eV',
  'Hz',
  'V',
  'Ω',
  'C',
  'F',
  'H',
  'T',
  'VA',
  'var',
  'Wb',
  'S',
  'lm',
  'lx',
  'bit',
  'B',
  'Bq',
  'Gy',
  'Sv',
  'bar',
];

/** Splits a unit such as `kΩ` or `W/m²` into its power of ten, base, and tail. */
export function siParts(unit: string): { exp: number; base: string; tail: string } | null {
  const m = /^([^/·* ]+)(.*)$/.exec(unit);
  if (!m) return null;
  const [, head, tail] = m;
  if (SI_UNITS.includes(head)) return { exp: 0, base: head, tail };
  const i = SI.indexOf(head[0] === 'u' || head[0] === 'μ' ? 'µ' : head[0]);
  if (i >= 0 && SI_UNITS.includes(head.slice(1)))
    return { exp: (i - 5) * 3, base: head.slice(1), tail };
  return null;
}

/** A value rescaled to the SI prefix that suits it. */
export function siScale(x: number, unit: string): { value: number; unit: string } {
  const p = siParts(unit);
  if (!p || x === 0 || !Number.isFinite(x)) return { value: x, unit };
  const whole = Number((Math.abs(x) * 10 ** p.exp).toPrecision(5));
  let e = Math.floor(Math.log10(whole) / 3 + 1e-12) * 3;
  // Larger masses, lengths, and times usually go by other names.
  const top = p.base === 's' ? 0 : p.base === 'g' || p.base === 'm' ? 3 : 15;
  e = Math.max(-15, Math.min(top, e));
  return { value: x * 10 ** (p.exp - e), unit: SI[e / 3 + 5] + p.base + p.tail };
}

/** One cell of a grid as people read it. */
export function cellText(s: Spec, c: Value): string {
  if (s.of) return formatValue(s.of, c);
  if (c === null) return '';
  return typeof c === 'number' ? formatNumber(c) : String(c);
}

/** A single value as people read it, with its unit. */
export function formatValue(s: Spec, v: Value | undefined): string {
  if (v === null && holdsNull(s)) return 'null';
  if (v === null || v === undefined) return '—';
  switch (s.kind) {
    case 'number': {
      if (s.si && s.unit) {
        const t = siScale(v as number, s.unit);
        return `${formatNumber(t.value, s)} ${t.unit}`;
      }
      const n = formatNumber(v as number, s);
      if (s.format === 'percent') return `${n}%`;
      if (s.format === 'money') {
        const m = n.startsWith('-') ? `-${currencySign(s)}${n.slice(1)}` : currencySign(s) + n;
        return !s.unit ? m : s.unit[0] === '/' ? m + s.unit : `${m} ${s.unit}`;
      }
      if (s.format === 'duration') return n;
      if (!s.unit) return n;
      return ['°', '×', '′', '″'].includes(s.unit) ? n + s.unit : `${n} ${s.unit}`;
    }
    case 'boolean':
      return v ? 'Yes' : 'No';
    case 'choice':
      return s.options?.[v as string] ?? String(v);
    case 'date': {
      const d = readDay(v as string);
      return d ? `${MONTHS[d.month - 1].slice(0, 3)} ${d.day}, ${d.year}` : String(v);
    }
    case 'datetime': {
      const [d, t] = String(v).split('T');
      return `${formatValue({ kind: 'date', label: '' }, d)}, ${t}`;
    }
    case 'zone':
      return String(v).replace(/_/g, ' ');
    case 'grid': {
      const g = v as Grid;
      const line = (cells: string[], head: string) =>
        (g.labels ? [head, ...cells] : cells).join('\t');
      return [
        line(g.columns, ''),
        ...g.rows.map((r, i) =>
          line(
            r.map((c) => cellText(s, c)),
            g.labels?.[i] ?? '',
          ),
        ),
      ].join('\n');
    }
    case 'json':
      return JSON.stringify(v, null, 2);
    case 'list':
      return (v as Value[]).map((x) => formatValue(s.of!, x)).join(', ');
    case 'table': {
      const cols = Object.keys(s.columns!);
      return [
        cols.map((c) => s.columns![c].label).join('\t'),
        ...(v as Record<string, Value>[]).map((r) =>
          cols.map((c) => formatValue(s.columns![c], r[c])).join('\t'),
        ),
      ].join('\n');
    }
    default:
      return String(v);
  }
}
