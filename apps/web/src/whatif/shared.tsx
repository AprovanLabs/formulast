import {
  formatValue,
  type Grid,
  holdsNull,
  isScalar,
  prepare,
  problem,
  type Row,
  type Spec,
  type Value,
  type Values,
  withDefaults,
  writeDuration,
} from 'formulast';
import { fileOf, type Loaded } from 'formulast/runtime';
import { type Point, type Stopped, shared, unitName, type WhatIf } from 'formulast/whatif';
import { Action, FieldInput } from 'formulast/whatif/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { analyse, run } from '../engine';
import { download } from '../files';
import { plural } from '../parts';

export interface Props {
  f: Loaded;
  /** The calculator's inputs, every one filled in. */
  now: Values;
  /** The calculator's results, once known. */
  outs: Partial<Values>;
  load: (inputs: Values) => void;
  /** Whether this view is on screen. */
  active: boolean;
}

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const full = (f: Loaded, v: Partial<Values>, outs?: Partial<Values>) =>
  withDefaults(f.inputs, v, outs);

/** The calculator's results for these inputs. */
export function useOuts(f: Loaded, now: Values): Partial<Values> {
  const [outs, set] = useState<Partial<Values>>(f.initial.ok ? f.initial.outputs : {});
  useEffect(() => {
    let live = true;
    if (prepare(f.inputs, now).ok) run(f.program, now).then((r) => live && r.ok && set(r.outputs));
    return () => {
      live = false;
    };
  }, [f, now]);
  return outs;
}

export interface Done<T> {
  result: T;
  /** What was asked, and from which inputs. */
  q: WhatIf;
  base: Values;
  trace: Point[];
  mixed: string[];
  /** The inputs each run used, and the outputs its fields depend on. */
  used: Values[];
  reads: Values[];
}

/** Runs one analysis at a time. A newer one replaces the one under way. */
export function useAnalysis<T>(f: Loaded) {
  const [state, set] = useState<{ busy: boolean; done?: Done<T>; error?: string }>({
    busy: false,
  });
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);
  const start = async (base: Values, q: WhatIf) => {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    set((s) => ({ ...s, busy: true, error: undefined }));
    const trace: Point[] = [];
    const r = await analyse(f, base, q, { signal: c.signal, trace });
    if (c.signal.aborted) return;
    if (r.ok) {
      const { result, mixed, used, reads } = r;
      set({ busy: false, done: { result: result as T, q, base, trace, mixed, used, reads } });
    } else set((s) => ({ ...s, busy: false, error: r.error }));
  };
  const stop = () => {
    ctl.current?.abort();
    set((s) => ({ ...s, busy: false }));
  };
  return { ...state, start, stop };
}

/** Starts an analysis shortly after its inputs settle. */
export function useSoon(key: string | null, go: () => void, wait = 350) {
  const latest = useRef(go);
  latest.current = go;
  const delay = useRef(wait);
  delay.current = wait;
  useEffect(() => {
    if (key === null) return;
    const t = setTimeout(() => latest.current(), delay.current);
    return () => clearTimeout(t);
  }, [key]);
}

export function Pick({
  label,
  value,
  options,
  specs,
  onChange,
  none,
}: {
  label: string;
  value: string;
  options: string[];
  specs: Record<string, Spec>;
  onChange: (k: string) => void;
  none?: string;
}) {
  const id = useId();
  return (
    <div className="fx-field">
      <label className="fx-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="fx-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {none !== undefined && <option value="">{none}</option>}
        {options.map((k) => (
          <option key={k} value={k}>
            {specs[k].label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** What is wrong with a typed value, as a sentence. */
export function wrong(s: Spec, v: Value | undefined, bounded = true): string | undefined {
  if (typeof v === 'number' && Number.isNaN(v))
    return s.format === 'duration' ? 'Enter a duration such as 1 h 30 min.' : 'Enter a number.';
  if (v === '' && s.kind !== 'text') return 'Enter a value.';
  const p = problem(s, v, bounded);
  return p ? `${p[0].toUpperCase()}${p.slice(1)}.` : undefined;
}

/** A field for one value of another field, under a new label. */
export function Entry({
  spec,
  label,
  value,
  onChange,
  free,
  optional,
  placeholder,
}: {
  spec: Spec;
  label: string;
  value: Value;
  onChange: (v: Value) => void;
  /** Ignores the field's bounds, as for a wanted output. */
  free?: boolean;
  optional?: boolean;
  placeholder?: string;
}) {
  const s: Spec = {
    ...spec,
    label,
    help: undefined,
    optional,
    follows: undefined,
    when: undefined,
    ...(spec.format === 'seed' ? { format: undefined } : {}),
    ...(free ? { min: undefined, max: undefined, integer: false } : {}),
  };
  return (
    <FieldInput
      spec={s}
      value={value}
      onChange={onChange}
      error={wrong(s, value, !free)}
      placeholder={placeholder}
    />
  );
}

/** A value short enough for a table cell. */
export function brief(s: Spec, v: Value | undefined): string {
  if (v === null && holdsNull(s)) return 'null';
  if (v === null || v === undefined) return '—';
  if (s.syntax !== undefined && typeof v === 'string' && v.trim().includes('\n'))
    return plural(v.trim().split('\n').length, 'line');
  if (isScalar(s)) {
    const t = formatValue(s, v);
    return t.length > 120 ? `${t.slice(0, 119)}…` : t;
  }
  if (s.kind === 'json') return 'JSON';
  if (s.kind === 'grid') return plural((v as Grid).rows.length, 'row');
  if (s.kind === 'table') return plural((v as unknown[]).length, 'row');
  const t = formatValue(s, v);
  return t.length > 60 ? plural((v as unknown[]).length, 'value') : t || '—';
}

/** A signed difference. */
export function delta(s: Spec, d: number): string {
  const sign = d > 0 ? '+' : '−';
  const a = Math.abs(d);
  if (d === 0) return 'No change';
  if (s.kind === 'date') return `${sign}${plural(a, 'day')}`;
  if (s.kind === 'time' || s.kind === 'datetime') return sign + writeDuration(a);
  const t = formatValue(s, a);
  if (t === formatValue(s, 0)) return 'No change';
  return sign + (s.format === 'percent' ? t.replace('%', ' pts') : t);
}

export function Trouble({ error, stopped }: { error?: string; stopped?: Stopped }) {
  return (
    <>
      {error && (
        <p className="fx-failed" role="alert">
          {error}
        </p>
      )}
      {stopped && (
        <p className="wi-warn" role="status">
          {stopped.message}
        </p>
      )}
    </>
  );
}

/** A field's label with its unit, as a CSV header writes it. */
/** The unit of one row's field among rows measured differently. */
const unitAmong = (s: Spec) => unitName(s) ?? (s.format === 'money' ? 'USD' : undefined);

export const titled = (s: Spec, among = false) => {
  const u = among ? unitAmong(s) : unitName(s);
  return u ? `${s.label} (${u})` : s.label;
};

/** A value in its own row's field, naming that field when labels vary down the column. */
export function own(s: Spec, named: boolean, v: Value | undefined): string {
  const t = brief(s, v);
  return named && v !== null && v !== undefined ? `${t} (${s.label})` : t;
}
export const relabelled = (all: (Spec | undefined)[]) =>
  new Set(all.filter((s) => !!s).map((s) => s.label)).size > 1;

/**
 * CSV columns for one field across rows. When its unit or label varies, a second
 * column beside the values names it.
 */
export function column(
  key: string,
  base: Spec,
  each: (Spec | undefined)[],
): {
  columns: Record<string, Spec>;
  cell: (i: number, v: Value | undefined) => Record<string, Value | undefined>;
} {
  const { spec, mixed } = shared(
    base,
    each.filter((s) => !!s),
  );
  if (!mixed) return { columns: { [key]: spec }, cell: (_, v) => ({ [key]: v }) };
  const live = each.filter((s) => !!s);
  const relabel = live.some((s) => s.label !== live[0].label);
  const tag = `${key}#`;
  return {
    columns: {
      [key]: relabel ? { ...spec, format: undefined, unit: undefined, currency: undefined } : spec,
      [tag]: { kind: 'text', label: `${spec.label}: ${relabel ? 'measure' : 'unit'}` },
    },
    cell: (i, v) => {
      const s = each[i];
      return {
        [key]: v,
        [tag]:
          !s || v === null || v === undefined
            ? null
            : relabel
              ? titled(s, true)
              : (unitAmong(s) ?? null),
      };
    },
  };
}

/** Saves rows as a CSV file. */
export function Download({
  f,
  name,
  columns,
  rows,
}: {
  f: Loaded;
  name: string;
  columns: Record<string, Spec>;
  rows: Record<string, Value | undefined>[];
}) {
  const save = () => {
    const cols: Record<string, Spec> = {};
    for (const [k, c] of Object.entries(columns))
      cols[k] = {
        kind: c.kind,
        label: c.label,
        format: c.format,
        unit: c.unit ?? c.currency,
      };
    const cells = rows.map((r) =>
      Object.fromEntries(
        Object.keys(cols).map((k) => {
          const v = r[k];
          return [
            k,
            v === undefined ? null : v !== null && typeof v === 'object' ? JSON.stringify(v) : v,
          ];
        }),
      ),
    ) as Row[];
    const spec: Spec = { kind: 'table', label: name, columns: cols };
    const file = fileOf(
      { id: f.id, inputs: {}, outputs: { [name]: spec } },
      {},
      { [name]: cells },
      name,
    );
    if (file) download(file);
  };
  return <Action label="Download CSV" run={save} />;
}
