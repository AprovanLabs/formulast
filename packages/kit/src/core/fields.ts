// Fields describe one input or output. The same description drives the form,
// validation, the JSON Schema agents read, and the exported widget.

export type Scalar = number | string | boolean;
export type Row = Record<string, Scalar | null>;
/** A table whose columns come from the data. `labels` names the rows when the field asks. */
export type Grid<C = Scalar | null> = { columns: string[]; rows: C[][]; labels?: string[] };
export type Json = Scalar | null | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };
export type Value = Scalar | null | Scalar[] | Row[] | Grid | Json;
export type Values = Record<string, Value>;

export type Kind =
  | 'number'
  | 'text'
  | 'boolean'
  | 'choice'
  | 'date'
  | 'time'
  | 'datetime'
  | 'zone'
  | 'list'
  | 'table'
  | 'grid'
  | 'json';
export type Format = 'plain' | 'money' | 'percent' | 'duration' | 'seed';

/** What a block of text holds. Decides the file it downloads as. */
export type Syntax =
  | 'text'
  | 'csv'
  | 'tsv'
  | 'json'
  | 'ics'
  | 'svg'
  | 'md'
  | 'sql'
  | 'xml'
  | 'yaml'
  | 'toml'
  | 'css'
  | 'diff'
  | 'srt'
  | 'vtt';

/** Conditions on other inputs, all of which must hold. A list means any of its values. */
export type When = Record<string, Scalar | null | (Scalar | null)[]>;

/** What may change about a field with the value of another input. */
export type Change<T = Value> = {
  label?: string;
  help?: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  currency?: string;
  syntax?: Syntax;
  default?: T;
};

/** Changes by the value of one choice or boolean input: `{ units: { us: { unit: 'ft' } } }`. */
export type Follows<T = Value> = Record<string, Record<string, Change<T>>>;

/** A field as plain data. */
export interface Spec {
  kind: Kind;
  label: string;
  help?: string;
  /** Shown beside the value, such as `kg` or `m/s`. */
  unit?: string;
  format?: Format;
  integer?: boolean;
  /** Bounds of a number, or of the length of a list or table. */
  min?: number;
  max?: number;
  step?: number;
  /** Digits after the decimal point when shown. Results keep full precision. */
  decimals?: number;
  /** `false` shows digits without thousands separators, as for years and timestamps. */
  grouping?: boolean;
  /** ISO 4217 code of a money field. Dollars when absent. */
  currency?: string;
  /** Marks text as a block of data or code: monospace, copyable, and downloadable. */
  syntax?: Syntax;
  /** Bounds on the columns of a grid. */
  minColumns?: number;
  maxColumns?: number;
  /** Whether a grid names its rows. */
  labels?: boolean;
  /** Whether a grid has as many rows as columns. */
  square?: boolean;
  /** What a JSON field holds at the top. Anything but `null` when absent. */
  shape?: 'object' | 'array';
  /** An output for agents and charts that the widget doesn't list. */
  hidden?: boolean;
  /** Longest text. */
  maxLength?: number;
  multiline?: boolean;
  /** Values and their labels. */
  options?: Record<string, string>;
  of?: Spec;
  columns?: Record<string, Spec>;
  default?: Value;
  /** May be left out, and then reads as `null`. */
  optional?: boolean;
  /** Folded away under "More options" in the form. Needs a default. */
  advanced?: boolean;
  /** The input applies only while these hold. Otherwise it reads as its default or `null`. */
  when?: When;
  follows?: Follows;
}

export interface Field<T = Value> {
  readonly spec: Spec;
  /** Carries the type only. */
  readonly type?: T;
}
export type Fields = Record<string, Field<any>>;
export type Infer<F extends Fields> = {
  -readonly [K in keyof F]: F[K] extends Field<infer T> ? T : never;
};

interface Common<T> {
  /** Short name in sentence case, such as "Loan amount". */
  label: string;
  /** One sentence on what the value means. */
  help?: string;
  /** Makes an input optional for callers. Leave it out when callers must supply the value. */
  default?: T;
  advanced?: boolean;
  /** Shows this input only while other inputs have these values. Needs a default or `f.optional`. */
  when?: When;
  /** Changes the label, unit, bounds, or default with the value of one other input. */
  follows?: Follows<T>;
}
interface NumberOptions extends Common<number> {
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  /** Pass `false` for years, timestamps, and codes, which read wrong with separators. */
  grouping?: boolean;
}

export const LIMITS = {
  inputs: 32,
  outputs: 16,
  columns: 12,
  options: 60,
  text: 2000,
  textMax: 10_000,
  /** Longest text of `f.bulk`, `f.code`, and `f.json`. */
  bulk: 50_000,
  items: 200,
  itemsMax: 1000,
  gridColumns: 24,
  gridColumnsMax: 60,
  gridCells: 10_000,
  /** Most cells `csvGrid` builds. */
  csvCells: 50_000,
  gridName: 80,
  jsonDepth: 16,
  jsonOut: 150_000,
  seedMax: 999_999,
  examples: 10,
  checks: 10,
  probes: 10,
  lines: 6,
  /** Longest CSV file a grid input opens. */
  gridFile: 100_000,
  /** Work limits for `formulast/lib/expr`. */
  exprChars: 2000,
  exprDepth: 16,
  /** Deepest tree, counting chains such as `1 + 2 + 3`. */
  exprHeight: 100,
  exprSteps: 50_000,
  /** Work limits for one what-if request, which runs a formula many times. */
  repeatRuns: 100,
  /** Ticks granted across all runs of one request, counting `repeatOverhead` per run. */
  repeatWork: 3000,
  repeatOverhead: 20,
  /** Characters of JSON one request returns. */
  repeatChars: 400_000,
  repeatScenarios: 5,
  repeatName: 60,
  /** Most lines `notepad` reads. */
  noteLines: 500,
};

const make = <T>(spec: Spec): Field<T> => {
  const clean: any = {};
  for (const k of Object.keys(spec))
    if ((spec as any)[k] !== undefined) clean[k] = (spec as any)[k];
  return { spec: clean };
};

export const specsOf = (fields: Fields): Record<string, Spec> => {
  const out: Record<string, Spec> = {};
  for (const k of Object.keys(fields)) out[k] = fields[k].spec;
  return out;
};

export const f = {
  /** A number. Give inputs a `min` and `max` that cover every sensible value. */
  number: (o: NumberOptions) => make<number>({ kind: 'number', ...o }),
  /** A whole number. */
  integer: (o: Omit<NumberOptions, 'decimals'>) =>
    make<number>({ kind: 'number', ...o, integer: true }),
  /** An amount of money. Shown in dollars unless `currency` names another, such as `EUR`. */
  money: (o: Omit<NumberOptions, 'unit'> & { currency?: string }) =>
    make<number>({ kind: 'number', ...o, format: 'money' }),
  /** A percentage in points: 6 means 6%. */
  percent: (o: Omit<NumberOptions, 'unit'>) =>
    make<number>({ kind: 'number', ...o, format: 'percent' }),
  text: (o: Common<string> & { maxLength?: number; multiline?: boolean }) =>
    make<string>({ kind: 'text', ...o }),
  /** Long text, up to 50,000 characters. The form offers to open a local file. */
  bulk: (o: Common<string> & { maxLength?: number; syntax?: Syntax }) =>
    make<string>({
      kind: 'text',
      maxLength: LIMITS.bulk,
      syntax: 'text',
      ...o,
      multiline: true,
    }),
  /**
   * Data or code as text. Outputs show in a monospace block with their own copy and download.
   * Inputs are edited in monospace and may be opened from a file.
   */
  code: (o: Common<string> & { maxLength?: number; syntax?: Syntax }) =>
    make<string>({ kind: 'text', syntax: 'text', ...o, multiline: true }),
  boolean: (o: Common<boolean>) => make<boolean>({ kind: 'boolean', ...o }),
  /** One of a fixed set. `options` maps each value to its label. */
  choice: <const K extends string>(o: Common<NoInfer<K>> & { options: Record<K, string> }) =>
    make<K>({ kind: 'choice', ...o }),
  /** A calendar date written `YYYY-MM-DD`. */
  date: (o: Common<string>) => make<string>({ kind: 'date', ...o }),
  /** A time of day written `HH:MM` or `HH:MM:SS`. */
  time: (o: Common<string>) => make<string>({ kind: 'time', ...o }),
  /** A date and time written `YYYY-MM-DDTHH:MM`, optionally with `:SS`, and no offset. */
  datetime: (o: Common<string>) => make<string>({ kind: 'datetime', ...o }),
  /**
   * A length of time in seconds. `min`, `max`, and `default` are seconds too. `unit` says
   * what a bare number typed in the form means; minutes unless given.
   */
  duration: (o: Common<number> & { min?: number; max?: number; unit?: 's' | 'min' | 'h' | 'd' }) =>
    make<number>({ kind: 'number', ...o, format: 'duration' }),
  /** A seed for `seeded()` or `random()`. The form has a button that picks another. Inputs only. */
  seed: (o: Partial<Common<number>> = {}) =>
    make<number>({
      kind: 'number',
      label: 'Seed',
      default: 1,
      ...o,
      format: 'seed',
      integer: true,
      grouping: false,
      min: 0,
      max: LIMITS.seedMax,
    }),
  /** A named time zone such as `Europe/Paris`. Import `formulast/lib/zones` to use one. */
  zone: (o: Common<string>) => make<string>({ kind: 'zone', ...o }),
  /** A list of numbers or texts. `min` and `max` bound its length. */
  list: <T extends number | string>(
    o: Common<T[]> & { of: Field<T>; min?: number; max?: number },
  ) => make<T[]>({ kind: 'list', ...o, of: o.of.spec }),
  /** Rows of flat records. `min` and `max` bound the number of rows. */
  table: <C extends Record<string, Field<Scalar | null>>>(
    o: Common<Infer<C>[]> & { columns: C; min?: number; max?: number },
  ) => make<Infer<C>[]>({ kind: 'table', ...o, columns: specsOf(o.columns) } as Spec),
  /**
   * A table whose columns come from the data, or a matrix. `of` fixes the type of every cell;
   * without it cells mix numbers, text, booleans, and `null`.
   */
  grid: <C extends Scalar | null = Scalar | null>(
    o: Common<Grid<C>> & {
      of?: Field<C>;
      min?: number;
      max?: number;
      minColumns?: number;
      maxColumns?: number;
      labels?: boolean;
      square?: boolean;
    },
  ) => make<Grid<C>>({ kind: 'grid', ...o, of: o.of?.spec } as Spec),
  /** Nested JSON. `shape` limits the top level to an object or an array. */
  json: <S extends 'object' | 'array' | undefined = undefined>(
    o: Common<JsonOf<S>> & { shape?: S; maxLength?: number },
  ) => make<JsonOf<S>>({ kind: 'json', ...o } as Spec),
  /** A single value that may be absent. Absent reads as `null`. */
  optional: <T extends Scalar>(field: Field<T>) =>
    make<T | null>({ ...field.spec, optional: true }),
  /** An output kept for agents and charts. The widget doesn't list it. */
  hidden: <T>(field: Field<T>) => make<T>({ ...field.spec, hidden: true }),
};

type JsonOf<S> = S extends 'object' ? JsonObject : S extends 'array' ? Json[] : Json;

export const isScalar = (s: Spec) =>
  s.kind !== 'list' && s.kind !== 'table' && s.kind !== 'grid' && s.kind !== 'json';
/** Whether an output shows as a block of its own. */
export const isBlock = (s: Spec) => !isScalar(s) || s.syntax !== undefined;
export const maxItems = (s: Spec) => s.max ?? LIMITS.items;
export const maxColumns = (s: Spec) => s.maxColumns ?? LIMITS.gridColumns;
export const maxText = (s: Spec) =>
  s.maxLength ??
  (s.kind === 'json' ? LIMITS.bulk : s.syntax !== undefined ? LIMITS.textMax : LIMITS.text);
/** Whether a caller must supply this input. */
export const isRequired = (s: Spec) => s.default === undefined && !s.optional;

const own = (o: object, k: string) => Object.hasOwn(o, k);

/** Whether the conditions in `when` hold for these inputs. */
export function applies(s: Spec, values: Partial<Values>): boolean {
  if (!s.when) return true;
  for (const k of Object.keys(s.when)) {
    const want = s.when[k];
    const v = (values[k] ?? null) as Scalar | null;
    if (Array.isArray(want) ? !want.includes(v) : want !== v) return false;
  }
  return true;
}

/** Every set of changes a field can take, as `[input, value, change]`. */
export function changesOf(s: Spec): [string, string, Change][] {
  const out: [string, string, Change][] = [];
  for (const k of Object.keys(s.follows ?? {}))
    for (const v of Object.keys(s.follows![k])) out.push([k, v, s.follows![k][v]]);
  return out;
}

/** The field as it stands for these inputs, with `follows` applied here and in its parts. */
export function resolve(s: Spec, values: Partial<Values>): Spec {
  let out = s;
  if (s.follows)
    for (const k of Object.keys(s.follows)) {
      const cases = s.follows[k];
      const v = String(values[k]);
      if (own(cases, v)) out = { ...out, ...cases[v] };
    }
  if (s.of?.follows) out = { ...out, of: resolve(s.of, values) };
  if (s.columns && Object.keys(s.columns).some((c) => s.columns![c].follows))
    out = { ...out, columns: resolveAll(s.columns, values) };
  return out;
}

export function resolveAll(specs: Record<string, Spec>, values: Partial<Values>) {
  const out: Record<string, Spec> = {};
  for (const k of Object.keys(specs)) out[k] = resolve(specs[k], values);
  return out;
}

/** The inputs a field depends on. */
export function dependsOn(s: Spec): string[] {
  const out = [...Object.keys(s.when ?? {}), ...Object.keys(s.follows ?? {})];
  if (s.of) out.push(...dependsOn(s.of));
  for (const c of Object.keys(s.columns ?? {})) out.push(...dependsOn(s.columns![c]));
  return out;
}

/** Input names with each one after those it depends on. Cycles are left in place. */
export function inOrder(specs: Record<string, Spec>): string[] {
  const keys = Object.keys(specs);
  if (!keys.some((k) => dependsOn(specs[k]).length)) return keys;
  const seen: Record<string, true> = {};
  const out: string[] = [];
  const visit = (k: string) => {
    if (own(seen, k) || !own(specs, k)) return;
    seen[k] = true;
    for (const d of dependsOn(specs[k])) visit(d);
    out.push(k);
  };
  for (const k of keys) visit(k);
  return out;
}

/** One field that covers every case of `follows`, for schemas that can't vary. */
export function widest(s: Spec): Spec {
  const changes = changesOf(s).map((c) => c[2]);
  if (!changes.length) return s;
  const out = { ...s };
  for (const c of changes) {
    if (c.min !== undefined && out.min !== undefined) out.min = Math.min(out.min, c.min);
    if (c.max !== undefined && out.max !== undefined) out.max = Math.max(out.max, c.max);
    if (c.default !== undefined) delete out.default;
  }
  return out;
}
