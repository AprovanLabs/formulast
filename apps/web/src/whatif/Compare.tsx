import {
  applies,
  isBlock,
  isScalar,
  prepare,
  resolved,
  type Spec,
  type Value,
  type Values,
} from 'formulast';
import { type Compared, followable, type Stopped, type WhatIf } from 'formulast/whatif';
import { edit, FieldInput, formOf } from 'formulast/whatif/ui';
import { type CSSProperties, useId, useState } from 'react';
import {
  brief,
  Download,
  delta,
  full,
  type Props,
  same,
  Trouble,
  titled,
  useAnalysis,
  useSoon,
  wrong,
} from './shared';

const MOST = 3;
const LETTERS = ['A', 'B', 'C'];
interface Scenario {
  id: string;
  inputs: Values;
}
type Result = { differs: string[]; scenarios: Compared[]; stopped?: Stopped };

const unitOf = (s: Spec) =>
  s.format === 'percent' ? '%' : s.format === 'duration' ? undefined : s.unit;
const editable = (s: Spec) => isScalar(s) && !s.multiline && s.syntax === undefined;

export function Compare({ f, now, outs, load, active }: Props) {
  const [list, setList] = useState<Scenario[]>(() => [
    { id: 'A', inputs: now },
    { id: 'B', inputs: now },
  ]);
  const [shown, setShown] = useState<string[]>(() => {
    const { specs, keys } = formOf(f.inputs, now);
    const can = keys.filter((k) => editable(specs[k]) && !specs[k].advanced);
    const filled = can.filter((k) => now[k] !== null);
    return (filled.length ? filled : can.length ? can : keys).slice(0, can.length ? 4 : 3);
  });
  const [all, setAll] = useState(false);
  const a = useAnalysis<Result>(f);
  const addId = useId();

  const keys = Object.keys(f.inputs);
  const differs = keys.filter((k) => list.some((s) => !same(s.inputs[k], list[0].inputs[k])));
  const rows = keys.filter((k) => shown.includes(k) || differs.includes(k));
  const forms = list.map((s) => formOf(f.inputs, s.inputs));
  const spare = keys.filter((k) => !rows.includes(k) && forms.some((m) => m.keys.includes(k)));
  const valid = list.every((s) => prepare(f.inputs, s.inputs).ok);

  const q: WhatIf = {
    type: 'compare',
    scenarios: list.map((s) => ({ name: s.id, arguments: s.inputs })),
  };
  useSoon(active && valid ? JSON.stringify(q) : null, () => a.start({}, q), a.done ? 300 : 0);

  const put = (i: number, inputs: Values) =>
    setList((l) => l.map((s, j) => (j === i ? { ...s, inputs } : s)));
  const add = (inputs: Values) => {
    const id = LETTERS.find((x) => !list.some((s) => s.id === x))!;
    setList([...list, { id, inputs }]);
  };

  const done = a.done?.result.scenarios[0]?.name === list[0].id ? a.done.result.scenarios : [];
  const got = list.map((s) => done.find((d) => d.name === s.id));
  const specs = list.map((s) => resolved(f, s.inputs).outputs);
  const ranked = followable(f, list[0].inputs, got[0]?.outputs ?? outs);
  const order = [
    ...ranked.filter((k) => !isBlock(f.outputs[k])),
    ...ranked.filter((k) => isBlock(f.outputs[k])),
  ];
  const present = order.filter((k) => got.some((g) => g?.outputs && g.outputs[k] !== null));
  const moved = (k: string) => got.some((g) => g?.changed?.includes(k));
  const anyMoved = present.some(moved);
  const short = anyMoved ? present.filter((k, i) => i < 3 || moved(k)) : present.slice(0, 6);
  const results = all ? present : short;
  const stale = !valid || !!a.error;

  const cell = (i: number, k: string) => {
    const s = forms[i].specs[k];
    const v = list[i].inputs[k];
    if (!applies(f.inputs[k], full(f, list[i].inputs))) return <span className="fx-muted">—</span>;
    if (!editable(s)) return <span>{brief(s, v)}</span>;
    const g = got[i];
    const error = wrong(s, v) ?? (g?.error && g.field === k ? g.error : undefined);
    return (
      <FieldInput
        spec={{ ...s, label: `${s.label}, scenario ${list[i].id}`, help: undefined }}
        value={v}
        error={error}
        onChange={(x: Value) => put(i, edit(f, list[i].inputs, k, x))}
      />
    );
  };

  const cols = { '--n': list.length } as CSSProperties;
  const exportCols: Record<string, Spec> = { what: { kind: 'text', label: '' } };
  list.forEach((s, i) => {
    exportCols[s.id] = { kind: 'text', label: `Scenario ${s.id}` };
    if (i) exportCols[`${s.id}-`] = { kind: 'text', label: `${s.id} minus ${list[0].id}` };
  });
  const exportRow = (each: Spec[], values: (Value | undefined)[], k?: string) => {
    const heads = each.map(titled);
    const mixed = heads.some((h) => h !== heads[0]);
    const row: Record<string, Value | undefined> = { what: mixed ? each[0].label : heads[0] };
    list.forEach((s, i) => {
      const v = values[i];
      row[s.id] = mixed && v !== null && v !== undefined ? `${v} (${heads[i]})` : v;
      if (i && k) row[`${s.id}-`] = got[i]?.change?.[k];
    });
    return row;
  };
  const exportRows = [
    ...rows.map((k) =>
      exportRow(
        forms.map((m) => m.specs[k]),
        list.map((s) => s.inputs[k]),
      ),
    ),
    ...present.map((k) => {
      const row = exportRow(
        specs.map((s) => s[k]),
        got.map((g) => g?.outputs?.[k] ?? null),
        k,
      );
      const kind = specs[0][k].kind;
      if (kind === 'date') row.what += ' (differences in days)';
      if (kind === 'time' || kind === 'datetime') row.what += ' (differences in s)';
      return row;
    }),
  ];

  return (
    <div className="wi-pad wi-stack">
      <p className="wi-lede">
        {rows.some((k) => editable(f.inputs[k]))
          ? 'Change a value in any scenario'
          : 'Change the calculator above, then choose Use current in a scenario,'}{' '}
        to see how the results differ from scenario {list[0].id}.
      </p>
      <Trouble error={a.error} stopped={a.done?.result.stopped} />
      <div className="wi-cmp" style={cols} data-n={list.length}>
        <div className="wi-row wi-top">
          <div className="wi-name" />
          {list.map((s, i) => (
            <div key={s.id} className="wi-col">
              <div className="wi-colhead">
                <strong>Scenario {s.id}</strong>
                {list.length > 2 && (
                  <button
                    type="button"
                    className="fx-x"
                    aria-label={`Remove scenario ${s.id}`}
                    onClick={() => setList(list.filter((o) => o !== s))}
                  >
                    ×
                  </button>
                )}
              </div>
              <div className="wi-colacts">
                {same(full(f, s.inputs), now) ? (
                  <span className="fx-muted">In calculator</span>
                ) : (
                  <>
                    <button
                      type="button"
                      className="fx-link"
                      aria-label={`Load scenario ${s.id} into the calculator`}
                      disabled={!prepare(f.inputs, s.inputs).ok}
                      onClick={() => load(full(f, s.inputs))}
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      className="fx-link"
                      aria-label={`Replace scenario ${s.id} with the calculator’s inputs`}
                      title="Replace with the calculator’s inputs"
                      onClick={() => put(i, now)}
                    >
                      Use current
                    </button>
                  </>
                )}
              </div>
              {f.examples.length > 1 && (
                <select
                  className="wi-mini"
                  aria-label={`Fill scenario ${s.id} from an example`}
                  value=""
                  onChange={(e) => put(i, full(f, f.examples[+e.target.value].inputs))}
                >
                  <option value="" disabled>
                    Examples…
                  </option>
                  {f.examples.map((e, j) => (
                    <option key={e.title} value={j}>
                      {e.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
        {rows.map((k) => (
          <div key={k} className="wi-row wi-in">
            <div className="wi-name">
              {forms[0].specs[k].label}
              {unitOf(forms[0].specs[k]) && (
                <span className="wi-unit"> ({unitOf(forms[0].specs[k])})</span>
              )}
            </div>
            {list.map((s, i) => (
              <div key={s.id} className="wi-col">
                {cell(i, k)}
              </div>
            ))}
          </div>
        ))}
        {(spare.length > 0 || list.length < MOST) && (
          <div className="wi-row wi-tools">
            <div className="wi-acts">
              {spare.length > 0 && (
                <>
                  <label className="fx-unseen" htmlFor={addId}>
                    Add an input to compare
                  </label>
                  <select
                    id={addId}
                    className="wi-mini"
                    value=""
                    onChange={(e) => setShown([...shown, e.target.value])}
                  >
                    <option value="" disabled>
                      Add an input…
                    </option>
                    {spare.map((k) => (
                      <option key={k} value={k}>
                        {forms[0].specs[k].label}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {list.length < MOST && (
                <button type="button" className="fx-act" onClick={() => add(now)}>
                  Add scenario
                </button>
              )}
            </div>
          </div>
        )}
        {got.some((g) => g?.error) && (
          <div className="wi-row">
            <div className="wi-name" />
            {list.map((s, i) => (
              <div
                key={s.id}
                className="wi-col fx-error"
                role={got[i]?.error ? 'alert' : undefined}
              >
                {got[i]?.error}
              </div>
            ))}
          </div>
        )}
        <div className="wi-outs" data-stale={stale || undefined} aria-live="polite">
          {results.map((k, n) => (
            <div key={k} className="wi-row wi-out" data-lead={n === 0 || undefined} data-out={k}>
              <div className="wi-name">{specs[0][k].label}</div>
              {list.map((s, i) => {
                const g = got[i];
                const d = g?.change?.[k];
                const p = g?.percent?.[k];
                const text = d === undefined ? undefined : delta(specs[i][k], d);
                const changed = g?.changed?.includes(k);
                return (
                  <div key={s.id} className="wi-col">
                    <span className="wi-val">
                      {g?.outputs ? brief(specs[i][k], g.outputs[k]) : '—'}
                    </span>
                    {i > 0 && g?.changed && (
                      <span
                        className="wi-delta"
                        data-same={
                          (!changed && !g.unlike?.includes(k)) || text === 'No change' || undefined
                        }
                      >
                        {text ??
                          (g.unlike?.includes(k)
                            ? specs[i][k].label === specs[0][k].label
                              ? 'Different measure'
                              : specs[i][k].label
                            : changed
                              ? 'Changed'
                              : 'No change')}
                        {text &&
                        text !== 'No change' &&
                        p !== undefined &&
                        specs[i][k].format !== 'percent' &&
                        Math.abs(p) < 1e5
                          ? ` (${p > 0 ? '+' : '−'}${Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0)}%)`
                          : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="wi-acts">
        {short.length < present.length && (
          <button type="button" className="fx-link" onClick={() => setAll(!all)}>
            {all ? 'Show fewer results' : `Show all ${present.length} results`}
          </button>
        )}
        {done.length > 0 && (
          <Download f={f} name="compare" columns={exportCols} rows={exportRows} />
        )}
      </div>
    </div>
  );
}
