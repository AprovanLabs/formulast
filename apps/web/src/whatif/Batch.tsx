import {
  changed,
  changesOf,
  dependsOn,
  isScalar,
  LIMITS,
  prepare,
  type Row,
  resolved,
  type Spec,
  type Value,
  type Values,
} from 'formulast';
import {
  type Cell,
  followable,
  inUse,
  overlay,
  type Stopped,
  shared,
  sweepable,
} from 'formulast/whatif';
import { edit, FieldInput, formOf } from 'formulast/whatif/ui';
import { useId, useState } from 'react';
import {
  brief,
  column,
  Download,
  full,
  own,
  type Props,
  relabelled,
  same,
  Trouble,
  useAnalysis,
  wrong,
} from './shared';

type Result = { rows: Cell[]; succeeded: number; failed: number; stopped?: Stopped };

const MOST_COLS = 8;
const fitsCell = (s: Spec) => isScalar(s) && !s.multiline && s.syntax === undefined;

/** Whether input `k` depends on any of `cols`, directly or through other inputs. */
function leansOn(f: Props['f'], k: string, cols: string[], seen = new Set<string>()): boolean {
  return dependsOn(f.inputs[k]).some((d) => {
    if (cols.includes(d)) return true;
    if (seen.has(d) || !Object.hasOwn(f.inputs, d)) return false;
    seen.add(d);
    return leansOn(f, d, cols, seen);
  });
}

/** A column of the table. One that depends on another column takes every state it can have. */
function cellSpec(f: Props['f'], k: string, s: Spec, cols: string[]): Spec {
  const c: Spec = { ...s, when: undefined, follows: undefined };
  if (c.format === 'seed') c.format = undefined;
  const base = f.inputs[k];
  if (!leansOn(f, k, cols)) return c;
  if (base.when) c.optional = true;
  if (!base.follows) return c;
  const all = [base, ...changesOf(base).map(([, , ch]) => changed(base, ch))];
  const one = shared(base, all);
  const out: Spec = { ...c, label: one.spec.label };
  if (one.mixed && all.some((t) => t.unit !== all[0].unit || t.format !== all[0].format)) {
    out.unit = out.currency = undefined;
    out.help = 'In the unit of its own row.';
  }
  if (c.kind === 'number') {
    out.min = all.some((t) => t.min === undefined)
      ? undefined
      : Math.min(...all.map((t) => t.min!));
    out.max = all.some((t) => t.max === undefined)
      ? undefined
      : Math.max(...all.map((t) => t.max!));
  }
  return out;
}

/** Rows from JSON text: a list of input objects, or one object per line. */
function readRows(text: string): { rows: Values[] } | { error: string } {
  const t = text.trim();
  if (!t) return { error: 'Enter at least one row.' };
  try {
    const v = t.startsWith('[') ? JSON.parse(t) : t.split(/\n+/).map((l) => JSON.parse(l));
    if (!Array.isArray(v) || !v.length) return { error: 'Enter a list with at least one row.' };
    if (v.length > LIMITS.repeatRuns) return { error: `Enter at most ${LIMITS.repeatRuns} rows.` };
    if (v.some((r) => typeof r !== 'object' || r === null || Array.isArray(r)))
      return { error: 'Each row must be an object of inputs.' };
    return { rows: v };
  } catch {
    return { error: 'Enter valid JSON: a list of objects, or one object per line.' };
  }
}

/** JSON rows as a table, or why a table can't hold them. */
function asTable(
  f: Props['f'],
  now: Values,
  can: string[],
  cols: string[],
  rows: Values[],
  outs: Partial<Values>,
): { cols: string[]; rows: Row[] } | { why: string } {
  const named = new Set(rows.flatMap((r) => Object.keys(r)));
  const odd = [...named].find(
    (k) =>
      !can.includes(k) &&
      !(Object.hasOwn(f.inputs, k) && fitsCell(f.inputs[k]) && leansOn(f, k, [...named])),
  );
  if (odd !== undefined) return { why: `A table can’t show the input “${odd.slice(0, 40)}”.` };
  if (named.size > MOST_COLS) return { why: `A table holds at most ${MOST_COLS} columns.` };
  const next = named.size ? Object.keys(f.inputs).filter((k) => named.has(k)) : cols;
  if (!next.length) return { why: 'Name at least one input to edit these rows as a table.' };
  const specs = resolved(f, now).inputs;
  const out: Row[] = [];
  for (const [i, r] of rows.entries()) {
    const all = full(f, overlay(f, now, r, outs));
    const here = resolved(f, all).inputs;
    const row: Record<string, Value> = {};
    for (const k of next) {
      const v = all[k] ?? null;
      if (inUse(f, k, all) && wrong(here[k], v))
        return { why: `Fix ${specs[k].label} in row ${i + 1} first.` };
      row[k] = v;
    }
    out.push(row as Row);
  }
  return { cols: next, rows: out };
}

export function Batch({ f, now, outs, load }: Props) {
  const specs = resolved(f, now, outs);
  const can = formOf(f.inputs, now, outs as Values).keys.filter((k) => fitsCell(specs.inputs[k]));
  const seed = (cols: string[]): Row[] => {
    // Only examples that agree with the calculator outside these columns make sense here.
    const rest = Object.keys(f.inputs).filter((k) => !cols.includes(k));
    const sets = [
      now,
      ...f.examples
        .map((e) => full(f, e.inputs))
        .filter((s) => rest.every((k) => same(s[k], now[k]))),
    ];
    const seen = new Set<string>();
    const rows: Row[] = [];
    for (const s of sets) {
      const row = Object.fromEntries(cols.map((k) => [k, s[k] ?? null])) as Row;
      const key = JSON.stringify(row);
      if (!seen.has(key) && cols.every((k) => row[k] !== null || specs.inputs[k].optional)) {
        seen.add(key);
        rows.push(row);
      }
    }
    return rows.length
      ? rows.slice(0, 5)
      : [Object.fromEntries(cols.map((k) => [k, now[k]])) as Row];
  };
  const [cols, setCols] = useState(() => {
    const ranked = sweepable(f, now, outs).filter((k) => can.includes(k) && now[k] !== null);
    const sets = f.examples.map((e) => full(f, e.inputs));
    // Inputs the examples vary together belong in the table together.
    const varied = can.filter((k) => sets.some((s) => !same(s[k], now[k])));
    const top =
      varied.length > 3 && varied.length <= 6 && ranked.some((k) => specs.inputs[k].optional)
        ? varied
        : ranked.slice(0, 3);
    return can.filter((k) => top.includes(k));
  });
  const [rows, setRows] = useState<Row[]>(() => seed(cols));
  const [json, setJson] = useState(() => !cols.length);
  const [text, setText] = useState(() =>
    JSON.stringify(
      f.examples.slice(0, 3).map((e) => e.inputs),
      null,
      2,
    ),
  );
  const [shape, setShape] = useState(0);
  const [stuck, setStuck] = useState<string>();
  const a = useAnalysis<Result>(f);
  const id = useId();

  const columns = Object.fromEntries(cols.map((k) => [k, cellSpec(f, k, specs.inputs[k], cols)]));
  /** Takes edited rows. Changing one cell moves the cells of its row that depend on it. */
  const change = (next: Row[]) => {
    if (next.length !== rows.length) return setRows(next);
    const diff = next.flatMap((r, i) =>
      cols.filter((k) => !same(r[k], rows[i][k])).map((k) => [i, k] as const),
    );
    if (diff.length !== 1) return setRows(next);
    const [i, k] = diff[0];
    const deps = cols.filter((c) => c !== k && leansOn(f, c, [k]));
    const v = next[i][k];
    if (!deps.length || (typeof v === 'number' && Number.isNaN(v))) return setRows(next);
    const was = { ...now, ...(rows[i] as Values) };
    const is = edit({ ...f, computed: outs as Values }, was, k, v);
    const row = { ...next[i] };
    for (const c of deps) if (!same(is[c], was[c])) row[c] = is[c] as Row[string];
    setRows(next.map((r, j) => (j === i ? row : r)));
  };
  const table: Spec = {
    kind: 'table',
    label: 'Rows',
    help: `Paste cells from a spreadsheet to fill many rows, up to ${LIMITS.repeatRuns}. Other inputs come from the calculator.`,
    columns,
    min: 1,
    max: LIMITS.repeatRuns,
  };
  const parsed = json ? readRows(text) : { rows: rows as Values[] };
  const asked = 'rows' in parsed ? parsed.rows : [];
  const reshape = (next: string[]) => {
    const ordered = Object.keys(f.inputs).filter((k) => next.includes(k));
    setCols(ordered);
    setRows(
      rows.map((r) => Object.fromEntries(ordered.map((k) => [k, k in r ? r[k] : now[k]])) as Row),
    );
    setShape(shape + 1);
  };

  const d = a.done;
  const r = d?.result;
  const sent = (d?.q as { rows: Values[] } | undefined)?.rows ?? [];
  const outKeys = d ? followable(f, d.base, r!.rows.find((c) => c.outputs)?.outputs ?? outs) : [];
  const view = d ? resolved(f, d.base, outs) : specs;
  const shownOuts = outKeys.filter((k) => isScalar(f.outputs[k]));
  const outCols = shownOuts.length ? shownOuts : outKeys.slice(0, 3);
  const cls = (s: Spec) => (s.kind === 'number' ? 'fx-num' : undefined);
  const each =
    d && r
      ? r.rows.map((c, i) => {
          const seen = { ...c.outputs, ...d.reads[i] };
          const ok = c.outputs
            ? { ok: true as const, inputs: d.used[i] }
            : prepare(f.inputs, overlay(f, d.base, sent[i]));
          return { ok, seen, here: ok.ok ? resolved(f, ok.inputs, seen) : view };
        })
      : [];
  const used = (i: number, k: string) => {
    const { ok, seen } = each[i];
    return ok.ok && inUse(f, k, ok.inputs, seen);
  };
  // Inputs that moved along with the given ones are shown too.
  const inKeys = d
    ? Object.keys(f.inputs).filter(
        (k) =>
          sent.some((row) => Object.hasOwn(row, k)) ||
          each.some((e, i) => e.ok.ok && used(i, k) && !same(e.ok.inputs[k], d.base[k])),
      )
    : [];
  const inAt = (k: string) => each.map((e, i) => (used(i, k) ? e.here.inputs[k] : undefined));
  const outAt = (k: string) =>
    each.map((e, i) => (r!.rows[i].outputs ? e.here.outputs[k] : undefined));
  const head = (base: Spec, all: (Spec | undefined)[]) =>
    shared(
      base,
      all.filter((s) => !!s),
    ).spec;
  const inHead = Object.fromEntries(inKeys.map((k) => [k, head(view.inputs[k], inAt(k))]));
  const outHead = Object.fromEntries(outCols.map((k) => [k, head(view.outputs[k], outAt(k))]));
  const inNamed = Object.fromEntries(inKeys.map((k) => [k, relabelled(inAt(k))]));
  const outNamed = Object.fromEntries(outCols.map((k) => [k, relabelled(outAt(k))]));
  const inCsv = inKeys.map((k) => [k, column(`i.${k}`, view.inputs[k], inAt(k))] as const);
  const outCsv = outCols.map((k) => [k, column(`o.${k}`, view.outputs[k], outAt(k))] as const);

  const toTable = () => {
    setStuck(undefined);
    setShape(shape + 1);
    setJson(false);
  };
  const toggle = () => {
    if (!json) {
      setText(JSON.stringify(rows, null, 2));
      setJson(true);
      return;
    }
    if ('rows' in parsed && same(parsed.rows, rows)) return toTable();
    const t =
      'rows' in parsed ? asTable(f, now, can, cols, parsed.rows, outs) : { why: parsed.error };
    if ('why' in t) return setStuck(t.why);
    setCols(t.cols);
    setRows(t.rows);
    toTable();
  };

  return (
    <div className="wi-pad wi-stack">
      <div className="wi-acts">
        {!json &&
          cols.map((k) => (
            <span key={k} className="wi-pill">
              {specs.inputs[k].label}
              {cols.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove column ${specs.inputs[k].label}`}
                  onClick={() => reshape(cols.filter((c) => c !== k))}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        {!json && cols.length < MOST_COLS && can.some((k) => !cols.includes(k)) && (
          <>
            <label className="fx-unseen" htmlFor={id}>
              Add a column
            </label>
            <select
              id={id}
              className="wi-mini"
              value=""
              onChange={(e) => reshape([...cols, e.target.value])}
            >
              <option value="" disabled>
                Add a column…
              </option>
              {can
                .filter((k) => !cols.includes(k))
                .map((k) => (
                  <option key={k} value={k}>
                    {specs.inputs[k].label}
                  </option>
                ))}
            </select>
          </>
        )}
        {can.length > 0 && (
          <button type="button" className="fx-link wi-push" onClick={toggle}>
            {json ? 'Edit as a table' : 'Edit as JSON'}
          </button>
        )}
      </div>
      {json && stuck && (
        <div className="wi-acts" role="alert">
          <span className="fx-error">{stuck}</span>
          <button type="button" className="fx-link" onClick={toTable}>
            Discard JSON and go back to the table
          </button>
        </div>
      )}
      {json ? (
        <div className="fx-field">
          <label className="fx-label" htmlFor={`${id}j`}>
            Rows as JSON
          </label>
          <textarea
            id={`${id}j`}
            className="fx-input fx-code"
            rows={8}
            spellCheck={false}
            maxLength={200_000}
            value={text}
            aria-invalid={'error' in parsed || undefined}
            aria-describedby={`${id}h`}
            onChange={(e) => {
              setText(e.target.value);
              setStuck(undefined);
            }}
          />
          <div id={`${id}h`} className={'error' in parsed ? 'fx-error' : 'fx-help'}>
            {'error' in parsed
              ? parsed.error
              : `One object of inputs per row, named ${Object.keys(f.inputs).slice(0, 6).join(', ')}${Object.keys(f.inputs).length > 6 ? ', …' : ''}. Inputs left out come from the calculator.`}
          </div>
        </div>
      ) : (
        <FieldInput
          key={shape}
          spec={table}
          value={rows}
          onChange={(v: Value) => change(v as Row[])}
        />
      )}
      <div className="wi-acts">
        <button
          type="button"
          className="wi-go"
          disabled={!asked.length || a.busy}
          onClick={() => a.start(now, { type: 'batch', rows: asked })}
        >
          {a.busy ? 'Running…' : `Run ${asked.length} ${asked.length === 1 ? 'row' : 'rows'}`}
        </button>
        {a.busy && (
          <button type="button" className="fx-link" onClick={a.stop}>
            Stop
          </button>
        )}
      </div>
      <Trouble error={a.error} stopped={r?.stopped} />
      {r && d && (
        <div className="fx-out">
          <div className="fx-head">
            <p className="wi-cap" role="status">
              <strong>
                {r.succeeded} {r.succeeded === 1 ? 'result' : 'results'}
              </strong>
              {r.failed > 0 && `, ${r.failed} ${r.failed === 1 ? 'row' : 'rows'} with a problem`}
            </p>
            <Download
              f={f}
              name="batch"
              columns={{
                ...Object.assign({}, ...[...inCsv, ...outCsv].map(([, c]) => c.columns)),
                ...(r.failed ? { e: { kind: 'text', label: 'Problem' } as Spec } : {}),
              }}
              rows={r.rows.map((c, i) => {
                const { ok } = each[i];
                const all = ok.ok ? ok.inputs : { ...d.base, ...sent[i] };
                return Object.assign(
                  { e: c.error ?? null },
                  ...inCsv.map(([k, x]) => x.cell(i, ok.ok && !used(i, k) ? null : all[k])),
                  ...outCsv.map(([k, x]) => x.cell(i, c.outputs?.[k])),
                );
              })}
            />
          </div>
          <div className="fx-scroll">
            <table className="fx-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  {inKeys.map((k) => (
                    <th key={k} scope="col" className={cls(view.inputs[k])}>
                      {inHead[k].label}
                    </th>
                  ))}
                  {outCols.map((k, j) => (
                    <th
                      key={k}
                      scope="col"
                      className={`${cls(view.outputs[k]) ?? ''}${j ? '' : ' wi-split'}`}
                    >
                      {outHead[k].label}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="fx-unseen">Load</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((c, i) => {
                  const { ok, here } = each[i];
                  return (
                    <tr key={i}>
                      <td className="fx-muted">{i + 1}</td>
                      {inKeys.map((k) => (
                        <td key={k} className={cls(view.inputs[k])}>
                          {ok.ok
                            ? own(here.inputs[k], inNamed[k], used(i, k) ? ok.inputs[k] : null)
                            : Object.hasOwn(sent[i], k)
                              ? String(sent[i][k] ?? '—').slice(0, 40)
                              : brief(view.inputs[k], d.base[k])}
                        </td>
                      ))}
                      {c.outputs ? (
                        outCols.map((k, j) => (
                          <td
                            key={k}
                            className={`${cls(view.outputs[k]) ?? 'wi-text'}${j ? '' : ' wi-split'}`}
                          >
                            {own(here.outputs[k], outNamed[k], c.outputs[k])}
                          </td>
                        ))
                      ) : (
                        <td className="wi-err wi-split" colSpan={Math.max(1, outCols.length)}>
                          {c.error}
                        </td>
                      )}
                      <td className="wi-end">
                        {c.outputs && ok.ok && (
                          <button
                            type="button"
                            className="fx-link"
                            aria-label={`Load row ${i + 1}`}
                            onClick={() => load(ok.inputs)}
                          >
                            Load
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
