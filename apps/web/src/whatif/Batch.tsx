import {
  isScalar,
  LIMITS,
  prepare,
  type Row,
  resolved,
  type Spec,
  type Value,
  type Values,
} from 'formulast';
import { type Cell, followable, overlay, type Stopped, sweepable } from 'formulast/whatif';
import { FieldInput, formOf } from 'formulast/whatif/ui';
import { useId, useState } from 'react';
import { brief, Download, full, type Props, same, Trouble, useAnalysis } from './shared';

type Result = { rows: Cell[]; succeeded: number; failed: number; stopped?: Stopped };

const MOST_COLS = 8;
const fitsCell = (s: Spec) => isScalar(s) && !s.multiline && s.syntax === undefined;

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

export function Batch({ f, now, outs, load }: Props) {
  const specs = resolved(f, now);
  const can = formOf(f.inputs, now).keys.filter((k) => fitsCell(specs.inputs[k]));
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
    const ranked = sweepable(f, now).filter((k) => can.includes(k) && now[k] !== null);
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
  const a = useAnalysis<Result>(f);
  const id = useId();

  const columns = Object.fromEntries(
    cols.map((k) => {
      const s: Spec = { ...specs.inputs[k], when: undefined, follows: undefined };
      if (s.format === 'seed') s.format = undefined;
      return [k, s];
    }),
  );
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
  const inKeys = d
    ? Object.keys(f.inputs).filter((k) => sent.some((row) => Object.hasOwn(row, k)))
    : [];
  const outKeys = d ? followable(f, d.base, r!.rows.find((c) => c.outputs)?.outputs ?? outs) : [];
  const view = d ? resolved(f, d.base) : specs;
  const shownOuts = outKeys.filter((k) => isScalar(f.outputs[k]));
  const outCols = shownOuts.length ? shownOuts : outKeys.slice(0, 3);
  const cls = (s: Spec) => (s.kind === 'number' ? 'fx-num' : undefined);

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
          <button
            type="button"
            className="fx-link wi-push"
            onClick={() => {
              if (!json) setText(JSON.stringify(rows, null, 2));
              setJson(!json);
            }}
          >
            {json ? 'Edit as a table' : 'Edit as JSON'}
          </button>
        )}
      </div>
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
            onChange={(e) => setText(e.target.value)}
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
          onChange={(v: Value) => setRows(v as Row[])}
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
                ...Object.fromEntries(inKeys.map((k) => [`i.${k}`, view.inputs[k]])),
                ...Object.fromEntries(outCols.map((k) => [`o.${k}`, view.outputs[k]])),
                ...(r.failed ? { e: { kind: 'text', label: 'Problem' } as Spec } : {}),
              }}
              rows={r.rows.map((c, i) => ({
                ...Object.fromEntries(inKeys.map((k) => [`i.${k}`, sent[i][k]])),
                ...Object.fromEntries(outCols.map((k) => [`o.${k}`, c.outputs?.[k]])),
                e: c.error ?? null,
              }))}
            />
          </div>
          <div className="fx-scroll">
            <table className="fx-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  {inKeys.map((k) => (
                    <th key={k} scope="col" className={cls(view.inputs[k])}>
                      {view.inputs[k].label}
                    </th>
                  ))}
                  {outCols.map((k, j) => (
                    <th
                      key={k}
                      scope="col"
                      className={`${cls(view.outputs[k]) ?? ''}${j ? '' : ' wi-split'}`}
                    >
                      {view.outputs[k].label}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="fx-unseen">Load</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((c, i) => {
                  const inputs = overlay(f.inputs, d.base, sent[i]);
                  const ok = prepare(f.inputs, inputs);
                  const here = ok.ok ? resolved(f, ok.inputs) : view;
                  return (
                    <tr key={i}>
                      <td className="fx-muted">{i + 1}</td>
                      {inKeys.map((k) => (
                        <td key={k} className={cls(view.inputs[k])}>
                          {ok.ok
                            ? brief(here.inputs[k], ok.inputs[k])
                            : String(sent[i][k] ?? '—').slice(0, 40)}
                        </td>
                      ))}
                      {c.outputs ? (
                        outCols.map((k, j) => (
                          <td
                            key={k}
                            className={`${cls(view.outputs[k]) ?? 'wi-text'}${j ? '' : ' wi-split'}`}
                          >
                            {brief(here.outputs[k], c.outputs[k])}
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
