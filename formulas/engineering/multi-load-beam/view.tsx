import { Canvas, type Frame, Handle, Note, PALETTE, Results, type ViewProps } from 'formulast/ui';
import { brief, unitOf } from '../_shared/w3-engineering-structure';

type Row = Record<string, any>;
const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const rowsOf = (v: unknown, ...keys: string[]): Row[] =>
  Array.isArray(v) ? (v.map((r) => (r && keys.every((k) => ok(r[k])) ? r : null)) as Row[]) : [];

const halo = {
  paintOrder: 'stroke',
  stroke: '#fff',
  strokeWidth: 3.5,
  strokeLinejoin: 'round',
} as const;

function stepOf(L: number) {
  const raw = L / 200;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return Number(([1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw).toPrecision(2));
}
const tidy = (x: number) => Number(x.toPrecision(10));

export default function View({ inputs, outputs, spec, live, update }: ViewProps) {
  const same = live.units === inputs.units;
  const now = same ? live : inputs;
  const L: number = inputs.length;
  const u = (q: Parameters<typeof unitOf>[1]) => unitOf(inputs.units, q);
  const step = stepOf(L);
  const points = rowsOf(now.pointLoads, 'at', 'load');
  const spreads = rowsOf(now.distributedLoads, 'start', 'end', 'load');
  const moments = rowsOf(now.moments, 'at', 'moment');
  const custom = inputs.support === 'custom' && now.support === 'custom';
  const sups: Row[] = custom
    ? rowsOf(now.supports, 'at')
    : outputs.reactions.map((r: Row) => ({ at: r.at, kind: r.kind }));
  const edit = (name: string, i: number, change: Row) =>
    update({ [name]: (now[name] as Row[]).map((r, j) => (j === i ? { ...r, ...change } : r)) });

  const bigP = Math.max(1e-12, ...points.map((p) => (p ? Math.abs(p.load) : 0)));
  const bigW = Math.max(
    1e-12,
    ...spreads.map((d) => (d ? Math.max(Math.abs(d.load), Math.abs(d.endLoad ?? d.load)) : 0)),
  );
  const H = 230;
  const beamY = 140;
  const [cP, cW, cM] = [PALETTE[1], PALETTE[2], PALETTE[5]];

  const arrow = (
    x: number,
    top: number,
    bottom: number,
    up: boolean,
    color: string,
    w = 2,
    head = 6,
  ) => {
    const tip = up ? top : bottom;
    const dir = up ? 1 : -1;
    return (
      <g key={x} stroke={color} fill={color}>
        <line x1={x} x2={x} y1={top} y2={bottom} strokeWidth={w} />
        <path
          d={`M${x} ${tip}l${-head * 0.7} ${dir * head * 1.3}h${head * 1.4}z`}
          strokeWidth={1}
        />
      </g>
    );
  };
  const anchor = (c: Frame, x: number) => (x < 50 ? 'start' : x > c.width - 50 ? 'end' : 'middle');

  const draw = (c: Frame) => {
    const k = c.height / H;
    const Y = (p: number) => p * k;
    const yv = (p: number) => c.yAt(Y(p));
    const top = Y(beamY) - 5;
    const base = Y(beamY) + 5;
    const ticks = c.width < 420 ? 4 : 6;
    return (
      <g fontSize={12}>
        {spreads.map((d, i) => {
          if (!d || d.end <= d.start) return null;
          const w1 = d.endLoad ?? d.load;
          const hgt = (w: number) => Y(14 + (30 * Math.abs(w)) / bigW);
          const [x0, x1] = [c.x(d.start), c.x(d.end)];
          const [h0, h1] = [hgt(d.load), hgt(w1)];
          const n = Math.max(1, Math.round((x1 - x0) / 22));
          const mid = (d.start + d.end) / 2;
          const len = d.end - d.start;
          const label =
            w1 === d.load
              ? `${brief(d.load)} ${u('spread')}`
              : `${brief(d.load)}→${brief(w1)} ${u('spread')}`;
          return (
            <g key={`w${i}`}>
              <Handle
                shape
                axis="x"
                x={mid}
                y={yv(beamY)}
                xRange={[len / 2, L - len / 2]}
                step={step}
                label={`Distributed load ${i + 1}`}
                text={`${brief(d.start)}–${brief(d.end)} ${u('length')}`}
                onMove={(x) => {
                  const s = Math.min(L - len, Math.max(0, tidy(x - len / 2)));
                  edit('distributedLoads', i, {
                    start: s,
                    end: s + len >= L - 1e-9 ? L : tidy(s + len),
                  });
                }}
              >
                <g transform={`translate(${-(x1 - x0) / 2} -5)`}>
                  <rect
                    x={0}
                    y={-Math.max(h0, h1)}
                    width={x1 - x0}
                    height={Math.max(h0, h1)}
                    fill="transparent"
                  />
                  <path
                    d={`M0 0V${-h0}L${x1 - x0} ${-h1}V0z`}
                    fill={cW}
                    fillOpacity={0.12}
                    stroke={cW}
                    strokeWidth={1.5}
                  />
                  {Array.from({ length: n }, (_, j) => {
                    const t = (j + 0.5) / n;
                    const w = d.load + (w1 - d.load) * t;
                    return arrow((x1 - x0) * t, -(h0 + (h1 - h0) * t), -1, w < 0, cW, 1.2, 4);
                  })}
                </g>
              </Handle>
              <text
                x={(x0 + x1) / 2}
                y={top - 6}
                textAnchor="middle"
                fill="var(--ink)"
                fontWeight={600}
                style={halo}
                pointerEvents="none"
              >
                {label}
              </text>
              {(['start', 'end'] as const).map((e) => (
                <Handle
                  key={e}
                  axis="x"
                  x={d[e]}
                  y={c.yAt(top - (e === 'start' ? h0 : h1))}
                  xRange={
                    e === 'start'
                      ? [0, Math.max(0, d.end - step)]
                      : [Math.min(L, d.start + step), L]
                  }
                  step={step}
                  label={`${e === 'start' ? 'Start' : 'End'} of distributed load ${i + 1}`}
                  text={`${brief(d[e])} ${u('length')}`}
                  onMove={(x) => edit('distributedLoads', i, { [e]: x })}
                >
                  <rect
                    x={-5}
                    y={-5}
                    width={10}
                    height={10}
                    fill="#fff"
                    stroke={cW}
                    strokeWidth={2.5}
                  />
                </Handle>
              ))}
            </g>
          );
        })}

        <rect
          x={c.x(0)}
          y={top}
          width={c.x(L) - c.x(0)}
          height={10}
          fill="var(--wash)"
          stroke="var(--ink)"
          strokeWidth={1.5}
        />

        {sups.map((s, i) => {
          if (!s) return null;
          const x = c.x(s.at);
          const r = (outputs.reactions as Row[]).find((q) => Math.abs(q.at - s.at) < 1e-9 * L);
          const wall = s.kind === 'fixed' && (s.at === 0 || s.at === L);
          const side = s.at === 0 ? -1 : 1;
          const glyph = wall ? (
            <g stroke="var(--ink)" strokeWidth={1.5}>
              <line x1={0} x2={0} y1={-26} y2={18} strokeWidth={3} />
              {[-22, -12, -2, 8, 16].map((y) => (
                <line key={y} x1={0} x2={side * 8} y1={y} y2={y + 7} />
              ))}
            </g>
          ) : s.kind === 'fixed' ? (
            <rect x={-11} y={5} width={22} height={14} fill="var(--ink)" />
          ) : (
            <g stroke="var(--ink)" strokeWidth={1.5}>
              <path d="M0 5L-10 21H10z" fill="#fff" />
              <line x1={-13} x2={13} y1={25} y2={25} />
            </g>
          );
          return (
            <g key={`s${i}`}>
              {custom ? (
                <Handle
                  axis="x"
                  x={s.at}
                  y={yv(beamY)}
                  xRange={[0, L]}
                  step={step}
                  label={`Support ${i + 1}`}
                  text={`${brief(s.at)} ${u('length')}`}
                  onMove={(v) => edit('supports', i, { at: v })}
                >
                  {glyph}
                </Handle>
              ) : (
                <g transform={`translate(${x} ${Y(beamY)})`}>{glyph}</g>
              )}
              {r && (
                <text x={x} y={base + 36} textAnchor={anchor(c, x)} fill="var(--soft)">
                  {`${r.force < 0 ? '↓' : '↑'} ${brief(Math.abs(r.force))} ${u('force')}`}
                </text>
              )}
            </g>
          );
        })}

        {moments.map((m, i) => {
          if (!m) return null;
          const s = m.moment < 0 ? -1 : 1;
          return (
            <g key={`m${i}`}>
              <Handle
                axis="x"
                x={m.at}
                y={yv(beamY)}
                xRange={[0, L]}
                step={step}
                label={`Applied moment ${i + 1}`}
                text={`${brief(m.at)} ${u('length')}`}
                onMove={(v) => edit('moments', i, { at: v })}
              >
                <g transform={`scale(${s} 1)`} stroke={cM} fill="none" strokeWidth={2.5}>
                  <path d="M-14 8A16 16 0 1 1 14 8" />
                  <path d="M12 14l-2-10l9 4z" fill={cM} strokeWidth={1} />
                </g>
              </Handle>
              <text
                x={c.x(m.at)}
                y={top - 30}
                textAnchor={anchor(c, c.x(m.at))}
                fill="var(--ink)"
                fontWeight={600}
                style={halo}
                pointerEvents="none"
              >
                {`${brief(Math.abs(m.moment))} ${u('moment')}`}
              </text>
            </g>
          );
        })}

        {points.map((p, i) => {
          if (!p) return null;
          const len = Y(70 + (40 * Math.abs(p.load)) / bigP);
          const x = c.x(p.at);
          return (
            <g key={`p${i}`}>
              <Handle
                axis="x"
                x={p.at}
                y={c.yAt(top - len)}
                xRange={[0, L]}
                step={step}
                label={`Point load ${i + 1}`}
                text={`${brief(p.at)} ${u('length')}`}
                onMove={(v) => edit('pointLoads', i, { at: v })}
              >
                <rect x={-10} y={0} width={20} height={len} fill="transparent" />
                {arrow(0, 0, len - 1, p.load < 0, cP, 3, 8)}
                <circle r={6} fill="#fff" stroke={cP} strokeWidth={3} />
              </Handle>
              <text
                x={x}
                y={top - len - 12}
                textAnchor={anchor(c, x)}
                fill="var(--ink)"
                fontWeight={600}
                style={halo}
                pointerEvents="none"
              >
                {`${brief(Math.abs(p.load))} ${u('force')}`}
              </text>
            </g>
          );
        })}

        {Array.from({ length: ticks + 1 }, (_, j) => {
          const v = (L * j) / ticks;
          return (
            <text
              key={j}
              x={c.x(v)}
              y={c.height - 6}
              textAnchor={j === 0 ? 'start' : j === ticks ? 'end' : 'middle'}
              fill="var(--muted)"
              fontSize={11}
            >
              {j === ticks ? `${brief(v)} ${u('length')}` : brief(v)}
            </text>
          );
        })}
      </g>
    );
  };

  // Fixing the axis gives round tick marks.
  const fit = <C extends object>(c: C): C => ({ ...c, xRange: [0, L] });
  const shown = {
    ...spec,
    layout: undefined,
    chart: spec.chart && fit(spec.chart),
    moreCharts: spec.moreCharts?.map(fit),
  };
  return (
    <>
      <Canvas
        label="Beam with loads and supports"
        x={[-L * 0.04, L * 1.04]}
        y={[0, H]}
        down
        height={H}
        pad={8}
      >
        {draw}
      </Canvas>
      <Note>
        Drag loads along the beam, or focus one and use the arrow keys.
        {custom ? ' Supports move too.' : ''}
      </Note>
      <Results spec={shown} outputs={outputs} inputs={inputs} />
    </>
  );
}
