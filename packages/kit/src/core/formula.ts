import type { Fields, Grid, Infer, Spec, Values } from './fields';
import { specsOf } from './fields';

/**
 * A dashed reference line across a chart. Give `y` for a horizontal one or `x` for a vertical
 * one: a fixed number, or the name of an input or output that holds the position.
 */
export interface RefLine {
  x?: number | string;
  y?: number | string;
  label?: string;
}

export interface Chart {
  type: 'line' | 'bar' | 'scatter' | 'band';
  /** The table output to draw. */
  table: string;
  /** The column along the bottom. */
  x: string;
  /** One to four number columns. A band chart may have none. */
  y: string[];
  title?: string;
  /** `fit` leaves out zero when the values lie far from it. `log` spaces values by powers of ten. */
  scale?: 'fit' | 'log';
  /** `log` spaces a number `x` by powers of ten. */
  xScale?: 'log';
  lines?: RefLine[];
  /** Band charts: up to three `[low, high]` pairs of number columns to shade. */
  bands?: [string, string][];
  /** Scatter charts: a column that colors points by group. */
  group?: string;
  /** Scatter charts: a column naming each point. */
  label?: string;
  /** Scatter charts: a number column that sizes each point. */
  size?: string;
  /** Scatter charts: a number column drawn as a line through the points. */
  trend?: string;
}

/** Spans of time as horizontal bars. */
export interface Timeline {
  type: 'timeline';
  table: string;
  /** The column naming each span. */
  label: string;
  /**
   * Columns of one kind: date, time, datetime, or number. A date `end` includes that day,
   * and a time `end` before `start` runs past midnight.
   */
  start: string;
  end: string;
  /** A column that puts several spans on one row. */
  lane?: string;
  /** A column that colors spans by group. */
  group?: string;
  /** Vertical lines, each with `x`. */
  lines?: RefLine[];
  title?: string;
}

/** Days laid out by month. */
export interface Calendar {
  type: 'calendar';
  table: string;
  /** A date or datetime column. */
  date: string;
  /** A column naming what happens that day. */
  label?: string;
  /** A number column that shades each day. */
  value?: string;
  /** A column that colors days by group. */
  group?: string;
  title?: string;
}

/** Every declared view. */
export type AnyChart = Chart | Timeline | Calendar;

/**
 * Which output leads. A name is an output whose value names the leading output; that output
 * itself is hidden. A map picks by the value of an input or output: `{ from: { c: 'inF' } }`.
 */
export type Lead = string | Record<string, Record<string, string>>;

/** Inputs of which a caller gives exactly `count`; the formula works out the rest. */
export interface Solve {
  inputs: string[];
  count: number;
}

/** Expected results may name only some columns of a table. */
type Expected<O> = {
  [K in keyof O]?: O[K] extends (infer R)[]
    ? R extends object
      ? Partial<R>[]
      : O[K]
    : O[K] extends Grid<any>
      ? Partial<O[K]>
      : O[K];
};

/** Given inputs may leave out table cells that are optional or have a default. */
type Given<I> = {
  [K in keyof I]?: I[K] extends (infer R)[] ? (R extends object ? Partial<R>[] : I[K]) : I[K];
};

export interface Example<I = Values, O = Values> {
  /** A few words naming the case. */
  title: string;
  inputs: Given<I>;
  /** Expected results. Name at least one, or pass `{}` when the formula has `checks`. */
  outputs: Expected<O>;
  /** Allowed difference for numbers. Defaults to a millionth of the value. */
  tolerance?: number;
}

export interface Refusal {
  /** Inputs that must be refused. */
  inputs: Values;
  /** Text the message contains. */
  message?: string;
}

export interface Source {
  title: string;
  url?: string;
}

export interface Meta {
  /** What people call it, in sentence case. Up to 60 characters. */
  title: string;
  /** One sentence, up to 140 characters, that says what it works out. */
  summary: string;
  /** A short paragraph: when to use it, what it assumes, and its limits. */
  about: string;
  /** Other names and search words. */
  tags: string[];
  /** The math in plain text, one relation per line. */
  equation?: string;
  sources?: Source[];
  /** A caution shown with results, for health, safety, legal, or money topics. */
  caution?: string;
  chart?: AnyChart;
  headline?: Lead;
  solve?: Solve;
}

/**
 * A property every result must have. Return `true` when it holds, or `false` or a message
 * saying what is wrong.
 */
export type Property<I = Values, O = Values> = (outputs: O, inputs: I) => boolean | string;

export interface Definition<I extends Fields, O extends Fields> extends Meta {
  inputs: I;
  /** The first output is the headline result. */
  outputs: O;
  compute: (inputs: Infer<I>) => Infer<O>;
  examples: Example<Infer<I>, Infer<O>>[];
  refusals?: { inputs: Given<Infer<I>>; message?: string }[];
  /** Named properties the build tests on every example and edge case. */
  checks?: Record<string, Property<Infer<I>, Infer<O>>>;
  /**
   * Extra inputs the build tries over the first example, such as a worst case. Each must
   * compute or be refused.
   */
  probes?: Given<Infer<I>>[];
}

/** Everything about a formula except its code. */
export interface Specs extends Meta {
  inputs: Record<string, Spec>;
  outputs: Record<string, Spec>;
  examples: Example[];
  refusals: Refusal[];
  /** Names of the declared checks. */
  checks?: string[];
  probes?: Partial<Values>[];
}

export interface Formula {
  spec: Specs;
  compute: (inputs: Values) => Values;
  checks?: Record<string, Property>;
}

export function defineFormula<I extends Fields, O extends Fields>(def: Definition<I, O>): Formula {
  const { inputs, outputs, compute, examples, refusals, checks, probes, ...meta } = def;
  return {
    spec: {
      ...meta,
      inputs: specsOf(inputs),
      outputs: specsOf(outputs),
      examples: examples as unknown as Example[],
      refusals: (refusals ?? []) as Refusal[],
      ...(checks ? { checks: Object.keys(checks) } : {}),
      ...(probes ? { probes: probes as Partial<Values>[] } : {}),
    },
    compute: compute as unknown as (inputs: Values) => Values,
    ...(checks ? { checks: checks as unknown as Record<string, Property> } : {}),
  };
}

export class Refused extends Error {
  field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.field = field;
  }
}

/** Stops with a message for the person, such as "The end date must come after the start." */
export function refuse(message: string, field?: string): never {
  throw new Refused(message, field);
}

export type Outcome =
  { ok: true; outputs: Values } | { ok: false; error: string; field?: string; fault?: boolean };
