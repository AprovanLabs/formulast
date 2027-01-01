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
  carried,
  followable,
  inputScale,
  pairable,
  rangeFor,
  type Stopped,
  shared,
  sweepable,
  targets,
  type WhatIf,
} from 'formulast/whatif';
import { Chart, FieldInput, Table } from 'formulast/whatif/ui';
import { useState } from 'react';
import {
  brief,
  column,
  type Done,
  Download,
  Entry,
  own,
  Pick,
  type Props,
  same,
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
  /** How many values the default range was made for. */
  count: number;
  /** The calculator's value and the field's shape when this was set. */
  was: Value;
  shape: string;
  /** The calculator's inputs when this was set. */
  at: Values;
  /** Whether the person changed the range. */
  edited?: boolean;
}

const shapeOf = (s: Spec) => JSON.stringify([s.unit, s.currency, s.format, s.min, s.max, s.label]);

const LINES = 4;

function draft(f: Props['f'], now: Values, input: string, count: number): Draft {
  const s = resolved(f, now).inputs[input];
  const sc = inputScale(s, now[input]);
  const base = {
    input,
    count,
    was: now[input] ?? null,
    shape: shapeOf(s),
    at: now,
  };
  if (sc) {
    const r = rangeFor(f, input, s, now[input], count);
    const steps = Math.max(2, Math.min(count, Math.round((r.to - r.from) / r.step) + 1));
    return { ...base, from: sc.value(r.from), to: sc.value(r.to), steps };
  }
  if (s.kind === 'choice') {
    const all = Object.keys(s.options!);
    const most = count > 5 ? 12 : LINES;
    const cur = String(now[input] ?? all[0]);
    const values = all.length <= most ? all : [cur, ...all.filter((k) => k !== cur)].slice(0, most);
    return { ...base, from: null, to: null, steps: values.length, values };
  }
  return { ...base, from: null, to: null, steps: 2 };
}

/** The draft brought up to date with the calculator. A range the person set stays while it fits. */
function current(f: Props['f'], now: Values, d: Draft): Draft {
  const s = resolved(f, now).inputs[d.input];
  const reshaped = shapeOf(s) !== d.shape;
  if (!reshaped && (d.edited || d.values || same(d.was, now[d.input] ?? null))) return d;
  if (d.edited && !d.values) {
    const old = resolved(f, d.at).inputs[d.input];
    const kept = { ...d, at: now, shape: shapeOf(s), was: now[d.input] ?? null };
    const alike = old.unit === s.unit && old.currency === s.currency && old.format === s.format;
    // A range set by hand moves into the new unit as the calculator's own value does.
    const [from, to] = [d.from, d.to].map((v) => carried(f, d.input, v, d.at, now));
    if (from !== null && to !== null) {
      if (from !== to && !wrong(s, from) && !wrong(s, to)) return { ...kept, from, to };
    } else if (alike && !wrong(s, d.from) && !wrong(s, to)) return kept;
  }
  return draft(f, now, d.input, d.count);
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
            <Entry
              spec={s}
              label="From"
              value={d.from}
              onChange={(from) => set({ ...d, from, edited: true })}
            />
            <Entry
              spec={s}
              label="To"
              value={d.to}
              onChange={(to) => set({ ...d, to, edited: true })}
            />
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
  const specs = resolved(f, now, outs);
  const can = sweepable(f, now, outs).filter((k) => {
    const s = specs.inputs[k];
    return !!inputScale(s) || s.kind === 'choice' || s.kind === 'boolean';
  });
  const shown = followable(f, now, outs).filter((k) => isScalar(f.outputs[k]));
  const [oneSet, setOne] = useState<Draft | null>(() =>
    can[0] ? draft(f, now, can[0], 11) : null,
  );
  const [twoSet, setTwo] = useState<Draft | null>(null);
  const [picked, setOut] = useState<string>();
  const out = picked ?? targets(f, now, outs)[0] ?? shown[0] ?? '';
  const a = useAnalysis<Result>(f);
  const fresh = oneSet ? current(f, now, oneSet) : can[0] ? draft(f, now, can[0], 11) : null;
  // An untouched input that the calculator has emptied gives way to one in use.
  const one =
    fresh &&
    !fresh.edited &&
    now[fresh.input] === null &&
    (oneSet?.was ?? null) !== null &&
    can[0] &&
    can[0] !== twoSet?.input &&
    now[can[0]] !== null
      ? draft(f, now, can[0], fresh.count)
      : fresh;
  const pairs = (k: string) => !one || pairable(f, one.input, k, now, outs);
  const two = twoSet && pairs(twoSet.input) ? current(f, now, twoSet) : null;
  // Loading a value from these results leaves the range where it is.
  const keep = (inputs: Values) => {
    const hold = (d: Draft | null) => d && { ...d, was: inputs[d.input] ?? null };
    setOne(hold(one));
    setTwo(hold(two));
    setOut(out);
    load(inputs);
  };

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
  const ready = prepare(f.inputs, now, outs);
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
          : one.edited
            ? { ...one, steps: Math.min(one.steps, 10) }
            : draft(f, now, one.input, 10),
      );
  };
  const others = can.filter(pairs);
  const first = (k: string) => {
    const both = !!two && pairable(f, k, two.input, now, outs);
    if (!both) setTwo(null);
    setOne(draft(f, now, k, both ? 10 : 11));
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
        {(others.length > 0 || two) && (
          <AxisForm
            f={f}
            now={now}
            d={two && usable(two) ? two : null}
            set={setTwo}
            options={others}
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
        {a.done && (ok || same(a.done.base, now)) ? (
          <div className="fx-out" data-stale={!ok || a.error ? true : undefined}>
            <Swept
              f={f}
              done={a.done}
              out={(a.done.q as { outputs: string[] }).outputs[0]}
              load={keep}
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
  done,
  out,
  load,
}: {
  f: Props['f'];
  done: Done<Result>;
  out: string;
  load: Props['load'];
}) {
  const { result: r, base, mixed: differs, used, reads } = done;
  const specs = resolved(f, base);
  const [x, z] = r.vary;
  const each = r.rows.map((c, i) => resolved(f, used[i], { ...c.outputs, ...reads[i] }));
  const live = r.rows.map((c, i) => (c.outputs ? i : -1)).filter((i) => i >= 0);
  const inOf = (k: string) =>
    shared(
      specs.inputs[k],
      each.map((e) => e.inputs[k]),
    ).spec;
  const xs = finer(inOf(x.input), x.values);
  const outOf = (i: number) => each[i]?.outputs[out] ?? specs.outputs[out];
  const { spec: ys, mixed: relabelled } = shared(specs.outputs[out], live.map(outOf));
  // A number whose label alone changes can still be charted.
  const mixed = differs.includes(out) || (relabelled && ys.kind !== 'number');
  const named = live.some((i) => outOf(i).label !== outOf(live[0]).label);
  const cellText = (i: number, v: Value) => own(outOf(i), named, v);
  const unlike = mixed && (
    <p className="fx-note">
      These results are in different units or measures, so they aren’t charted together.
    </p>
  );
  const failed = r.rows.filter((c) => c.error);
  const at = (c: Cell | undefined) => c?.outputs?.[out] ?? null;
  const open = (i: number) => load(used[i]);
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

  const col = column(
    'y',
    f.outputs[out],
    r.rows.map((c, i) => (c.outputs ? outOf(i) : undefined)),
  );

  if (!z) {
    const columns = { x: xs, y: ys };
    const rows = r.rows.map((c) => ({ x: c.inputs[x.input], y: at(c) }));
    const flat =
      numeric &&
      !mixed &&
      rows.length > 1 &&
      !failed.length &&
      rows.every((w) => w.y === rows[0].y);
    return (
      <>
        {numeric && unlike}
        {numeric && !mixed && !flat && rows.filter((w) => w.y !== null).length > 1 && (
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
                    <td className={numeric ? 'fx-num' : 'wi-text'}>{cellText(i, at(c))}</td>
                  )}
                  <td className="wi-end">
                    {!c.error && (
                      <button
                        type="button"
                        className="fx-link"
                        aria-label={`Load ${xs.label} ${brief(xs, c.inputs[x.input])}`}
                        onClick={() => open(i)}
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
            columns={{
              x: xs,
              ...col.columns,
              ...(failed.length ? { e: { kind: 'text', label: 'Problem' } as Spec } : {}),
            }}
            rows={rows.map((w, i) => ({ x: w.x, ...col.cell(i, w.y), e: r.rows[i].error ?? null }))}
          />
        </div>
      </>
    );
  }

  const zs = finer(inOf(z.input), z.values);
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
    !mixed && typeof v === 'number' && hi > lo
      ? Math.min(4, Math.floor(((v - lo) / (hi - lo)) * 5))
      : undefined;
  const unit = ys.format === 'duration' || ys.si ? '' : ys.unit ? ` (${ys.unit})` : '';
  return (
    <>
      {numeric && unlike}
      {numeric && !mixed && w <= LINES && (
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
                        <td
                          key={j}
                          className="fx-num"
                          data-shade={mixed ? 0 : shade(y)}
                          title={c?.error}
                        >
                          {c?.outputs ? (
                            <button
                              type="button"
                              aria-label={`${cellText(i * w + j, y)} at ${brief(xs, row.x)} and ${brief(zs, v)}. Load`}
                              onClick={() => open(i * w + j)}
                            >
                              {named || mixed
                                ? cellText(i * w + j, y)
                                : brief(ys.si ? ys : { ...ys, unit: undefined }, y)}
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
        {mixed || named ? (
          <Download
            f={f}
            name="sweep"
            columns={{ x: xs, z: zs, ...col.columns }}
            rows={r.rows.map((c, i) => ({
              x: c.inputs[x.input],
              z: c.inputs[z.input],
              ...col.cell(i, at(c)),
            }))}
          />
        ) : (
          <Download
            f={f}
            name="sweep"
            columns={{
              x: xs,
              ...Object.fromEntries(
                z.values.map((_, j) => [
                  `c${j}`,
                  { ...ys, label: `${ys.label} at ${zs.label} ${columns[`c${j}`].label}` },
                ]),
              ),
            }}
            rows={rows}
          />
        )}
      </div>
    </>
  );
}
