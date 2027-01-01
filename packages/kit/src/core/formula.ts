import type { Conditions, Fields, Grid, Infer, Spec, Values } from './fields';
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

/**
 * A point people drag, or move with the arrow keys, to change number inputs. With `rows`,
 * `x` and `y` name columns of that input table and every row gets a handle.
 */
export interface DragHandle {
  /** The input, or column of `rows`, that moving sideways sets. */
  x?: string;
  /** The input, or column of `rows`, that moving up and down sets. */
  y?: string;
  /** An input table whose rows each get a handle. */
  rows?: string;
  label?: string;
  /**
   * Where a handle with one axis sits on the other: a number, an input or output, or with
   * `rows` a column of the chart's table. Without it the handle follows the first line.
   */
  at?: number | string;
  /** Rounding while dragging. Defaults to the input's `step` or a round fraction of the axis. */
  step?: number;
}

/** What every declared view takes. */
interface ViewBase {
  /** The table output to draw. Heatmaps, networks, and charts from data also take a grid. */
  table: string;
  title?: string;
  /** Shows the view only while these conditions on inputs and outputs hold. */
  when?: Conditions;
  /** `true` shows the table under the view instead of folding it away. */
  open?: boolean;
}

export interface Chart extends ViewBase {
  type: 'line' | 'area' | 'bar' | 'scatter' | 'band';
  /** The column along the bottom. */
  x: string;
  /** One to four number columns. A band chart may have none. Empty columns are left out. */
  y: string[];
  /** `fit` leaves out zero when the values lie far from it. `log` spaces values by powers of ten. */
  scale?: 'fit' | 'log';
  /** `log` spaces a number `x` by powers of ten. */
  xScale?: 'log';
  /** Fixed `[low, high]` ends of the axes, so they hold still while a handle moves. */
  xRange?: [number, number];
  yRange?: [number, number];
  lines?: RefLine[];
  /** Band charts: up to three `[low, high]` pairs of number columns to shade. */
  bands?: [string, string][];
  /** Scatter and line charts: a column that colors points, or splits rows into lines, by group. */
  group?: string;
  /** Scatter charts: a column naming each point. */
  label?: string;
  /** Scatter charts: a number column that sizes each point. */
  size?: string;
  /** Scatter charts: a number column drawn as a line through the points. */
  trend?: string;
  /** Line and band charts: `step` holds each value until the next. */
  curve?: 'step';
  /** Line and band charts: up to two number columns drawn as points over the lines. */
  points?: string[];
  /** Bar and area charts: piles the series on one another. */
  stacked?: boolean;
  handles?: DragHandle[];
}

/**
 * A chart over a grid output, with series named by the data. The first column runs along the
 * bottom, or the row labels when the grid has them, and each other number column is a series.
 */
export interface GridChart extends ViewBase {
  type: 'line' | 'area' | 'bar' | 'scatter';
  scale?: 'fit' | 'log';
  xScale?: 'log';
  xRange?: [number, number];
  yRange?: [number, number];
  /** Horizontal lines at fixed values. */
  lines?: { y: number; label?: string }[];
  curve?: 'step';
  stacked?: boolean;
}

/** Spans of time as horizontal bars. */
export interface Timeline extends ViewBase {
  type: 'timeline';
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
}

/** Days laid out by month. */
export interface Calendar extends ViewBase {
  type: 'calendar';
  /** A date or datetime column. */
  date: string;
  /** A column naming what happens that day. */
  label?: string;
  /** A number column that shades each day. */
  value?: string;
  /** A column that colors days by group. */
  group?: string;
}

/**
 * Cells shaded by value. Over a grid every cell is shaded. Over a table give `x` and `y` for
 * one cell per row, or `x` and a list in `y` for one column of cells per series.
 */
export interface Heatmap extends ViewBase {
  type: 'heatmap';
  /** Table rows: the column along the bottom, or naming each row when `y` is a list. */
  x?: string;
  /** Table rows: the column down the side, or a list of number columns to shade. */
  y?: string | string[];
  /** Table rows with one `y`: the number column that shades the cell. */
  value?: string;
  /** Shades values below and above this one in two colors, as for correlations around 0. */
  center?: number;
  /** Fixed ends of the color scale. */
  range?: [number, number];
}

/** A running total built from rises and falls. */
export interface Waterfall extends ViewBase {
  type: 'waterfall';
  x: string;
  /** The number column of changes. */
  y: string;
  /**
   * A boolean column marking total rows, drawn from zero. A total row's `y` sets the total,
   * or when `null` takes the sum so far.
   */
  total?: string;
}

/**
 * Amounts moving between nodes, drawn as a Sankey diagram. Over a table give `from`, `to`,
 * and `value`. Over a grid, rows are sources and columns targets.
 */
export interface Flow extends ViewBase {
  type: 'flow';
  from?: string;
  to?: string;
  value?: string;
}

/** Nodes and the links between them, with cycles allowed. Takes the same data as `flow`. */
export interface Network extends ViewBase {
  type: 'network';
  from?: string;
  to?: string;
  /** A number column written on each link. */
  value?: string;
  /** A column that colors links by group. */
  group?: string;
}

/** Nested rectangles sized by value. */
export interface Treemap extends ViewBase {
  type: 'treemap';
  label: string;
  value: string;
  /** A column that gathers rectangles into larger ones. */
  group?: string;
}

/**
 * Rectangles placed to scale, with `x` and `y` at the top left corner and `y` growing down.
 */
export interface Layout extends ViewBase {
  type: 'layout';
  x: string;
  y: string;
  width: string;
  height: string;
  label?: string;
  group?: string;
  /** A column that splits rectangles into separate panels, such as sheets. */
  panel?: string;
  /** A boolean column marking rectangles cut out, drawn dashed. */
  cut?: string;
  /** The size of the area: numbers, or names of number inputs or outputs. */
  bounds?: [number | string, number | string];
  /**
   * An input table with the same `x` and `y` columns. Dragging rectangle `i` moves row `i`.
   * With `resize`, a corner handle also sets `width` and `height`.
   */
  drag?: string;
  resize?: boolean;
  step?: number;
}

/** Distributions side by side. */
export interface BoxPlot extends ViewBase {
  type: 'box';
  x: string;
  low: string;
  q1: string;
  median: string;
  q3: string;
  high: string;
  /** A column holding the outliers of each row as comma-separated numbers. */
  outliers?: string;
  scale?: 'fit' | 'log';
  lines?: RefLine[];
}

/** Overlaps among two to four sets. */
export interface Venn extends ViewBase {
  type: 'venn';
  /** One boolean column per set. Each row is the region inside exactly the sets marked true. */
  sets: string[];
  value: string;
}

/** A hierarchy, such as a decision tree. */
export interface Tree extends ViewBase {
  type: 'tree';
  /** The column naming each node. Names are unique. */
  label: string;
  /** The column naming each node's parent; empty or `null` at the root. */
  parent: string;
  /** A column shown beside each node. */
  value?: string;
  /** A column written on the branch into each node. */
  edge?: string;
  group?: string;
  /** A boolean column marking the nodes on the chosen path. */
  chosen?: string;
}

/** Every declared view. */
export type AnyChart =
  | Chart
  | GridChart
  | Timeline
  | Calendar
  | Heatmap
  | Waterfall
  | Flow
  | Network
  | Treemap
  | Layout
  | BoxPlot
  | Venn
  | Tree;

/**
 * Which output leads. A name is an output whose value names the leading output; that output
 * itself is hidden. A map picks by the value of an input or output: `{ from: { c: 'inF' } }`.
 * `false` shows every result alike.
 */
export type Lead = string | false | Record<string, Record<string, string>>;

/** Inputs of which a caller gives exactly `count`; the formula works out the rest. */
export interface Solve {
  inputs: string[];
  /**
   * A number, or a count for each value of one choice or boolean input. In a map, 0 turns
   * the group off for that value.
   */
  count: number | Record<string, Record<string, number>>;
}

/** One stage of a longer form. */
export interface Step {
  title: string;
  help?: string;
  inputs: string[];
  /** Outputs to show with this stage. */
  outputs?: string[];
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
export type Given<I> = {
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
  /** Named stages of the form, shown one at a time. */
  steps?: Step[];
  /** `canvas` leads with the diagram and puts the form below it. */
  layout?: 'canvas';
}

/**
 * A property every result must have. Return `true` when it holds, or `false` or a message
 * saying what is wrong.
 */
export type Property<I = Values, O = Values> = (outputs: O, inputs: I) => boolean | string;

export interface Definition<I extends Fields, O extends Fields> extends Omit<Meta, 'chart'> {
  /** One view, or up to four drawn in order. */
  chart?: AnyChart | AnyChart[];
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
  /** The views after the first, when a definition lists several. */
  moreCharts?: AnyChart[];
}

export interface Formula<I = any, O = any> {
  spec: Specs;
  compute: (inputs: Values) => Values;
  checks?: Record<string, Property>;
  /** Carries the types of inputs and outputs only. */
  readonly types?: { inputs: I; outputs: O };
}

export function defineFormula<I extends Fields, O extends Fields>(
  def: Definition<I, O>,
): Formula<Infer<I>, Infer<O>> {
  const { inputs, outputs, compute, examples, refusals, checks, probes, chart, ...meta } = def;
  return {
    spec: {
      ...meta,
      ...(chart === undefined
        ? {}
        : Array.isArray(chart)
          ? { chart: chart[0], moreCharts: chart.slice(1) }
          : { chart }),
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
