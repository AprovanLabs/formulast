import {
  isScalar,
  LIMITS,
  prepare,
  resolved,
  type Scalar,
  type Spec,
  type Value,
  type Values,
} from 'formulast';
import {
  type Axis,
  type Cell,
  followable,
  inputScale,
  overlay,
  rangeFor,
  type Stopped,
  sweepable,
  targets,
  type WhatIf,
} from 'formulast/whatif';
import { Chart, FieldInput, Table } from 'formulast/whatif/ui';
import { useState } from 'react';
import {
  brief,
  Download,
  Entry,
  full,
  Pick,
  type Props,
  Trouble,
  useAnalysis,
  useSoon,
  wrong,
} from './shared';

type Result = {
  vary: { input: string; values: (Scalar | null)[] }[];
  rows: (Cell & { inputs: Values })[];
  stopped?: Stopped;
};

interface Draft {
  input: string;
  from: Value;
  to: Value;
  steps: number;
  /** Values picked for a choice. */
  values?: string[];
}

const LINES = 4;

function draft(f: Props['f'], now: Values, input: string, count: number): Draft {
  const s = resolved(f, now).inputs[input];
  const sc = inputScale(s, now[input]);
  if (sc) {
    const r = rangeFor(f, input, s, now[input], count);
    const steps = Math.max(2, Math.min(count, Math.round((r.to - r.from) / r.step) + 1));
    return { input, from: sc.value(r.from), to: sc.value(r.to), steps };
  }
  if (s.kind === 'choice') {
    const all = Object.keys(s.options!);
    const most = count > 5 ? 12 : LINES;
    const cur = String(now[input] ?? all[0]);
    const values = all.length <= most ? all : [cur, ...all.filter((k) => k !== cur)].slice(0, most);
    return { input, from: null, to: null, steps: values.length, values };
  }
  return { input, from: null, to: null, steps: 2 };
}

const axisOf = (s: Spec, d: Draft): Axis =>
  d.values
    ? { input: d.input, values: d.values }
    : s.kind === 'boolean'
      ? { input: d.input }
      : { input: d.input, from: d.from as number, to: d.to as number, steps: d.steps };

const sizeOf = (d: Draft) => d.values?.length ?? d.steps;

function AxisForm({
  f,
  now,
  d,
  set,
  options,
  label,
  most,
  none,
  onPick,
}: {
  f: Props['f'];
  now: Values;
  d: Draft | null;
  set: (d: Draft) => void;
  options: string[];
  label: string;
  most: number;
  none?: string;
  onPick: (k: string) => void;
}) {
  const specs = resolved(f, now).inputs;
  const s = d && specs[d.input];
  return (
    <div className="wi-group">
      <Pick
        label={label}
        value={d?.input ?? ''}
        options={options}
        specs={specs}
        onChange={onPick}
        none={none}
      />
      {d && s && inputScale(s) && (
        <>
          <div className="wi-pair">
            <Entry spec={s} label="From" value={d.from} onChange={(from) => set({ ...d, from })} />
            <Entry spec={s} label="To" value={d.to} onChange={(to) => set({ ...d, to })} />
          </div>
          {d.from === d.to && <div className="fx-error">Choose two different values.</div>}
          <FieldInput
            spec={{ kind: 'number', label: 'Number of values', integer: true, min: 2, max: most }}
            value={d.steps}
            error={wrong({ kind: 'number', label: '', integer: true, min: 2, max: most }, d.steps)}
            onChange={(v) => set({ ...d, steps: v as number })}
          />
        </>
      )}
      {d?.values && s?.options && (
        <fieldset className="wi-checks">
          <legend className="fx-label">Values to try</legend>
          {Object.entries(s.options).map(([k, text]) => {
            const on = d.values!.includes(k);
            return (
              <label key={k} className="fx-inline">
                <input
                  type="checkbox"
                  className="fx-check"
                  checked={on}
                  disabled={on ? d.values!.length === 1 : d.values!.length >= most}
                  onChange={() =>
                    set({
                      ...d,
                      values: Object.keys(s.options!).filter((o) =>
                        o === k ? !on : d.values!.includes(o),
                      ),
                    })
                  }
                />
                {text}
              </label>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}

/** Enough digits to tell neighbouring values apart, and no idle cents. */
function finer(s: Spec, values: (Scalar | null)[]): Spec {
  if (s.kind !== 'number' || s.integer || values.length < 2 || s.format === 'duration') return s;
  if (s.format === 'money' && values.every((v) => Number.isInteger(v)))
    return { ...s, decimals: 0 };
  const gap = Math.abs((values[1] as number) - (values[0] as number));
  const need = Math.max(0, Math.min(10, Math.ceil(-Math.log10(gap)) + 1));
  const has = s.decimals ?? (s.format === 'money' || s.format === 'percent' ? 2 : 99);
  return need > has + 1 ? { ...s, decimals: need } : s;
}

export function Sweep({ f, now, outs, load, active }: Props) {
  const specs = resolved(f, now);
  const can = sweepable(f, now).filter((k) => {
    const s = specs.inputs[k];
    return !!inputScale(s) || s.kind === 'choice' || s.kind === 'boolean';
  });
  const shown = followable(f, now, outs).filter((k) => isScalar(f.outputs[k]));
  const [one, setOne] = useState<Draft | null>(() => (can[0] ? draft(f, now, can[0], 11) : null));
  const [two, setTwo] = useState<Draft | null>(null);
  const [out, setOut] = useState(() => targets(f, now, outs)[0] ?? shown[0] ?? '');
  const a = useAnalysis<Result>(f);

  if (!one || !out)
    return (
      <p className="wi-pad wi-lede">
        {!one
          ? 'This calculator has no single input to vary over a range. Use Compare or Batch to try several sets of inputs.'
          : 'This calculator has no single result to follow. Use Compare to see how its results differ.'}
      </p>
    );

  const usable = (d: Draft) => can.includes(d.input);
  const most = (other: Draft | null) =>
    other
      ? Math.max(2, Math.floor(LIMITS.repeatRuns / Math.max(2, sizeOf(other) || 2)))
      : LIMITS.repeatRuns;
  const fits = (d: Draft, other: Draft | null) => {
    const s = specs.inputs[d.input];
    if (d.values || s.kind === 'boolean') return true;
    const t = { ...s, optional: false };
    return (
      !wrong(t, d.from) &&
      !wrong(t, d.to) &&
      d.from !== d.to &&
      Number.isInteger(d.steps) &&
      d.steps >= 2 &&
      d.steps <= most(other)
    );
  };
  const gone = !usable(one) || (two && !usable(two));
  const ready = prepare(f.inputs, now);
  const ok = !gone && ready.ok && fits(one, two) && (!two || fits(two, one));
  const q: WhatIf = {
    type: 'sweep',
    vary: [one, two].filter((d) => !!d).map((d) => axisOf(specs.inputs[d.input], d)),
    outputs: [out],
  };
  useSoon(active && ok ? JSON.stringify([now, q]) : null, () => a.start(now, q), a.done ? 350 : 0);

  const second = (k: string) => {
    if (!k) {
      setTwo(null);
      return;
    }
    const next = draft(f, now, k, LINES);
    setTwo(next);
    if (!two && sizeOf(one) * sizeOf(next) > 60)
      setOne(
        one.values
          ? { ...one, values: one.values.slice(0, 10) }
          : { ...one, steps: Math.min(one.steps, 10) },
      );
  };
  const first = (k: string) => {
    if (two?.input === k) setTwo(null);
    setOne(draft(f, now, k, two && two.input !== k ? 10 : 11));
  };

  return (
    <div className="fx-body">
      <div className="fx-form wi-stack">
        <AxisForm
          f={f}
          now={now}
          d={usable(one) ? one : null}
          set={setOne}
          options={can}
          label="Vary"
          most={most(two)}
          none={usable(one) ? undefined : 'Choose an input'}
          onPick={first}
        />
        {can.length > 1 && (
          <AxisForm
            f={f}
            now={now}
            d={two && usable(two) ? two : null}
            set={setTwo}
            options={can.filter((k) => k !== one.input)}
            label="And vary"
            none="Nothing else"
            most={most(one)}
            onPick={second}
          />
        )}
        <Pick label="Show" value={out} options={shown} specs={specs.outputs} onChange={setOut} />
      </div>
      <div className="fx-results">
        <Trouble
          error={
            gone
              ? 'An input chosen here no longer applies. Choose another.'
              : !ready.ok
                ? ready.error
                : a.error
          }
          stopped={a.done?.result.stopped}
        />
        {a.done ? (
          <div className="fx-out" data-stale={!ok || a.error ? true : undefined}>
            <Swept
              f={f}
              r={a.done.result}
              base={a.done.base}
              out={(a.done.q as { outputs: string[] }).outputs[0]}
              load={load}
            />
          </div>
        ) : (
          !a.error && (
            <p className="fx-muted">{ok ? 'Calculating…' : 'Fix the range to see results.'}</p>
          )
        )}
      </div>
    </div>
  );
}

function Swept({
  f,
  r,
  base,
  out,
  load,
}: {
  f: Props['f'];
  r: Result;
  base: Values;
  out: string;
  load: Props['load'];
}) {
  const specs = resolved(f, base);
  const [x, z] = r.vary;
  const xs = finer(specs.inputs[x.input], x.values);
  const ys = specs.outputs[out];
  const failed = r.rows.filter((c) => c.error);
  const at = (c: Cell | undefined) => c?.outputs?.[out] ?? null;
  const open = (c: { inputs: Values }) => load(full(f, overlay(f.inputs, base, c.inputs)));
  const note = failed.length > 0 && (
    <p className="fx-note">
      {failed.length === r.rows.length
        ? `None of these values gave a result. ${failed[0].error}`
        : `${failed.length} of ${r.rows.length} values gave no result. ${failed[0].error}`}
    </p>
  );
  const numeric = ys.kind === 'number';
  const ordered = !!inputScale(xs);
  const type = ordered && x.values.length > 1 ? 'line' : 'bar';

  if (!z) {
    const columns = { x: xs, y: ys };
    const rows = r.rows.map((c) => ({ x: c.inputs[x.input], y: at(c) }));
    const flat =
      numeric && rows.length > 1 && !failed.length && rows.every((w) => w.y === rows[0].y);
    return (
      <>
        {numeric && !flat && rows.filter((w) => w.y !== null).length > 1 && (
          <Chart
            chart={{
              type,
              table: 't',
              x: 'x',
              y: ['y'],
              scale: type === 'line' ? 'fit' : undefined,
            }}
            columns={columns}
            rows={rows}
            values={{}}
          />
        )}
        {flat && (
          <p className="fx-note">
            {ys.label} stays at {brief(ys, rows[0].y)} across these values.
          </p>
        )}
        {note}
        <div className="fx-scroll">
          <table className="fx-table">
            <thead>
              <tr>
                <th scope="col" className={xs.kind === 'number' ? 'fx-num' : undefined}>
                  {xs.label}
                </th>
                <th scope="col" className={numeric ? 'fx-num' : undefined}>
                  {ys.label}
                </th>
                <th scope="col">
                  <span className="fx-unseen">Load</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map((c, i) => (
                <tr key={i}>
                  <td className={xs.kind === 'number' ? 'fx-num' : undefined}>
                    {brief(xs, c.inputs[x.input])}
                  </td>
                  {c.error ? (
                    <td className="wi-err">{c.error}</td>
                  ) : (
                    <td className={numeric ? 'fx-num' : 'wi-text'}>{brief(ys, at(c))}</td>
                  )}
                  <td className="wi-end">
                    {!c.error && (
                      <button
                        type="button"
                        className="fx-link"
                        aria-label={`Load ${xs.label} ${brief(xs, c.inputs[x.input])}`}
                        onClick={() => open(c)}
                      >
                        Load
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="wi-acts">
          <Download
            f={f}
            name="sweep"
            columns={
              failed.length ? { ...columns, e: { kind: 'text', label: 'Problem' } } : columns
            }
            rows={rows.map((w, i) => ({ ...w, e: r.rows[i].error ?? null }))}
          />
        </div>
      </>
    );
  }

  const zs = finer(specs.inputs[z.input], z.values);
  const w = z.values.length;
  const columns: Record<string, Spec> = { x: xs };
  z.values.forEach((v, j) => {
    columns[`c${j}`] = { ...ys, label: brief(zs, v), unit: undefined };
  });
  const rows = x.values
    .map((v, i) => {
      const row: Values = { x: v };
      z.values.forEach((_, j) => {
        row[`c${j}`] = at(r.rows[i * w + j]);
      });
      return row;
    })
    .slice(0, Math.ceil(r.rows.length / w));
  const nums = r.rows.map(at).filter((v): v is number => typeof v === 'number');
  const [lo, hi] = [Math.min(...nums), Math.max(...nums)];
  const shade = (v: Value) =>
    typeof v === 'number' && hi > lo
      ? Math.min(4, Math.floor(((v - lo) / (hi - lo)) * 5))
      : undefined;
  const unit = ys.format === 'duration' ? '' : ys.unit ? ` (${ys.unit})` : '';
  return (
    <>
      {numeric && w <= LINES && (
        <Chart
          chart={{
            type,
            table: 't',
            x: 'x',
            y: z.values.map((_, j) => `c${j}`),
            scale: type === 'line' ? 'fit' : undefined,
            title: `${ys.label} by ${xs.label} and ${zs.label}`,
          }}
          columns={Object.fromEntries(
            Object.entries(columns).map(([k, c]) => [
              k,
              k === 'x' ? c : { ...c, label: `${zs.label}: ${c.label}` },
            ]),
          )}
          rows={rows}
          values={{}}
        />
      )}
      {note}
      <div>
        <p className="wi-cap">
          <strong>
            {ys.label}
            {unit}
          </strong>{' '}
          by {xs.label} (rows) and {zs.label} (columns). Select a value to load it.
        </p>
        {numeric ? (
          <div className="fx-scroll">
            <table className="fx-table wi-heat">
              <thead>
                <tr>
                  <th scope="col">{xs.label}</th>
                  {z.values.map((_, j) => (
                    <th key={j} scope="col" className="fx-num">
                      {columns[`c${j}`].label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i}>
                    <th scope="row">{brief(xs, row.x)}</th>
                    {z.values.map((v, j) => {
                      const c = r.rows[i * w + j];
                      const y = row[`c${j}`];
                      return (
                        <td key={j} className="fx-num" data-shade={shade(y)} title={c?.error}>
                          {c?.outputs ? (
                            <button
                              type="button"
                              aria-label={`${brief(ys, y)} at ${brief(xs, row.x)} and ${brief(zs, v)}. Load`}
                              onClick={() => open(c)}
                            >
                              {brief({ ...ys, unit: undefined }, y)}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Table columns={columns} rows={rows} />
        )}
      </div>
      <div className="wi-acts">
        <Download
          f={f}
          name="sweep"
          columns={{
            x: xs,
            ...Object.fromEntries(
              z.values.map((_, j) => [
                `c${j}`,
                { ...ys, label: `${zs.label} ${columns[`c${j}`].label}` },
              ]),
            ),
          }}
          rows={rows}
        />
      </div>
    </>
  );
}
