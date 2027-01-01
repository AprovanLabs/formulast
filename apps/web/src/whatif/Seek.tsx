import { prepare, resolved, type Spec, type Value, type Values } from 'formulast';
import {
  adjustable,
  apart,
  carried,
  overlay,
  type Point,
  type Sought,
  scaleOf,
  targets,
  tidy,
} from 'formulast/whatif';
import { Chart, Figures, Headline } from 'formulast/whatif/ui';
import { useState } from 'react';
import { brief, Entry, full, Pick, type Props, same, Trouble, useAnalysis, wrong } from './shared';

/** The current result, rounded the way it is shown. */
function startFor(s: Spec, v: Value | undefined): Value {
  if (v === undefined || v === null) return s.kind === 'number' ? NaN : '';
  if (typeof v !== 'number') return v;
  if (s.decimals !== undefined) return Number(v.toFixed(Math.min(s.decimals, 20)));
  if (s.format === 'money') return Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : tidy(v, 4);
  return tidy(v, 5);
}

export function Seek({ f, now, outs, load }: Props) {
  const specs = resolved(f, now, outs);
  const ins = adjustable(f, now, outs);
  const goals = targets(f, now, outs);
  const [input, setInput] = useState(ins[0] ?? '');
  const [output, setOutput] = useState(goals[0] ?? '');
  const [target, setTarget] = useState<Value | undefined>(undefined);
  const [from, setFrom] = useState<Value>(null);
  const [to, setTo] = useState<Value>(null);
  /** The inputs in force when the range was set. */
  const [at, setAt] = useState<Values>(now);
  const a = useAnalysis<Sought>(f);

  if (!ins.length || !goals.length)
    return (
      <p className="wi-pad wi-lede">
        Working backward needs a number or date to adjust and another to aim at. This calculator
        doesn’t have both with these inputs.
      </p>
    );
  const k = ins.includes(input) ? input : ins[0];
  const o = goals.includes(output) ? output : goals[0];
  const xs = specs.inputs[k];
  const ys = specs.outputs[o];
  const goal = target === undefined || o !== output ? startFor(ys, outs[o]) : target;
  const old = resolved(f, at).inputs[k];
  const alike = old.unit === xs.unit && old.currency === xs.currency && old.format === xs.format;
  const keep = (v: Value): Value =>
    k !== input || v === null ? null : (carried(f, k, v, at, now) ?? (alike ? v : null));
  const [lo, hi] = [keep(from), keep(to)];
  const free = { ...ys, optional: false, integer: false };
  const bound = { ...xs, optional: true };
  const ready = prepare(f.inputs, now, outs);
  const backwards = lo !== null && hi !== null && scaleOf(xs)!.at(lo)! >= scaleOf(xs)!.at(hi)!;
  const ok =
    ready.ok && !wrong(free, goal, false) && !wrong(bound, lo) && !wrong(bound, hi) && !backwards;

  const go = () => {
    if (!ok) return;
    setInput(k);
    setOutput(o);
    setTarget(goal);
    setFrom(lo);
    setTo(hi);
    setAt(now);
    a.start(now, {
      type: 'seek',
      input: k,
      output: o,
      target: goal as number,
      ...(lo !== null ? { from: lo as number } : {}),
      ...(hi !== null ? { to: hi as number } : {}),
    });
  };

  const d = a.done;
  const r = d?.result;
  const withValue = (v: number | string) =>
    full(f, overlay(f, d!.base, { [r!.input]: v }), { ...d!.reads[0], ...r!.outputs });
  const use = (v: number | string) => load(withValue(v));
  const applied = !!r && r.value !== undefined && same(now, withValue(r.value));
  const then = d && r ? resolved(f, d.used[0] ?? d.base, { ...d.reads[0], ...r.outputs }) : specs;
  const moved = !!d && !applied && !same(now, d.base);

  return (
    <div className="fx-body">
      <form
        className="fx-form wi-stack"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <p className="wi-lede">Set the result you want and find the input that gets you there.</p>
        <div className="wi-group">
          <Pick
            label="Result"
            value={o}
            options={goals}
            specs={specs.outputs}
            onChange={(v) => {
              setOutput(v);
              setTarget(undefined);
            }}
          />
          <Entry
            spec={ys}
            label="Target"
            free
            value={goal}
            onChange={(v) => {
              setOutput(o);
              setTarget(v);
            }}
          />
        </div>
        <Pick
          label="By changing"
          value={k}
          options={ins}
          specs={specs.inputs}
          onChange={(v) => {
            setInput(v);
            setFrom(null);
            setTo(null);
          }}
        />
        <details className="fx-more">
          <summary>Limit the range</summary>
          <div className="wi-pair">
            {(['Lowest', 'Highest'] as const).map((label, i) => (
              <Entry
                key={label}
                spec={xs}
                label={label}
                optional
                placeholder="Any"
                value={i ? hi : lo}
                onChange={(v) => {
                  setInput(k);
                  setAt(now);
                  setFrom(i ? lo : v);
                  setTo(i ? v : lo);
                }}
              />
            ))}
          </div>
          {backwards && <div className="fx-error">Lowest must be below highest.</div>}
        </details>
        <div className="wi-acts">
          <button type="submit" className="wi-go" disabled={!ok || a.busy}>
            {a.busy ? 'Searching…' : 'Find value'}
          </button>
          {a.busy && (
            <button type="button" className="fx-link" onClick={a.stop}>
              Stop
            </button>
          )}
        </div>
      </form>
      <div className="fx-results" aria-live="polite">
        <Trouble error={!ready.ok ? ready.error : a.error} />
        {r && d ? (
          <div
            className="fx-out"
            data-stale={a.busy || a.error ? true : undefined}
            data-status={r.status}
          >
            {moved && (
              <p className="fx-note">The calculator’s inputs have changed since this search.</p>
            )}
            <Answer r={r} base={d.base} specs={then} use={use} applied={applied} />
            <Trace r={r} trace={d.trace} home={d.base[r.input]} specs={then} />
          </div>
        ) : (
          !a.error && (
            <p className="fx-muted">
              {a.busy
                ? 'Searching…'
                : `${xs.label} is ${brief(xs, now[k])} now, and ${ys.label} is ${brief(ys, outs[o])}.`}
            </p>
          )
        )}
      </div>
    </div>
  );
}

function Answer({
  r,
  base,
  specs,
  use,
  applied,
}: {
  r: Sought;
  base: Values;
  specs: { inputs: Record<string, Spec>; outputs: Record<string, Spec> };
  use: (v: number | string) => void;
  applied: boolean;
}) {
  const xs = specs.inputs[r.input];
  const ys = specs.outputs[r.output];
  const button = (v: number | string, main = false) => (
    <button
      type="button"
      className={main ? 'wi-go' : 'fx-act'}
      aria-label={main ? undefined : `Use ${brief(xs, v)} for ${xs.label}`}
      onClick={() => use(v)}
    >
      {main ? 'Use this value' : 'Use'}
    </button>
  );
  if (r.status === 'found')
    return (
      <>
        <Headline
          label={xs.label}
          value={brief(xs, r.value!)}
          note={`${ys.label}: ${brief(ys, r.result)}. Was ${brief(xs, base[r.input])}.`}
        />
        <div className="wi-acts">
          {applied ? (
            <span className="fx-muted">Now in the calculator.</span>
          ) : (
            button(r.value!, true)
          )}
        </div>
        {r.others && (
          <p className="fx-note">
            {ys.label} also crosses {brief(ys, r.target)}{' '}
            {r.others
              .slice(0, 2)
              .map((b) => `between ${brief(xs, b.from)} and ${brief(xs, b.to)}`)
              .join(' and ')}
            . Limit the range to search there.
          </p>
        )}
      </>
    );

  const title =
    r.status === 'jump'
      ? `${ys.label} jumps past ${brief(ys, r.target)}`
      : r.status === 'limit'
        ? 'The search reached its limit'
        : `No answer for ${ys.label} of ${brief(ys, r.target)}`;
  const sides: [Point, string, string][] = [];
  if (r.jump) {
    const { before, after } = r.jump;
    const close = !xs.integer && brief(xs, before.value) === brief(xs, after.value);
    const [p, q] = close
      ? [`just below ${brief(xs, before.value)}`, `just above ${brief(xs, after.value)}`]
      : apart(xs, before.value, after.value);
    const [m, n] = apart(ys, before.result, after.result);
    sides.push([before, p, m], [after, q, n]);
  } else if (r.closest && r.reason !== 'flat')
    sides.push([r.closest, brief(xs, r.closest.value), brief(ys, r.closest.result)]);
  return (
    <>
      <div className="wi-warn">
        <strong>{title}</strong>
        <p>{r.message.replace(/^No answer found\. /, '')}</p>
      </div>
      {sides.length > 0 && (
        <Figures
          items={sides.map(([p, x, y]) => ({
            label: `${r.jump ? '' : 'Closest: '}${xs.label} ${x}`,
            value: (
              <span className="wi-side">
                {y} {button(p.value)}
              </span>
            ),
          }))}
        />
      )}
    </>
  );
}

/** The points tried, around the answer. */
function Trace({
  r,
  trace,
  home,
  specs,
}: {
  r: Sought;
  home: Value;
  trace: Point[];
  specs: { inputs: Record<string, Spec>; outputs: Record<string, Spec> };
}) {
  const xs = specs.inputs[r.input];
  const ys = specs.outputs[r.output];
  if (xs.kind !== 'number' || ys.kind !== 'number' || r.reason === 'flat') return null;
  const pts = (trace as { value: number; result: number }[])
    .slice()
    .sort((p, q) => p.value - q.value);
  const mid = (r.value ?? r.jump?.before.value ?? r.closest?.value) as number | undefined;
  let [x0, x1] = [pts[0]?.value, pts[pts.length - 1]?.value];
  if (mid !== undefined && typeof home === 'number' && pts.length > 6) {
    // Far-off probes would flatten the part that matters.
    const gap = Math.abs(mid - home) || Math.abs(mid) / 4 || 1;
    const [lo, hi] = [
      Math.max(x0, Math.min(mid, home) - gap),
      Math.min(x1, Math.max(mid, home) + gap),
    ];
    if (hi > lo) [x0, x1] = [lo, hi];
  }
  if (pts.length < 3) return null;
  // The chart labels points by position in the list, so space them evenly.
  if (!(x1 > x0)) return null;
  const along = (x: number) => {
    let i = 1;
    while (i < pts.length - 1 && pts[i].value < x) i++;
    const [p, q] = [pts[i - 1], pts[i]];
    return p.result + ((q.result - p.result) * (x - p.value)) / (q.value - p.value);
  };
  const rows = Array.from({ length: 61 }, (_, i) => {
    const x = i === 60 ? x1 : x0 + ((x1 - x0) * i) / 60;
    return { x, y: along(x) };
  });
  const ysAll = pts.map((p) => p.result);
  const [lo, hi] = [Math.min(...ysAll), Math.max(...ysAll)];
  const t = r.target as number;
  const lines: { x?: number; y?: number; label?: string }[] = [];
  if (t >= lo - (hi - lo) && t <= hi + (hi - lo)) lines.push({ y: t, label: 'Target' });
  if (r.value !== undefined) lines.push({ x: r.value as number });
  return (
    <Chart
      chart={{ type: 'line', table: 't', x: 'x', y: ['y'], scale: 'fit', lines }}
      columns={{ x: xs, y: ys }}
      rows={rows}
      values={{}}
    />
  );
}
