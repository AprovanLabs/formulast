import { check, dayNumber, fromDayNumber, refuse, round, writeDateTime } from 'formulast';
import { type Random, random } from 'formulast/lib/random';
import { readOptions, splitOptions, unquote, unwrap } from './choices';
import { CITIES, FIRST, LAST, WORDS } from './words';

export type Cell = string | number | boolean | null;
interface Person {
  first: string;
  last: string;
  tag: number;
}
type Make = (r: Random, row: number, p: Person) => Cell;

export interface Column {
  name: string;
  kind: string;
  rule: string;
  nulls: number;
  make: Make;
  /** Digits to show in CSV. */
  places?: number;
  person?: boolean;
}

export const MAX_COLUMNS = 20;
export const TYPES =
  'id, uuid, name, first_name, last_name, email, username, city, int, decimal, normal, date, datetime, choice, bool, words, const';

const ALIASES = new Map<string, string>([
  ['integer', 'int'],
  ['number', 'decimal'],
  ['float', 'decimal'],
  ['range', 'decimal'],
  ['gaussian', 'normal'],
  ['category', 'choice'],
  ['enum', 'choice'],
  ['one_of', 'choice'],
  ['boolean', 'bool'],
  ['full_name', 'name'],
  ['firstname', 'first_name'],
  ['lastname', 'last_name'],
  ['surname', 'last_name'],
  ['timestamp', 'datetime'],
  ['text', 'words'],
  ['sentence', 'words'],
  ['constant', 'const'],
  ['fixed', 'const'],
  ['sequence', 'id'],
]);
const KNOWN = new Set(TYPES.split(', '));
const SECRET = /pass(word|wd|code|phrase)|secret|token|api_?key|credential|private_?key|otp|pin$/;

const NUM = '([-+]?(?:\\d+\\.?\\d*|\\.\\d+))';
const SEP = '\\s*(?:\\.\\.|to|,|-)\\s*';
const RANGE = new RegExp(`^${NUM}${SEP}${NUM}$`, 'i');
const DATES = /^(\d{4}-\d{2}-\d{2})\s*(?:\.\.|to|,)\s*(\d{4}-\d{2}-\d{2})$/i;

const NULLS = /(?:^|[\s,])(?:nulls?|missing|blank)\s*([:=]?)\s*(\d+(?:\.\d+)?)\s*(%?)$/i;
const placesIn = (s: string) => Math.min(8, (s.split('.')[1] ?? '').length);

function hash(s: string, seed: number) {
  let h = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

function column(line: string, at: number, rows: number): Column {
  const fail = (m: string): never => refuse(`Line ${at}: ${m}`, 'columns');
  const m = /^([^:=]+?)\s*[:=]\s*([A-Za-z_]+)\s*(.*)$/.exec(line);
  if (!m) return fail('write each column as "name: type", such as "age: int 18..80".');
  const name = unquote(m[1]);
  check(name && name.length <= 60, `Line ${at}: column names take 1 to 60 characters.`, 'columns');
  const word = m[2].toLowerCase();
  if (SECRET.test(word))
    fail('passwords, keys, and tokens are not generated, because seeded values are predictable.');
  const kind = ALIASES.get(word) ?? word;
  if (!KNOWN.has(kind)) fail(`unknown type "${m[2].slice(0, 30)}". Types: ${TYPES}.`);

  let arg = m[3].trim();
  let nulls = 0;
  const takeNulls = () => {
    const nul = NULLS.exec(arg);
    if (!nul) return false;
    const rest = arg.slice(0, nul.index).trim();
    // "a | null:3" weighs an option called null.
    const listed = nul[0][0] === ',' || rest.endsWith(',') || rest.endsWith('|');
    if (kind === 'choice' && listed && nul[1] && !nul[3]) return false;
    nulls = Number(nul[2]);
    if (nulls > 100) fail('the share of nulls is at most 100%.');
    arg = rest.replace(/,$/, '').trim();
    return true;
  };
  const had = takeNulls();
  const text = kind === 'choice' || kind === 'const' || kind === 'id';
  let inside = unwrap(arg, text ? '(' : '([{');
  if (inside === null && kind === 'choice') {
    const list = unwrap(arg, '[{');
    if (list !== null && splitOptions(list).length > 1) inside = list;
  }
  if (inside !== null) {
    arg = inside;
    if (!had) takeNulls();
  }

  const col = (rule: string, make: Make, more: Partial<Column> = {}): Column => ({
    name,
    kind,
    rule,
    nulls,
    make,
    ...more,
  });
  const none = () => arg && fail(`"${kind}" takes no settings.`);
  const range = (fallback: string, whole: boolean) => {
    const g = RANGE.exec(arg || fallback);
    if (!g) return fail(`give a range such as "${kind} ${fallback}".`);
    const [lo, hi] = [Number(g[1]), Number(g[2])];
    if (!(Math.abs(lo) <= 1e12 && Math.abs(hi) <= 1e12)) fail('keep numbers within ±1e12.');
    if (hi < lo) fail('put the smaller number first.');
    if (whole && !(Number.isInteger(lo) && Number.isInteger(hi))) fail('use whole numbers.');
    return { lo, hi, places: Math.max(placesIn(g[1]), placesIn(g[2])) };
  };
  const days = () => {
    const g = DATES.exec(arg || '2027-01-01..2027-12-31');
    if (!g) return fail(`give dates such as "${kind} 2027-01-01..2027-12-31".`);
    let [lo, hi] = [0, 0];
    try {
      [lo, hi] = [dayNumber(g[1]), dayNumber(g[2])];
    } catch {
      fail('one of those dates does not exist.');
    }
    if (hi < lo) fail('put the earlier date first.');
    return { lo, hi, rule: `${g[1]} to ${g[2]}` };
  };

  switch (kind) {
    case 'id': {
      if (nulls) fail('ids cannot be null.');
      if (!arg || /^\d{1,12}$/.test(arg)) {
        const start = arg ? Number(arg) : 1;
        return col(`${start} to ${start + rows - 1}`, (_, i) => start + i);
      }
      const pat = unquote(arg);
      const g = /^([^#]{0,20})(#{1,12})([^#]{0,20})$/.exec(pat);
      if (!g) return fail('write ids as "id 1000" or a pattern such as "id ORD-####".');
      const id = (i: number) => g[1] + String(i + 1).padStart(g[2].length, '0') + g[3];
      return col(`${id(0)} to ${id(rows - 1)}`, (_, i) => id(i));
    }
    case 'uuid': {
      none();
      if (nulls) fail('ids cannot be null.');
      const hex = (r: Random, n: number) => {
        let s = '';
        for (let i = 0; i < n; i++) s += r.int(0, 15).toString(16);
        return s;
      };
      return col(
        'Random version 4 UUID',
        (r) =>
          `${hex(r, 8)}-${hex(r, 4)}-4${hex(r, 3)}-${'89ab'[r.int(0, 3)]}${hex(r, 3)}-${hex(r, 12)}`,
      );
    }
    case 'name':
      none();
      return col('Full name', (_, __, p) => `${p.first} ${p.last}`, { person: true });
    case 'first_name':
      none();
      return col('Given name', (_, __, p) => p.first, { person: true });
    case 'last_name':
      none();
      return col('Family name', (_, __, p) => p.last, { person: true });
    case 'email':
      if (arg && arg.replace(/^@/, '').toLowerCase() !== 'example.com')
        fail('emails always use the reserved domain example.com.');
      return col('Unique address at example.com', (_, __, p) => `${handle(p)}@example.com`, {
        person: true,
      });
    case 'username':
      none();
      return col('Unique handle', (_, __, p) => handle(p), { person: true });
    case 'city':
      none();
      return col('City name', (r) => r.pick(CITIES));
    case 'int': {
      const { lo, hi } = range('0..100', true);
      return col(`${lo} to ${hi}`, (r) => r.int(lo, hi));
    }
    case 'decimal': {
      const { lo, hi, places } = range('0..100', false);
      const d = places || 2;
      const k = 10 ** d;
      const [a, b] = [Math.round(lo * k), Math.round(hi * k)];
      if (Math.max(Math.abs(a), Math.abs(b)) > 1e15)
        fail('use fewer decimal places for numbers that large.');
      return col(
        `${lo} to ${hi}, ${d} decimal${d > 1 ? 's' : ''}`,
        (r) => round(r.int(a, b) / k, d),
        {
          places: d,
        },
      );
    }
    case 'normal': {
      const g = new RegExp(`^${NUM}\\s*(?:±|\\+-|\\+/-|,|\\s)\\s*${NUM}$`).exec(arg || '0 1');
      if (!g) return fail('give a mean and deviation such as "normal 170 ± 10".');
      const [mu, sd] = [Number(g[1]), Number(g[2])];
      if (sd < 0 || Math.abs(mu) > 1e12 || sd > 1e12) fail('use a deviation of 0 or more.');
      const d = Math.max(placesIn(g[1]), placesIn(g[2]), sd && sd < 1 ? 3 : sd < 10 ? 2 : 1);
      return col(`Mean ${mu}, deviation ${sd}`, (r) => round(r.normal(mu, sd), d), { places: d });
    }
    case 'date': {
      const { lo, hi, rule } = days();
      return col(rule, (r) => fromDayNumber(r.int(lo, hi)));
    }
    case 'datetime': {
      const { lo, hi, rule } = days();
      return col(rule, (r) => {
        const t = writeDateTime(r.int(lo, hi) * 86400 + r.int(0, 86399));
        return t.length === 16 ? `${t}:00` : t;
      });
    }
    case 'choice': {
      const parts = splitOptions(arg);
      if (!arg || parts.some((s) => !s)) fail('list options such as "choice free | pro | team".');
      if (parts.length > 100) fail('use at most 100 options.');
      const read = readOptions(parts);
      const opts = typeof read === 'string' ? fail(read) : read;
      if (opts.some((o) => o.label.length > 100)) fail('keep each option to 100 characters.');
      const weights = opts.map((o) => o.w);
      const total = weights.reduce((a, b) => a + b, 0);
      if (!(total > 0 && total < 1e100)) fail('give at least one option a positive weight.');
      const even = weights.every((x) => x === weights[0]);
      const rule = opts
        .map((o) => (even ? o.label : `${o.label} ${round((100 * o.w) / total, 1)}%`))
        .join(', ');
      return col(rule, (r) => opts[r.weighted(weights)].label);
    }
    case 'bool': {
      const g = /^(\d+(?:\.\d+)?)\s*%?$/.exec(arg || '50');
      if (!g || Number(g[1]) > 100) return fail('give the chance of true, such as "bool 80%".');
      const p = Number(g[1]) / 100;
      return col(`${g[1]}% true`, (r) => r.chance(p));
    }
    case 'words': {
      const { lo, hi } = /^\d+$/.test(arg)
        ? { lo: Number(arg), hi: Number(arg) }
        : range('3..7', true);
      if (lo < 1 || hi > 30) fail('use 1 to 30 words.');
      return col(lo === hi ? `${lo} words` : `${lo} to ${hi} words`, (r) => {
        const out = Array.from({ length: r.int(lo, hi) }, () => r.pick(WORDS));
        const s = out.join(' ');
        return s[0].toUpperCase() + s.slice(1);
      });
    }
    default: {
      const v = unquote(arg);
      if (v.length > 100) fail('keep a constant to 100 characters.');
      return col(`Always ${v || '(empty)'}`, () => v);
    }
  }
}

const handle = (p: Person) => `${p.first}.${p.last}${p.tag > 1 ? p.tag : ''}`.toLowerCase();

export function parseSpec(text: string, rows: number): Column[] {
  const cols: Column[] = [];
  const seen = new Set<string>();
  text.split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) return;
    check(cols.length < MAX_COLUMNS, `Use at most ${MAX_COLUMNS} columns.`, 'columns');
    const c = column(line, i + 1, rows);
    check(!seen.has(c.name.toLowerCase()), `Two columns are named "${c.name}".`, 'columns');
    seen.add(c.name.toLowerCase());
    cols.push(c);
  });
  check(cols.length, 'Describe at least one column, such as "age: int 18..80".', 'columns');
  return cols;
}

/** Generates rows one at a time. Each column has its own stream, so others don't disturb it. */
export function generator(cols: Column[], seed: number) {
  const streams = cols.map((c) => random(hash(c.name, seed)));
  const who = random(hash('\0person', seed));
  const used = new Map<string, number>();
  const people = cols.some((c) => c.person);
  return (i: number, isNull: (c: number) => boolean): Cell[] => {
    let p: Person = { first: '', last: '', tag: 1 };
    if (people) {
      const [first, last] = [who.pick(FIRST), who.pick(LAST)];
      const key = first + last;
      const tag = (used.get(key) ?? 0) + 1;
      used.set(key, tag);
      p = { first, last, tag };
    }
    return cols.map((c, j) => {
      const v = c.make(streams[j], i, p);
      return isNull(j) ? null : v;
    });
  };
}

/** Marks exactly round(rows × share) rows as null. */
export function nullMask(c: Column, rows: number, seed: number): Uint8Array {
  const mask = new Uint8Array(rows);
  const k = Math.round((rows * c.nulls) / 100);
  if (k) {
    const r = random(hash(`\0null${c.name}`, seed));
    for (const i of r.sample(
      Array.from({ length: rows }, (_, x) => x),
      k,
    ))
      mask[i] = 1;
  }
  return mask;
}
