import type { Fields, Infer, Spec, Values } from './fields';
import { specsOf } from './fields';

export interface Chart {
  type: 'line' | 'bar';
  /** The table output to draw. */
  table: string;
  /** The column along the bottom. */
  x: string;
  /** One to four number columns. */
  y: string[];
  title?: string;
  /** `fit` leaves out zero when the values lie far from it. `log` spaces values by powers of ten. */
  scale?: 'fit' | 'log';
}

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
  [K in keyof O]?: O[K] extends (infer R)[] ? (R extends object ? Partial<R>[] : O[K]) : O[K];
};

/** Given inputs may leave out table cells that are optional or have a default. */
type Given<I> = {
  [K in keyof I]?: I[K] extends (infer R)[] ? (R extends object ? Partial<R>[] : I[K]) : I[K];
};

export interface Example<I = Values, O = Values> {
  /** A few words naming the case. */
  title: string;
  inputs: Given<I>;
  /** Expected results. Name at least one. */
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
  chart?: Chart;
  headline?: Lead;
  solve?: Solve;
}

export interface Definition<I extends Fields, O extends Fields> extends Meta {
  inputs: I;
  /** The first output is the headline result. */
  outputs: O;
  compute: (inputs: Infer<I>) => Infer<O>;
  examples: Example<Infer<I>, Infer<O>>[];
  refusals?: { inputs: Given<Infer<I>>; message?: string }[];
}

/** Everything about a formula except its code. */
export interface Specs extends Meta {
  inputs: Record<string, Spec>;
  outputs: Record<string, Spec>;
  examples: Example[];
  refusals: Refusal[];
}

export interface Formula {
  spec: Specs;
  compute: (inputs: Values) => Values;
}

export function defineFormula<I extends Fields, O extends Fields>(def: Definition<I, O>): Formula {
  const { inputs, outputs, compute, examples, refusals, ...meta } = def;
  return {
    spec: {
      ...meta,
      inputs: specsOf(inputs),
      outputs: specsOf(outputs),
      examples: examples as unknown as Example[],
      refusals: (refusals ?? []) as Refusal[],
    },
    compute: compute as unknown as (inputs: Values) => Values,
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
