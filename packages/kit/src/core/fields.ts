// Fields describe one input or output. The same description drives the form,
// validation, the JSON Schema agents read, and the exported widget.

export type Scalar = number | string | boolean;
export type Row = Record<string, Scalar | null>;
export type Value = Scalar | null | Scalar[] | Row[];
export type Values = Record<string, Value>;

export type Kind = 'number' | 'text' | 'boolean' | 'choice' | 'date' | 'list' | 'table';
export type Format = 'plain' | 'money' | 'percent';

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
}
interface NumberOptions extends Common<number> {
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
}

export const LIMITS = {
  inputs: 32,
  outputs: 16,
  columns: 12,
  options: 60,
  text: 2000,
  textMax: 10_000,
  items: 200,
  itemsMax: 1000,
  examples: 10,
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
  /** An amount of money in whatever currency the person uses. */
  money: (o: Omit<NumberOptions, 'unit'>) =>
    make<number>({ kind: 'number', ...o, format: 'money' }),
  /** A percentage in points: 6 means 6%. */
  percent: (o: Omit<NumberOptions, 'unit'>) =>
    make<number>({ kind: 'number', ...o, format: 'percent' }),
  text: (o: Common<string> & { maxLength?: number; multiline?: boolean }) =>
    make<string>({ kind: 'text', ...o }),
  boolean: (o: Common<boolean>) => make<boolean>({ kind: 'boolean', ...o }),
  /** One of a fixed set. `options` maps each value to its label. */
  choice: <const K extends string>(o: Common<NoInfer<K>> & { options: Record<K, string> }) =>
    make<K>({ kind: 'choice', ...o }),
  /** A calendar date written `YYYY-MM-DD`. */
  date: (o: Common<string>) => make<string>({ kind: 'date', ...o }),
  /** A list of numbers or texts. `min` and `max` bound its length. */
  list: <T extends number | string>(
    o: Common<T[]> & { of: Field<T>; min?: number; max?: number },
  ) => make<T[]>({ kind: 'list', ...o, of: o.of.spec }),
  /** Rows of flat records. `min` and `max` bound the number of rows. */
  table: <C extends Record<string, Field<Scalar | null>>>(
    o: Common<Infer<C>[]> & { columns: C; min?: number; max?: number },
  ) => make<Infer<C>[]>({ kind: 'table', ...o, columns: specsOf(o.columns) } as Spec),
  /** A single value that may be absent. Absent reads as `null`. */
  optional: <T extends Scalar>(field: Field<T>) =>
    make<T | null>({ ...field.spec, optional: true }),
};

export const isScalar = (s: Spec) => s.kind !== 'list' && s.kind !== 'table';
export const maxItems = (s: Spec) => s.max ?? LIMITS.items;
export const maxText = (s: Spec) => s.maxLength ?? LIMITS.text;
/** Whether a caller must supply this input. */
export const isRequired = (s: Spec) => s.default === undefined && !s.optional;
