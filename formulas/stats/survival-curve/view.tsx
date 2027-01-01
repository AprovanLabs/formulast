import { formatNumber, formatValue, type Spec } from 'formulast';
import {
  Canvas,
  type Frame,
  Handle,
  Note,
  PALETTE,
  Results,
  Section,
  Table,
  type ViewProps,
} from 'formulast/ui';
import { readAt } from './km';

interface Pt {
  group: string;
  t: number;
  atRisk: number;
  censored: number;
  s: number;
  lo: number | null;
  hi: number | null;
}

const ink = (i: number) => PALETTE[i % PALETTE.length];
const num = (v: number) => formatNumber(Number(v.toPrecision(4)));
const pc = (v: number) => `${formatNumber(v, { decimals: 1 })}%`;
const pc1 = (v: number) => formatNumber(v, { decimals: 1 });
const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

function ticks(end: number, most: number) {
  const raw = end / most;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let i = 0; i * step <= end + step * 1e-9; i++) out.push(Number((i * step).toPrecision(10)));
  return out;
}

type XY = [number, number];

function stairs(pts: Pt[], pick: (p: Pt) => number): XY[] {
  const out: XY[] = [[0, 100]];
  let y = 100;
  for (const p of pts) {
    out.push([p.t, y]);
    y = pick(p);
    out.push([p.t, y]);
  }
  return out;
}

function band(pts: Pt[]): XY[] {
  const kept: Pt[] = [];
  for (const p of pts) {
    if (p.lo === null) {
      const last = kept[kept.length - 1];
      if (last) kept.push({ ...last, t: p.t });
      break;
    }
    kept.push(p);
  }
  if (!kept.length) return [];
  return [...stairs(kept, (p) => p.hi!), ...stairs(kept, (p) => p.lo!).reverse()];
}

function now(pts: Pt[], t: number) {
  const { last, atRisk } = readAt(pts, t);
  const end = pts[pts.length - 1];
  if (t > end.t && end.s > 0) return { s: null, lo: null, hi: null, atRisk };
  return last ? { ...last, atRisk } : { s: 100, lo: 100, hi: 100, atRisk };
}

const swatch = (i: number) => (
  <i
    style={{
      display: 'inline-block',
      width: 10,
      height: 10,
      borderRadius: 2,
      marginRight: 6,
      background: ink(i),
    }}
  />
);

export default function View({ spec, outputs: o, inputs, live, set }: ViewProps) {
  const groups: any[] = o.groups;
  const many = groups.length > 1;
  const byName = new Map<string, Pt[]>(groups.map((g) => [g.group, []]));
  let end = 0;
  let censored = false;
  for (const r of o.curve) {
    byName.get(r.group)!.push({
      group: r.group,
      t: r.time,
      atRisk: r.atRisk,
      censored: r.censored,
      s: r.survival,
      lo: r.low,
      hi: r.high,
    });
    end = Math.max(end, r.time);
    if (r.censored) censored = true;
  }
  const curves = [...byName.values()];
  const span = end > 0 ? end : 1;
  const whole = span >= 10 && span <= 400 && o.curve.every((r: any) => Number.isInteger(r.time));
  const at: number = typeof live.at === 'number' && live.at >= 0 ? live.at : o.readTime;
  const mark = Math.min(at, span);
  const axis = String(inputs.data?.columns?.[0] ?? '').trim() || 'Time';
  const bands: boolean = live.bands ?? inputs.bands;

  const only = (keep: (k: string) => boolean, extra: object = {}) => ({
    ...spec,
    outputs: Object.fromEntries(Object.entries(spec.outputs).filter(([k]) => keep(k))),
    ...extra,
  });
  const lead = only((k) => k === 'medianSurvival' || k === 'medianStatus', { chart: undefined });
  const rest = only(
    (k) =>
      !['medianSurvival', 'medianStatus', 'survivalAt', 'readTime'].includes(k) && k !== 'groups',
    { chart: { ...spec.chart, when: { curve: 0 } }, headline: false },
  );

  const riskRows = groups.length;
  const below = 82 + 18 * riskRows;

  const draw = (c: Frame) => {
    const [L, T, R, B] = c.box;
    const xt = ticks(span, c.width < 320 ? 4 : 6);
    const left = L - 48;
    return (
      <>
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line
              x1={L}
              x2={R}
              y1={c.y(v)}
              y2={c.y(v)}
              stroke={v ? 'var(--line)' : 'var(--edge)'}
              strokeDasharray={v === 50 ? '4 4' : undefined}
            />
            <text x={L - 8} y={c.y(v) + 4} textAnchor="end">{`${v}%`}</text>
          </g>
        ))}
        {xt.map((v) => (
          <text key={v} x={c.x(v)} y={B + 22} textAnchor="middle">
            {num(v)}
          </text>
        ))}
        {bands &&
          curves.map((pts, i) => (
            <path
              key={i}
              d={c.path(band(pts), true)}
              fill={ink(i)}
              fillOpacity={many ? 0.13 : 0.16}
            />
          ))}
        {curves.map((pts, i) => (
          <g key={i}>
            <path
              d={c.path(stairs(pts, (p) => p.s))}
              fill="none"
              stroke={ink(i)}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            <path
              d={pts
                .filter((p) => p.censored)
                .map((p) => `M${c.x(p.t).toFixed(1)} ${(c.y(p.s) - 4).toFixed(1)}v8`)
                .join('')}
              stroke={ink(i)}
              strokeWidth={1.5}
            />
          </g>
        ))}
        <line
          x1={c.x(mark)}
          x2={c.x(mark)}
          y1={T}
          y2={B}
          stroke="var(--soft)"
          strokeDasharray="3 3"
        />
        {curves.map((pts, i) => {
          const r = now(pts, at);
          return r.s === null ? null : (
            <circle
              key={i}
              cx={c.x(mark)}
              cy={c.y(r.s)}
              r={4}
              fill={ink(i)}
              stroke="#fff"
              strokeWidth={1.5}
            />
          );
        })}
        <text x={R} y={B + 40} textAnchor="end">
          {cut(axis, 24)}
        </text>
        <text x={left} y={B + 58} className="fx-strong">
          Number at risk
        </text>
        {curves.map((pts, i) => (
          <g key={i}>
            <rect x={left} y={B + 68 + 18 * i} width={9} height={9} fill={ink(i)}>
              <title>{groups[i].group}</title>
            </rect>
            {xt.map((v) => (
              <text key={v} x={c.x(v)} y={B + 77 + 18 * i} textAnchor="middle">
                {formatNumber(readAt(pts, v).atRisk)}
              </text>
            ))}
          </g>
        ))}
        <Handle
          x={mark}
          y={0}
          axis="x"
          step={whole ? 1 : undefined}
          xRange={[0, span]}
          label="Time to read survival at"
          text={num(mark)}
          color="#3a4260"
          onMove={(x) => set('at', x)}
        />
      </>
    );
  };

  const span2 = (a: number | null, b: number | null, f: (v: number) => string) =>
    a === null && b === null
      ? '—'
      : b === null
        ? `≥ ${f(a!)}`
        : `${a === null ? '—' : f(a)}–${f(b)}`;
  const text = (label: string): Spec => ({ kind: 'text', label });
  const int = (label: string): Spec => ({ kind: 'number', integer: true, label });

  return (
    <>
      <Results spec={lead} outputs={o} inputs={inputs} />
      <Section title="Survival curve">
        <figure className="fx-chart">
          <div style={{ padding: `12px 22px ${below}px 56px` }}>
            <Canvas
              label="Kaplan–Meier survival curves"
              x={[0, span]}
              y={[0, 100]}
              height={240}
              pad={0}
            >
              {draw}
            </Canvas>
          </div>
          <figcaption>
            {many &&
              groups.map((g, i) => (
                <span key={g.group}>
                  <i style={{ background: ink(i) }} />
                  {g.group}
                </span>
              ))}
            {censored && <span>Tick marks: censored</span>}
            {bands && <span>Shaded: {formatNumber(inputs.level)}% confidence</span>}
          </figcaption>
        </figure>
        <p className="fx-picked" aria-live="polite">
          At {num(at)} (drag the marker to change)
        </p>
        <div className="fx-scroll">
          <table className="fx-table">
            <thead>
              <tr>
                <th scope="col">{many ? 'Group' : 'Cases'}</th>
                <th scope="col" className="fx-num">
                  Survival
                </th>
                <th scope="col" className="fx-num">
                  Interval
                </th>
                <th scope="col" className="fx-num">
                  At risk
                </th>
              </tr>
            </thead>
            <tbody>
              {curves.map((pts, i) => {
                const r = now(pts, at);
                return (
                  <tr key={i}>
                    <td>
                      {swatch(i)}
                      {cut(groups[i].group, 18)}
                    </td>
                    <td className="fx-num">{r.s === null ? 'Beyond data' : pc(r.s)}</td>
                    <td className="fx-num">{r.lo === null ? '—' : `${span2(r.lo, r.hi, pc1)}%`}</td>
                    <td className="fx-num">{formatNumber(r.atRisk)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
      {many && (
        <Section title="Groups">
          <Table
            columns={{
              group: text('Group'),
              median: text('Median'),
              range: text('Interval'),
              mean: { kind: 'number', label: 'Mean' },
              events: text('Events'),
            }}
            rows={groups.map((g) => ({
              group: g.group,
              median: g.median === null ? 'Not reached' : num(g.median),
              range: span2(g.medianLow, g.medianHigh, num),
              mean: Number(g.mean.toPrecision(4)),
              events: `${formatValue(int(''), g.events)} of ${formatValue(int(''), g.subjects)}`,
            }))}
          />
          <Note>{`Mean is the restricted mean up to time ${num(o.restrictedTo)}.${groups.some((g) => g.medianLow !== null && g.medianHigh === null) ? ' ≥ means the upper end was not reached.' : ''}`}</Note>
        </Section>
      )}
      <Results spec={rest} outputs={o} inputs={inputs} />
    </>
  );
}
