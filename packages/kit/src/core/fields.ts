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

/**
 * A test on one value. Numbers, dates, and times compare in order. `not` excludes values.
 */
export type Test = {
  above?: number | string;
  atLeast?: number | string;
  below?: number | string;
  atMost?: number | string;
  not?: Scalar | null | (Scalar | null)[];
};

/**
 * Conditions on other inputs, all of which must hold. A list means any of its values. A
 * condition may also name an output, which is known only once the formula has run.
 */
export type When = Record<string, Scalar | null | (Scalar | null)[] | Test>;

/** One set of conditions, or a list of sets of which any one may hold. */
export type Conditions = When | When[];

/** How an entered number moves into a case: `value × factor + offset` from the field's own unit. */
export type Conversion = false | number | [factor: number, offset: number];

/** What may change about a field with the value of another input. */
export type Change<T = Value> = {
  label?: string;
  help?: string;
  /** An empty string removes the unit. */
  unit?: string;
  /** Switches how a number reads. */
  format?: 'plain' | 'money' | 'percent';
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  currency?: string;
  syntax?: Syntax;
  default?: T;
  /**
   * How the form converts an entered number when it switches into this case. Known units
   * convert by themselves; `false` keeps the number without stopping the others.
   */
  convert?: Conversion | 'difference';
};

/**
 * Changes by the value of choice or boolean inputs: `{ units: { us: { unit: 'ft' } } }`.
 * With several inputs the changes apply in the order written, and later ones win.
 */
export type Follows<T = Value> = Record<string, Record<string, Change<T>>>;

/** A change that applies while its conditions hold. */
export type FollowRule<T = Value> = Change<T> & { when: Conditions };

/** Changes by value, or a list of rules for combinations and ranges. */
export type Following<T = Value> = Follows<T> | FollowRule<T>[];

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
  when?: Conditions;
  follows?: Following;
  /**
   * `false` keeps entered numbers when the unit switches; `difference` treats temperatures as
   * differences. On an input that switches units, it decides for every field that follows it.
   */
  convert?: Conversion | 'difference' | true;
  /** Shows the value with an SI prefix, such as 4.7 kΩ for 4700 Ω. */
  si?: boolean;
  /** Set on a resolved table column whose conditions fail. */
  off?: boolean;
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
  /**
   * Shows this input only while other inputs, or outputs, have these values. Without a
   * default it is required while shown and reads as `null` otherwise.
   */
  when?: Conditions;
  /** Changes the label, unit, bounds, or default with the values of other inputs. */
  follows?: Following<T>;
}
interface Switching {
  /**
   * Whether the form converts the numbers whose units follow this input. Left out, it does
   * when every one of them converts and trying it on the examples keeps the results.
   * `true` skips that trial and `false` keeps every number.
   */
  convert?: boolean;
}
interface NumberOptions extends Common<number> {
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  /** Pass `false` for years, timestamps, and codes, which read wrong with separators. */
  grouping?: boolean;
  /** Shows an output with an SI prefix: 4700 Ω reads 4.7 kΩ. The value itself is unchanged. */
  si?: boolean;
  /**
   * `false` keeps an entered number as it is when `follows` switches the unit. `difference`
   * converts temperatures as differences, without the offset between scales. Factors belong
   * in a case of `follows`.
   */
  convert?: Conversion | 'difference';
}

export const LIMITS = {
  inputs: 32,
  outputs: 16,
  columns: 12,
  options: 200,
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
  /** Runs the build spends trying whether one input's unit conversions hold. */
  trials: 24,
  lines: 6,
  charts: 4,
  handles: 12,
  steps: 8,
  /** Formulas one formula may compose, counting those they compose. */
  composed: 8,
  /** Calls to `compose` in one run. */
  calls: 2000,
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
  integer: (o: Omit<NumberOptions, 'decimals' | 'si'>) =>
    make<number>({ kind: 'number', ...o, integer: true }),
  /**
   * An amount of money. Shown in dollars unless `currency` names another, such as `EUR`.
   * A `unit` such as `/kWh` follows the amount.
   */
  money: (o: Omit<NumberOptions, 'si' | 'convert'> & { currency?: string }) =>
    make<number>({ kind: 'number', ...o, format: 'money' }),
  /** A percentage in points: 6 means 6%. */
  percent: (o: Omit<NumberOptions, 'unit' | 'si' | 'convert'>) =>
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
  boolean: (o: Common<boolean> & Switching) => make<boolean>({ kind: 'boolean', ...o }),
  /** One of a fixed set. `options` maps each value to its label. */
  choice: <const K extends string>(
    o: Common<NoInfer<K>> & Switching & { options: Record<K, string> },
  ) => make<K>({ kind: 'choice', ...o }),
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
  /** Nested JSON, `null` included. `shape` limits the top level to an object or an array. */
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
/** Whether `null` is a value of this field in its own right, as it is in JSON. @internal */
export const holdsNull = (s: Spec) => s.kind === 'json' && !s.shape && !s.optional;
/** Whether a caller must supply this input. */
export const isRequired = (s: Spec) => s.default === undefined && !s.optional;

const own = (o: object, k: string) => Object.hasOwn(o, k);

/** Whether an input is required only while its conditions hold. */
export const isSometimes = (s: Spec) => !!s.when && isRequired(s);

/** The sets of conditions, any one of which is enough. */
export const setsOf = (w: Conditions | undefined): When[] => (!w ? [] : Array.isArray(w) ? w : [w]);

/** The fields a set of conditions reads. */
export function readsOf(w: Conditions | undefined): string[] {
  const out: string[] = [];
  for (const set of setsOf(w)) for (const k of Object.keys(set)) if (!out.includes(k)) out.push(k);
  return out;
}

const among = (want: any, v: unknown) => (Array.isArray(want) ? want.includes(v) : want === v);

function holds(want: When[string], v: any): boolean {
  if (want === null || typeof want !== 'object' || Array.isArray(want)) return among(want, v);
  if (want.not !== undefined && among(want.not, v)) return false;
  const { above, atLeast, below, atMost } = want;
  if (above === undefined && atLeast === undefined && below === undefined && atMost === undefined)
    return true;
  if (v === null || typeof v !== typeof (above ?? atLeast ?? below ?? atMost)) return false;
  return (
    (above === undefined || v > above) &&
    (atLeast === undefined || v >= atLeast) &&
    (below === undefined || v < below) &&
    (atMost === undefined || v <= atMost)
  );
}

/** Stands for an output not computed yet. Any condition on it holds. */
export const UNKNOWN = Symbol('unknown') as any;

/** Stands for an output whose conditions all fail. */
export const UNMET = Symbol('unmet') as any;

/** Whether conditions hold. */
export function meets(w: Conditions | undefined, values: Partial<Values>): boolean {
  if (!w) return true;
  const all = (set: When) => {
    for (const k of Object.keys(set)) {
      const v = values[k];
      if (v === UNMET) return false;
      if (v !== UNKNOWN && !holds(set[k], v ?? null)) return false;
    }
    return true;
  };
  return Array.isArray(w) ? w.some(all) : all(w);
}

/** Whether the conditions in `when` hold for these inputs. */
export const applies = (s: Spec, values: Partial<Values>): boolean => meets(s.when, values);

/** Every set of changes a field can take, as `[input, value, change]`. Rules give `['', index, rule]`. */
export function changesOf(s: Spec): [string, string, Change][] {
  const out: [string, string, Change][] = [];
  const f = s.follows;
  if (!f) return out;
  if (Array.isArray(f)) {
    f.forEach((r, i) => {
      const { when: _w, ...c } = r;
      out.push(['', String(i), c]);
    });
    return out;
  }
  for (const k of Object.keys(f)) for (const v of Object.keys(f[k])) out.push([k, v, f[k][v]]);
  return out;
}

/** The field with one change applied. */
export function changed(s: Spec, c: Change): Spec {
  const out: any = { ...s, ...c };
  if (c.convert !== undefined && c.convert !== 'difference') {
    if (s.convert === undefined) delete out.convert;
    else out.convert = s.convert;
  }
  if (c.format !== undefined) {
    if (c.format !== 'plain' && c.unit === undefined) delete out.unit;
    if (c.format !== 'money' && c.currency === undefined) delete out.currency;
    if (c.format === 'plain') delete out.format;
  }
  if (c.unit === '') delete out.unit;
  return out;
}

/** The changes that apply for these values, in order. */
export function activeChanges(s: Spec, values: Partial<Values>): Change[] {
  const f = s.follows;
  const out: Change[] = [];
  if (!f) return out;
  if (Array.isArray(f)) {
    for (const r of f)
      if (meets(r.when, values)) {
        const { when: _w, ...c } = r;
        out.push(c);
      }
    return out;
  }
  for (const k of Object.keys(f)) {
    const v = String(values[k]);
    if (own(f[k], v)) out.push(f[k][v]);
  }
  return out;
}

/** The field as it stands for these inputs, with `follows` applied here and in its parts. */
export function resolve(s: Spec, values: Partial<Values>): Spec {
  let out = s;
  if (s.follows) for (const c of activeChanges(s, values)) out = changed(out, c);
  if (s.of?.follows) out = { ...out, of: resolve(s.of, values) };
  if (
    s.columns &&
    Object.keys(s.columns).some((c) => s.columns![c].follows || s.columns![c].when)
  ) {
    const columns = resolveAll(s.columns, values);
    for (const c of Object.keys(columns))
      if (!applies(columns[c], values)) columns[c] = { ...columns[c], off: true };
    out = { ...out, columns };
  }
  return out;
}

export function resolveAll(specs: Record<string, Spec>, values: Partial<Values>) {
  const out: Record<string, Spec> = {};
  for (const k of Object.keys(specs)) out[k] = resolve(specs[k], values);
  return out;
}

/** The fields that `follows` reads. */
export function followed(s: Spec): string[] {
  const f = s.follows;
  if (!f) return [];
  return Array.isArray(f) ? f.flatMap((r) => readsOf(r.when)) : Object.keys(f);
}

/** The inputs a field depends on. */
export function dependsOn(s: Spec): string[] {
  const out = [...readsOf(s.when), ...followed(s)];
  if (s.of) out.push(...dependsOn(s.of));
  for (const c of Object.keys(s.columns ?? {})) out.push(...dependsOn(s.columns![c]));
  return out;
}

/** The outputs that conditions on inputs read. */
export function computedReads(specs: Record<string, Spec>): string[] {
  const out: string[] = [];
  const walk = (s: Spec) => {
    for (const k of readsOf(s.when)) if (!own(specs, k) && !out.includes(k)) out.push(k);
    for (const c of Object.keys(s.columns ?? {})) walk(s.columns![c]);
  };
  for (const k of Object.keys(specs)) walk(specs[k]);
  return out;
}

/** Values to judge conditions by: inputs, with outputs not yet known left open. */
export function known(specs: Record<string, Spec>, outputs?: Partial<Values>): Values {
  const out: Values = {};
  for (const k of computedReads(specs))
    out[k] = outputs && outputs[k] !== undefined ? outputs[k]! : UNKNOWN;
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
