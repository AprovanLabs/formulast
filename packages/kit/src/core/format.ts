import { MONTHS, readDay } from './dates';
import type { Spec, Value } from './fields';

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const exponent = (x: number, places: number) =>
  x.toExponential(places).replace(/(\.\d*?)\.?0+e/, '$1e');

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
    100 - x < 0.005 &&
    100 - x >= 1e-9
  ) {
    // Likewise just below 100, as for availability, so it doesn't read as a full 100.
    places = 1 - Math.floor(Math.log10(100 - x));
  } else if (places === undefined) {
    if (s?.format === 'money') {
      places = 2;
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

/** A single value as people read it, with its unit. */
export function formatValue(s: Spec, v: Value | undefined): string {
  if (v === null || v === undefined) return '—';
  switch (s.kind) {
    case 'number': {
      const n = formatNumber(v as number, s);
      if (s.format === 'percent') return `${n}%`;
      if (s.format === 'money') return n.startsWith('-') ? `-$${n.slice(1)}` : `$${n}`;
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
