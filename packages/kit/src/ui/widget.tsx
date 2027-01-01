import { type ComponentType, type ReactNode, useEffect, useRef, useState } from 'react';
import { initialInputs, prepare, problem } from '../core/evaluate';
import { isScalar, type Spec, type Value, type Values } from '../core/fields';
import { formatValue } from '../core/format';
import type { Specs } from '../core/formula';
import { BRIDGE, type FrameInputs } from '../runtime/bridge';
import type { RunResult } from '../runtime/run';
import { FieldInput } from './inputs';
import { Chart, Figures, Headline, Note, Section, Table } from './pieces';

export type Shown = Omit<Specs, 'about' | 'refusals' | 'sources'>;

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

type Call = (op: string, args: Record<string, unknown>) => Promise<any>;

const hostCall: Call = (op, args) => (window as any).__patchwork.call(BRIDGE, op, args);

/** The standard results for any formula. */
export function Results({ spec, outputs }: { spec: Shown; outputs: Values }) {
  const keys = Object.keys(spec.outputs);
  const single = keys.filter((k) => isScalar(spec.outputs[k]));
  const many = keys.filter((k) => !isScalar(spec.outputs[k]));
  const head = isScalar(spec.outputs[keys[0]]) ? keys[0] : undefined;
  const text = (k: string) => formatValue(spec.outputs[k], outputs[k]);
  const chart = spec.chart;
  return (
    <>
      {head && (
        <Headline
          label={spec.outputs[head].label}
          value={
            <span data-output={head} data-long={text(head).length > 18 || undefined}>
              {text(head)}
            </span>
          }
          note={spec.outputs[head].help}
        />
      )}
      <Figures
        items={single
          .filter((k) => k !== head)
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{text(k)}</span>,
          }))}
      />
      {chart && (
        <Section title={chart.title}>
          <Chart
            chart={chart}
            columns={spec.outputs[chart.table].columns!}
            rows={outputs[chart.table] as any}
          />
        </Section>
      )}
      {many.map((k) => {
        const s = spec.outputs[k];
        const body =
          s.kind === 'table' ? (
            <Table columns={s.columns!} rows={outputs[k] as any} />
          ) : (
            <p className="fx-list">{text(k) || 'None'}</p>
          );
        return chart?.table === k ? (
          <details key={k} className="fx-more">
            <summary>Show {s.label.toLowerCase()}</summary>
            {body}
          </details>
        ) : (
          <Section key={k} title={s.label}>
            {body}
          </Section>
        );
      })}
    </>
  );
}

const asText = (specs: Record<string, Spec>, out: Values) =>
  Object.keys(specs)
    .map(
      (k) =>
        `${specs[k].label}:${specs[k].kind === 'table' ? '\n' : ' '}${formatValue(specs[k], out[k])}`,
    )
    .join('\n');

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
  const latest = useRef(start);
  latest.current = start;

  useEffect(() => {
    if (seen.current === start.revision) return;
    seen.current = start.revision;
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

  const ready = prepare(spec.inputs, values);
  useEffect(() => {
    const q = queue.current;
    if (!prepare(spec.inputs, values).ok) {
      q.next = null;
      return;
    }
    q.next = values;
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

  const set = (k: string, v: Value) => setValues((old) => ({ ...old, [k]: v }));
  const errorOf = (k: string) => {
    const s = spec.inputs[k];
    const v = values[k];
    if (typeof v === 'number' && Number.isNaN(v)) return 'Enter a number.';
    if (s.kind === 'date' && v === '') return 'Enter a date.';
    const p = problem(s, v);
    if (p) return `${p[0].toUpperCase()}${p.slice(1)}.`;
    return result && !result.ok && result.field === k ? result.error : undefined;
  };

  const keys = Object.keys(spec.inputs);
  const basic = keys.filter((k) => !spec.inputs[k].advanced);
  const extra = keys.filter((k) => spec.inputs[k].advanced);
  const field = (k: string) => (
    <FieldInput
      key={k}
      spec={spec.inputs[k]}
      value={values[k]}
      onChange={(v) => set(k, v)}
      error={errorOf(k)}
    />
  );
  const wide = !!spec.chart || !!View || keys.some((k) => spec.inputs[k].kind === 'table');
  const failed = !ready.ok
    ? 'Check the highlighted input.'
    : result && !result.ok
      ? result.field && spec.inputs[result.field]
        ? 'Check the highlighted input.'
        : result.error
      : null;
  const extraOpen = open || extra.some((k) => errorOf(k));

  return (
    <div className="fx" data-wide={wide || undefined}>
      {start.titled && <h2 className="fx-title">{spec.title}</h2>}
      <div className="fx-body">
        <form className="fx-form" onSubmit={(e) => e.preventDefault()} noValidate>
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
              {View ? (
                <View
                  inputs={good.inputs}
                  outputs={good.outputs}
                  spec={spec}
                  set={set}
                  standard={<Results spec={spec} outputs={good.outputs} />}
                />
              ) : (
                <Results spec={spec} outputs={good.outputs} />
              )}
            </div>
          )}
          {spec.caution && <Note>{spec.caution}</Note>}
          {start.copy && good && !failed && (
            <button
              type="button"
              className="fx-link fx-copy"
              onClick={() =>
                call('copy', { text: asText(spec.outputs, good.outputs).slice(0, 50_000) }).then(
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
  );
}

/** The component a compiled frame exports. */
export function formulaWidget(spec: Shown, view?: ComponentType<ViewProps>) {
  return function Widget(props: FrameInputs) {
    return <FormulaWidget spec={spec} view={view} start={props} />;
  };
}
