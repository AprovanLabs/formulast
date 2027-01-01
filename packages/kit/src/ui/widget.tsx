import { type ComponentType, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  chartsOf,
  countOf,
  initialInputs,
  leadOf,
  pointerOf,
  prepare,
  problem,
  resolved,
  settled,
} from '../core/evaluate';
import {
  applies,
  computedReads,
  type Grid,
  holdsNull,
  isBlock,
  isSometimes,
  meets,
  type Spec,
  type Value,
  type Values,
} from '../core/fields';
import { formatValue } from '../core/format';
import { BRIDGE, type FrameInputs, OPEN_MS, type Shown } from '../runtime/bridge';
import { downloadKind, FILE_TYPES } from '../runtime/files';
import { edit, formOf, reveal } from '../runtime/follow';
import type { RunResult } from '../runtime/run';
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
  /** Changes several inputs at once. */
  update: (changes: Partial<Record<keyof I & string, Value>>) => void;
  /** The inputs as they stand now, ahead of `inputs` while a run is under way. */
  live: I;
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
  const all = { ...given, ...outputs };
  const charts = chartsOf(spec).filter(
    (c) =>
      spec.outputs[c.table] &&
      !empty(spec.outputs[c.table], outputs[c.table]) &&
      meets(c.when, all),
  );
  if (!keys.length && !charts.length) return <p className="fx-muted">No results.</p>;
  const views = charts.map((chart, i) => {
    const s = spec.outputs[chart.table];
    return (
      <Section key={i} title={chart.title}>
        {s.kind === 'grid' ? (
          <Chart chart={chart} grid={outputs[chart.table] as Grid} spec={s} values={all} />
        ) : (
          <Chart
            chart={chart}
            columns={s.columns!}
            rows={outputs[chart.table] as any}
            values={all}
          />
        )}
      </Section>
    );
  });
  const first = spec.layout === 'canvas';
  return (
    <>
      {first && views}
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
      {!first && views}
      {many.map((k) => {
        const s = spec.outputs[k];
        const body = <Block spec={s} value={outputs[k]} />;
        const tools = <Tools name={k} spec={s} value={outputs[k]} />;
        const over = chartsOf(spec).filter((c) => c.table === k);
        return over.length && !charts.some((c) => c.table === k && c.open) ? (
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
  const [stage, setStage] = useState(0);
  const [whole, setWhole] = useState(false);
  const late = useMemo(() => computedReads(spec.inputs).length > 0, [spec]);
  const computed = useRef<Values | undefined>(undefined);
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
        if (r.ok && late) {
          const before = computed.current;
          computed.current = r.outputs;
          setGood({ inputs: settled(spec.inputs, inputs, r.outputs), outputs: r.outputs });
          setValues((old) => reveal({ ...spec, computed: r.outputs }, old, before));
        } else if (r.ok) setGood({ inputs, outputs: r.outputs });
      }
      q.busy = false;
    })();
  }, [values, spec, call, late]);

  const update = (changes: Partial<Values>) => {
    const before = touched.current;
    const names = Object.keys(changes).filter((k) => Object.hasOwn(spec.inputs, k));
    touched.current = [...before.filter((t) => !names.includes(t)), ...names];
    const f = late ? { ...spec, computed: computed.current } : spec;
    setValues((old) => names.reduce((now, k) => edit(f, now, k, changes[k] as Value, before), old));
  };
  const set = (k: string, v: Value) => update({ [k]: v });
  const seenOut = late ? good?.outputs : undefined;
  const { specs: form, keys } = useMemo(
    () => formOf(spec.inputs, values, seenOut),
    [spec, values, seenOut],
  );
  const shown = useMemo(
    () => (good ? resolved(spec, good.inputs, good.outputs) : spec),
    [spec, good],
  );
  const errorOf = (k: string) => {
    const s = form[k];
    const v = values[k];
    if (typeof v === 'number' && Number.isNaN(v))
      return s.format === 'duration' ? 'Enter a duration such as 1 h 30 min.' : 'Enter a number.';
    if (v === null && isSometimes(s)) return s.kind === 'choice' ? 'Choose one.' : 'Enter a value.';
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
      placeholder={
        group?.inputs.includes(k) && countOf(spec, values) ? 'Blank to solve' : undefined
      }
    />
  );
  // Tables of three or more columns get the full width, with results below. Charts, views,
  // and broad results do too until the side column is roomy enough for them.
  const cols = (s: Spec) =>
    s.kind === 'table' ? Object.keys(s.columns!).length : s.kind === 'grid' ? 5 : 0;
  const canvas = spec.layout === 'canvas' && !compact;
  const wide =
    canvas || Object.values(spec.inputs).some((s) => cols(s) > 2)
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
  // Stages with nothing to ask right now are skipped. Inputs in no stage go with the last.
  const stages = useMemo(() => {
    if (!spec.steps || compact) return [];
    const placed = new Set(spec.steps.flatMap((st) => st.inputs));
    const rest = keys.filter((k) => !placed.has(k));
    const list = spec.steps
      .map((st, i) => ({ ...st, i, inputs: st.inputs.filter((k) => keys.includes(k)) }))
      .filter((st) => st.inputs.length);
    if (list.length && rest.length) list[list.length - 1].inputs.push(...rest);
    return list;
  }, [spec, keys, compact]);
  const at = Math.max(
    0,
    stages.findLastIndex((st) => st.i <= stage),
  );
  const here = stages.length > 1 && !whole ? stages[at] : undefined;
  if (here) {
    basic = here.inputs.filter((k) => !form[k].advanced);
    extra = here.inputs.filter((k) => form[k].advanced);
  }
  const go = (i: number) => setStage(stages[i].i);
  const wrong = ready.ok ? (result && !result.ok ? result.field : undefined) : ready.field;
  const away =
    here && wrong && keys.includes(wrong) && !here.inputs.includes(wrong)
      ? stages.findIndex((st) => st.inputs.includes(wrong))
      : -1;
  const count = countOf(spec, values);
  const asking = (count && group?.inputs.filter((k) => keys.includes(k))) || [];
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
    live: values,
    form: Object.fromEntries(keys.map((k) => [k, form[k]])),
    update: compact ? undefined : update,
  };
  const fields = (
    <>
      {group && asking.length > 0 && (!here || asking.some((k) => here.inputs.includes(k))) && (
        <p className="fx-help fx-group">
          Fill in any {count} of {asking.map((k) => form[k].label).join(', ')}. The rest is worked
          out.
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
    </>
  );
  const entry = (
    <form key="form" className="fx-form" onSubmit={(e) => e.preventDefault()} noValidate>
      {stages.length > 1 && (
        <nav className="fx-steps" aria-label="Steps">
          {!whole && (
            <ol>
              {stages.map((st, i) => (
                <li key={st.i}>
                  <button
                    type="button"
                    aria-current={i === at ? 'step' : undefined}
                    data-wrong={st.inputs.some((k) => errorOf(k)) || undefined}
                    onClick={() => go(i)}
                  >
                    <span aria-hidden="true">{i + 1}</span>
                    <b>{st.title}</b>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <button type="button" className="fx-link" onClick={() => setWhole(!whole)}>
            {whole ? 'Show one step at a time' : 'Show all steps'}
          </button>
        </nav>
      )}
      {here && (
        <div className="fx-stage">
          <h3>
            <span className="fx-muted">
              Step {at + 1} of {stages.length}
            </span>{' '}
            {here.title}
          </h3>
          {here.help && <p className="fx-help">{here.help}</p>}
        </div>
      )}
      {whole && stages.length > 1 ? (
        <>
          {group && asking.length > 0 && (
            <p className="fx-help fx-group">
              Fill in any {count} of {asking.map((k) => form[k].label).join(', ')}. The rest is
              worked out.
            </p>
          )}
          {stages.map((st) => (
            <section key={st.i} className="fx-stage" aria-label={st.title}>
              <h3>{st.title}</h3>
              {st.help && <p className="fx-help">{st.help}</p>}
              <div className="fx-fields">{st.inputs.map(field)}</div>
            </section>
          ))}
        </>
      ) : (
        fields
      )}
      {here && good && here.outputs && (
        <div className="fx-sofar" aria-live="polite">
          <Figures
            items={here.outputs
              .filter((k) => !empty(shown.outputs[k], good.outputs[k]))
              .map((k) => ({
                label: shown.outputs[k].label,
                help: shown.outputs[k].help,
                value: formatValue(shown.outputs[k], good.outputs[k]),
              }))}
          />
        </div>
      )}
      {here && (
        <div className="fx-turn">
          <button type="button" className="fx-act" disabled={at === 0} onClick={() => go(at - 1)}>
            Back
          </button>
          {at < stages.length - 1 && (
            <button type="button" className="fx-act fx-next" onClick={() => go(at + 1)}>
              Next: {stages[at + 1].title}
            </button>
          )}
        </div>
      )}
    </form>
  );

  const out = (
    <section key="results" className="fx-results" aria-label="Results" aria-live="polite">
      {failed && (
        <p className="fx-failed" role="alert">
          {away >= 0 ? `Check ${form[wrong!].label} in step ${away + 1}.` : failed}
        </p>
      )}
      {away >= 0 && (
        <button type="button" className="fx-link fx-away" onClick={() => go(away)}>
          Go to {stages[away].title}
        </button>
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
              update={update}
              live={values}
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
  );

  return (
    <AroundContext.Provider value={around}>
      <div
        className="fx"
        data-wide={compact ? undefined : wide}
        data-compact={compact || undefined}
        data-layout={canvas ? 'canvas' : undefined}
      >
        {start.titled && <h2 className="fx-title">{spec.title}</h2>}
        <div className="fx-body">{canvas ? [out, entry] : [entry, out]}</div>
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
