import { type ComponentType, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { initialInputs, leadOf, pointerOf, prepare, problem, resolved } from '../core/evaluate';
import {
  applies,
  type Grid,
  holdsNull,
  isBlock,
  type Spec,
  type Value,
  type Values,
} from '../core/fields';
import { formatValue } from '../core/format';
import { BRIDGE, type FrameInputs, OPEN_MS, type Shown } from '../runtime/bridge';
import { downloadKind, FILE_TYPES } from '../runtime/files';
import type { RunResult } from '../runtime/run';
import { edit, formOf } from './edit';
import { Action, type Around, AroundContext, useAround } from './host';
import { FieldInput } from './inputs';
import { Chart, Code, Figures, GridTable, Headline, Note, Section, Table } from './pieces';

export type { Shown };

/** What a custom view in `view.tsx` receives. It replaces the results area. */
export interface ViewProps<I = Record<string, any>, O = Record<string, any>> {
  inputs: I;
  outputs: O;
  spec: Shown;
  /** Changes one input, as if the person had typed it. */
  set: (name: string, value: Value) => void;
  /** The standard results, to reuse above or below your own. */
  standard: ReactNode;
}

type Call = (op: string, args: Record<string, unknown>, o?: { callMs: number }) => Promise<any>;

const hostCall: Call = (op, args, o) => (window as any).__patchwork.call(BRIDGE, op, args, o);

const empty = (s: Spec, v: Value | undefined) =>
  (v === null && !holdsNull(s)) ||
  v === undefined ||
  (s.kind !== 'json' && Array.isArray(v) && !v.length) ||
  (s.kind === 'grid' && !(v as Grid).rows.length) ||
  (s.syntax !== undefined && v === '');

/** The outputs worth showing for one run, headline first. */
function present(spec: Shown, outputs: Values, inputs: Values = {}) {
  const head = leadOf(spec, inputs, outputs);
  const pointer = pointerOf(spec);
  const keys = Object.keys(spec.outputs).filter(
    (k) => k !== pointer && !spec.outputs[k].hidden && !empty(spec.outputs[k], outputs[k]),
  );
  return { head, keys: head ? [head, ...keys.filter((k) => k !== head)] : keys };
}

const show = (spec: Shown, outputs: Values, k: string, head?: string) => {
  const s = spec.outputs[k];
  const t = formatValue(s, outputs[k]);
  const lines = k === head && s.kind === 'text' && t.trim().includes('\n');
  return (
    <span data-output={k} data-lines={lines || undefined}>
      {t}
    </span>
  );
};

/** A list on one line, or one item per line when items are long or hold commas themselves. */
function Items({ spec, items }: { spec: Spec; items: Value[] }) {
  const texts = items.map((v) => formatValue(spec.of!, v));
  const apart =
    spec.of!.kind === 'text' &&
    items.length > 1 &&
    texts.some((t) => /[,;\n]/.test(t) || t.length > 24);
  if (!apart) return <p className="fx-list">{texts.join(', ')}</p>;
  return (
    <ul className="fx-list fx-items">
      {texts.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ul>
  );
}

/** The text of a block output exactly as it is. */
const rawOf = (s: Spec, v: Value) => (s.kind === 'json' ? JSON.stringify(v, null, 2) : String(v));

/** Copy and download for one output. */
function Tools({ name, spec, value }: { name: string; spec: Spec; value: Value }) {
  const { copy, save, kindOf } = useAround();
  const kind = kindOf?.(name);
  const text = spec.kind === 'json' || spec.syntax !== undefined;
  if (!(text && copy) && !(kind && save)) return null;
  return (
    <div className="fx-acts">
      {text && copy && (
        <Action label="Copy" done="Copied" name={spec.label} run={() => copy(rawOf(spec, value))} />
      )}
      {kind && save && (
        <Action
          label={`Download ${FILE_TYPES[kind][0].toUpperCase()}`}
          done="Downloaded"
          name={spec.label}
          run={() => save(name)}
        />
      )}
    </div>
  );
}

function Block({ spec, value }: { spec: Spec; value: Value }) {
  if (spec.kind === 'table') return <Table columns={spec.columns!} rows={value as any} />;
  if (spec.kind === 'grid') return <GridTable spec={spec} grid={value as Grid} />;
  if (spec.kind === 'list') return <Items spec={spec} items={value as Value[]} />;
  const text = rawOf(spec, value);
  if (spec.syntax === 'svg')
    return (
      <>
        <img
          className="fx-svg"
          alt={spec.label}
          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`}
        />
        <details className="fx-more">
          <summary>Show SVG source</summary>
          <Code text={text} label={spec.label} />
        </details>
      </>
    );
  return <Code text={text} label={spec.label} />;
}

/** How many inputs and secondary results a compact widget shows. */
const COMPACT = { inputs: 4, figures: 2 };

/** The leading result and a couple more, for a compact widget. */
function Glance({ spec, outputs, inputs }: { spec: Shown; outputs: Values; inputs: Values }) {
  const { head, keys } = present(spec, outputs, inputs);
  const single = keys.filter((k) => !isBlock(spec.outputs[k]));
  if (!single.length) return <Results spec={spec} outputs={outputs} inputs={inputs} />;
  const lead = head ?? single[0];
  return (
    <>
      <Headline label={spec.outputs[lead].label} value={show(spec, outputs, lead, lead)} />
      <Figures
        items={single
          .filter((k) => k !== lead && formatValue(spec.outputs[k], outputs[k]).length <= 24)
          .slice(0, COMPACT.figures)
          .map((k) => ({ label: spec.outputs[k].label, value: show(spec, outputs, k) }))}
      />
    </>
  );
}

/** The standard results for any formula. Empty outputs are left out. */
export function Results({
  spec,
  outputs,
  inputs,
}: {
  spec: Shown;
  outputs: Values;
  inputs?: Values;
}) {
  const around = useAround().inputs;
  const given = inputs ?? around;
  const { head, keys } = present(spec, outputs, given);
  const single = keys.filter((k) => !isBlock(spec.outputs[k]));
  const many = keys.filter((k) => isBlock(spec.outputs[k]));
  const t = spec.chart?.table;
  const chart =
    t && spec.outputs[t] && !empty(spec.outputs[t], outputs[t]) ? spec.chart : undefined;
  if (!keys.length && !chart) return <p className="fx-muted">No results.</p>;
  return (
    <>
      {head && (
        <Headline
          label={spec.outputs[head].label}
          value={show(spec, outputs, head, head)}
          note={spec.outputs[head].help}
        />
      )}
      <Figures
        items={single
          .filter((k) => k !== head)
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: show(spec, outputs, k),
          }))}
      />
      {chart && (
        <Section title={chart.title}>
          <Chart
            chart={chart}
            columns={spec.outputs[chart.table].columns!}
            rows={outputs[chart.table] as any}
            values={{ ...given, ...outputs }}
          />
        </Section>
      )}
      {many.map((k) => {
        const s = spec.outputs[k];
        const body = <Block spec={s} value={outputs[k]} />;
        const tools = <Tools name={k} spec={s} value={outputs[k]} />;
        return chart?.table === k ? (
          <details key={k} className="fx-more">
            <summary>Show {s.label.toLowerCase()}</summary>
            {body}
            {tools}
          </details>
        ) : (
          <section key={k} className="fx-section" data-block={k}>
            <div className="fx-head">
              <h3>{s.label}</h3>
              {tools}
            </div>
            {body}
          </section>
        );
      })}
    </>
  );
}

const asText = (specs: Record<string, Spec>, out: Values, keys: string[]) =>
  keys
    .map(
      (k) =>
        `${specs[k].label}:${isBlock(specs[k]) && specs[k].kind !== 'list' ? '\n' : ' '}${formatValue(specs[k], out[k])}`,
    )
    .join('\n');

/** Checks the form. JSON that can't be read must not fall back to its default. */
const check = (specs: Record<string, Spec>, values: Values) => {
  const k = Object.keys(specs).find(
    (k) => specs[k].kind === 'json' && values[k] === undefined && applies(specs[k], values),
  );
  return k
    ? ({ ok: false, error: 'Enter valid JSON.', field: k } as const)
    : prepare(specs, values);
};

export function FormulaWidget({
  spec,
  view: View,
  start,
  call = hostCall,
}: {
  spec: Shown;
  view?: ComponentType<ViewProps>;
  start: Partial<FrameInputs>;
  call?: Call;
}) {
  const opening = () => ({ ...initialInputs(spec), ...start.inputs });
  const [values, setValues] = useState<Values>(opening);
  const [result, setResult] = useState<RunResult | null>(null);
  const [good, setGood] = useState<{ inputs: Values; outputs: Values } | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const seen = useRef(start.revision);
  const touched = useRef<string[]>([]);
  const latest = useRef(start);
  latest.current = start;

  useEffect(() => {
    if (seen.current === start.revision) return;
    seen.current = start.revision;
    touched.current = [];
    setValues({ ...initialInputs(spec), ...latest.current.inputs });
  }, [start.revision, spec]);

  // One run at a time; only the newest inputs wait behind it.
  const queue = useRef<{ busy: boolean; next: Values | null; live: boolean }>({
    busy: false,
    next: null,
    live: true,
  });
  useEffect(() => {
    const q = queue.current;
    q.live = true;
    return () => {
      q.live = false;
    };
  }, []);

  const ready = check(spec.inputs, values);
  useEffect(() => {
    const q = queue.current;
    const now = check(spec.inputs, values);
    if (!now.ok) {
      q.next = null;
      return;
    }
    q.next = now.inputs;
    if (q.busy) return;
    q.busy = true;
    (async () => {
      while (q.next && q.live) {
        const inputs = q.next;
        q.next = null;
        let r: RunResult;
        try {
          r = await call('run', { inputs });
        } catch {
          r = { ok: false, kind: 'internal', error: 'This formula could not run. Try again.' };
        }
        if (!q.live) break;
        setResult(r);
        if (r.ok) setGood({ inputs, outputs: r.outputs });
      }
      q.busy = false;
    })();
  }, [values, spec, call]);

  const set = (k: string, v: Value) => {
    const before = touched.current;
    touched.current = [...before.filter((t) => t !== k), k];
    setValues((old) => edit(spec, old, k, v, before));
  };
  const { specs: form, keys } = useMemo(() => formOf(spec.inputs, values), [spec, values]);
  const shown = useMemo(() => (good ? resolved(spec, good.inputs) : spec), [spec, good]);
  const errorOf = (k: string) => {
    const s = form[k];
    const v = values[k];
    if (typeof v === 'number' && Number.isNaN(v))
      return s.format === 'duration' ? 'Enter a duration such as 1 h 30 min.' : 'Enter a number.';
    if (s.kind === 'date' && v === '') return 'Enter a date.';
    if (s.kind === 'time' && v === '') return 'Enter a time.';
    if (s.kind === 'datetime' && v === '') return 'Enter a date and time.';
    if (s.kind === 'json' && v === undefined) return 'Enter valid JSON.';
    if (s.kind === 'grid' && (v as Grid)?.rows.some((r) => r.some((c) => Number.isNaN(c))))
      return 'Enter a number in every cell.';
    const p = problem(s, v);
    if (p) return `${p[0].toUpperCase()}${p.slice(1)}.`;
    return result && !result.ok && result.field === k ? result.error : undefined;
  };

  let basic = keys.filter((k) => !form[k].advanced);
  let extra = keys.filter((k) => form[k].advanced);
  const group = spec.solve;
  const compact = !!start.compact;
  const field = (k: string) => (
    <FieldInput
      key={k}
      name={k}
      spec={compact ? { ...form[k], help: undefined } : form[k]}
      value={values[k]}
      onChange={(v) => set(k, v)}
      error={errorOf(k)}
      placeholder={group?.inputs.includes(k) ? 'Blank to solve' : undefined}
    />
  );
  // Tables of three or more columns get the full width, with results below. Charts, views,
  // and broad results do too until the side column is roomy enough for them.
  const cols = (s: Spec) =>
    s.kind === 'table' ? Object.keys(s.columns!).length : s.kind === 'grid' ? 5 : 0;
  const wide = Object.values(spec.inputs).some((s) => cols(s) > 2)
    ? 'always'
    : spec.chart ||
        View ||
        Object.values(spec.outputs).some((s) => !s.hidden && (cols(s) > 4 || s.syntax))
      ? 'narrow'
      : undefined;
  if (compact) {
    const few = basic.slice(0, Math.max(COMPACT.inputs, group?.inputs.length ?? 0));
    // An input left out comes back when it needs attention.
    basic = keys.filter((k) => few.includes(k) || errorOf(k));
    extra = [];
  }
  const failed = !ready.ok
    ? 'Check the highlighted input.'
    : result && !result.ok
      ? result.field && (compact ? basic : keys).includes(result.field)
        ? 'Check the highlighted input.'
        : result.error
      : null;
  const extraOpen = open || extra.some((k) => errorOf(k));
  const live = !!good && !compact;
  const around: Around = {
    inputs: good?.inputs ?? {},
    outputs: good?.outputs ?? {},
    copy: start.copy && live ? (text) => call('copy', { text }) : undefined,
    save: start.files && live ? (field) => call('save', { field }) : undefined,
    kindOf: (field) => downloadKind(spec, good?.inputs ?? {}, good?.outputs ?? {}, field),
    open: start.files ? (field) => call('open', { field }, { callMs: OPEN_MS }) : undefined,
  };

  return (
    <AroundContext.Provider value={around}>
      <div
        className="fx"
        data-wide={compact ? undefined : wide}
        data-compact={compact || undefined}
      >
        {start.titled && <h2 className="fx-title">{spec.title}</h2>}
        <div className="fx-body">
          <form className="fx-form" onSubmit={(e) => e.preventDefault()} noValidate>
            {group && (
              <p className="fx-help fx-group">
                Fill in any {group.count} of {group.inputs.map((k) => form[k].label).join(', ')}.
                The rest is worked out.
              </p>
            )}
            <div className="fx-fields">{basic.map(field)}</div>
            {extra.length > 0 && (
              <details
                className="fx-more"
                open={extraOpen}
                onToggle={(e) => setOpen(e.currentTarget.open)}
              >
                <summary>More options</summary>
                <div className="fx-fields">{extra.map(field)}</div>
              </details>
            )}
          </form>
          <section className="fx-results" aria-label="Results" aria-live="polite">
            {failed && (
              <p className="fx-failed" role="alert">
                {failed}
              </p>
            )}
            {!good && !failed && <p className="fx-muted">Calculating…</p>}
            {good && (
              <div className="fx-out" data-stale={failed ? true : undefined}>
                {compact ? (
                  <Glance spec={shown} {...good} />
                ) : View ? (
                  <View
                    inputs={good.inputs}
                    outputs={good.outputs}
                    spec={shown}
                    set={set}
                    standard={<Results spec={shown} {...good} />}
                  />
                ) : (
                  <Results spec={shown} {...good} />
                )}
              </div>
            )}
            {spec.caution && <Note>{spec.caution}</Note>}
            {start.copy &&
              good &&
              !failed &&
              present(shown, good.outputs, good.inputs).keys.length > 0 && (
                <button
                  type="button"
                  className="fx-link fx-copy"
                  onClick={() =>
                    call('copy', {
                      text: asText(
                        shown.outputs,
                        good.outputs,
                        present(shown, good.outputs, good.inputs).keys,
                      ).slice(0, 200_000),
                    }).then(
                      () => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      },
                      () => {},
                    )
                  }
                >
                  {copied ? 'Copied' : 'Copy results'}
                </button>
              )}
          </section>
        </div>
      </div>
    </AroundContext.Provider>
  );
}

/** The component a compiled frame exports. Without a spec it shows the one the host passes. */
export function formulaWidget(spec?: Shown, view?: ComponentType<ViewProps>) {
  return function Widget(props: FrameInputs) {
    // Each update carries a fresh copy of the same definition; keep the first.
    const [given] = useState(props.spec);
    return <FormulaWidget spec={spec ?? given!} view={view} start={props} />;
  };
}
