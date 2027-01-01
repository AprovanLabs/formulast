import { formatNumber, formatValue } from 'formulast';
import { Canvas, type Frame, Handle, PALETTE, Results, type ViewProps } from 'formulast/ui';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { type Kind, marked, nice, payoff, profile, type Row, type Setup, setup } from './pricing';

type Pt = [number, number];
type Span = [number, number];

const PRESETS: [string, [Kind, number, number][]][] = [
  ['Long call', [['call', 1, 0]]],
  ['Long put', [['put', 1, 0]]],
  [
    'Bull call spread',
    [
      ['call', 1, 0],
      ['call', -1, 1],
    ],
  ],
  [
    'Bear put spread',
    [
      ['put', 1, 0],
      ['put', -1, -1],
    ],
  ],
  [
    'Straddle',
    [
      ['call', 1, 0],
      ['put', 1, 0],
    ],
  ],
  [
    'Strangle',
    [
      ['put', 1, -1],
      ['call', 1, 1],
    ],
  ],
  [
    'Butterfly',
    [
      ['call', 1, -1],
      ['call', -2, 0],
      ['call', 1, 1],
    ],
  ],
  [
    'Iron condor',
    [
      ['put', 1, -2],
      ['put', -1, -1],
      ['call', -1, 1],
      ['call', 1, 2],
    ],
  ],
  [
    'Covered call',
    [
      ['stock', 1, 0],
      ['call', -1, 1],
    ],
  ],
  [
    'Collar',
    [
      ['stock', 1, 0],
      ['put', 1, -1],
      ['call', -1, 1],
    ],
  ],
];

/** Results already shown above the chart. */
const ABOVE = ['expiryProfit', 'earlyProfit', 'maxProfit', 'maxLoss'];

const round = (v: number, step: number) =>
  Math.min(1e7, Math.max(0.01, Number((Math.round(v / step) * step).toPrecision(12))));

function ticks(lo: number, hi: number, count: number) {
  const s = nice(hi - lo, count);
  const out: number[] = [];
  for (let k = Math.ceil(lo / s - 1e-9); k * s <= hi + s * 1e-9; k++)
    out.push(Number((k * s).toPrecision(12)));
  return out;
}

const usable = (i: Setup) =>
  [i.spot, i.days, i.volatility, i.multiplier].every((v) => typeof v === 'number' && v > 0) &&
  [i.elapsed, i.shift, i.rate, i.dividend, i.fee].every((v) => typeof v === 'number') &&
  Array.isArray(i.legs) &&
  i.legs.length > 0 &&
  i.legs.every((l) => typeof l.contracts === 'number' && l.contracts > 0);

export default function View({ inputs, outputs, spec, live, update }: ViewProps<Setup>) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(560);
  const [held, hold] = useState<{ x: Span; y: Span } | null>(null);
  const clip = useId().replace(/[^a-zA-Z0-9]/g, '');
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => el.clientWidth && setW(Math.max(260, Math.min(900, el.clientWidth)));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const now = usable(live) ? live : inputs;
  const { later, after, fees, legs, at } = setup(now);
  const p = profile(legs, fees);
  const cash = (v: number) => formatValue(spec.outputs.expiryProfit, v);
  const short = (v: number, step: number) => {
    const d = Math.max(0, Math.min(4, Math.ceil(-Math.log10(step) + 0.5)));
    const a = Math.abs(v);
    const [m, u] = a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e4 ? [1e3, 'k'] : [1, ''];
    return `${v < 0 ? '−' : ''}${formatNumber(a / m, { decimals: m > 1 ? 1 : d })}${u}`;
  };

  const x: Span = held?.x ?? outputs.limits.range;
  const strikes = legs.filter((l) => l.kind !== 'stock').map((l) => l.k);
  const xs = [
    ...new Set([
      ...Array.from({ length: 121 }, (_, j) => x[0] + ((x[1] - x[0]) * j) / 120),
      ...[...strikes, ...p.breakevens].filter((v) => v > x[0] && v < x[1]),
    ]),
  ].sort((a, b) => a - b);
  const end: Pt[] = xs.map((v) => [v, payoff(legs, v, fees)]);
  const early: Pt[] = xs.map((v) => [v, marked(legs, v, later, fees)]);
  let y: Span;
  if (held) y = held.y;
  else {
    const vs = [...end, ...early].map((q) => q[1]);
    let [a, b] = [Math.min(0, ...vs), Math.max(0, ...vs)];
    if (b - a < 1e-9) [a, b] = [a - 1, b + 1];
    const r = (b - a) * 0.08;
    y = [a - r, b + r];
  }

  const narrow = W < 480;
  const H = narrow ? 340 : 380;
  const yt = ticks(y[0], y[1], 5);
  const ys = yt.length > 1 ? yt[1] - yt[0] : 1;
  const yLabels = yt.map((v) => short(v, ys));
  const L = 14 + 7 * Math.max(...yLabels.map((t) => t.length));
  const [R, T, B] = [14, 30, 62];
  const kx = (x[1] - x[0]) / (W - L - R);
  const ky = (y[1] - y[0]) / (H - T - B);
  const xt = ticks(x[0], x[1], narrow ? 5 : 7);
  const xstep = xt.length > 1 ? xt[1] - xt[0] : 1;
  const grab = nice(x[1] - x[0], 200);
  const drag = (on: boolean) => hold(on ? { x, y } : null);

  // Legs sharing a strike share one handle.
  const groups = new Map<number, number[]>();
  legs.forEach((l, j) => {
    if (l.kind === 'stock') return;
    groups.set(l.k, [...(groups.get(l.k) ?? []), j]);
  });
  const move = (which: number[], k: number) =>
    update({
      legs: now.legs.map((l, j) =>
        which.includes(j) ? { ...l, strike: k, price: null } : l,
      ) as any,
    });
  const name = (j: number) => {
    const l = now.legs[j];
    return `${l.side === 'buy' ? '+' : '−'}${formatNumber(l.contracts)}${l.kind === 'call' ? 'C' : 'P'}`;
  };

  const preset = (list: [Kind, number, number][]) => {
    const width = nice(
      now.spot * Math.max(0.04, (now.volatility / 100) * Math.sqrt(now.days / 365) * 0.8),
      1,
    );
    const step = nice(now.spot, 100);
    const mid = round(now.spot, step);
    const rows: Row[] = list.map(([kind, n, o]) => ({
      kind,
      side: n > 0 ? 'buy' : 'sell',
      contracts: Math.abs(n),
      strike: kind === 'stock' ? null : round(mid + o * width, step),
      price: null,
    }));
    update({ legs: rows as any, scenario: null });
  };

  const when =
    after === 0
      ? 'Today'
      : `After ${formatNumber(after, { decimals: 1 }).replace(/\.0$/, '')} days`;
  const shown = Math.min(x[1], Math.max(x[0], at));
  const e0 = payoff(legs, at, fees);
  const e1 = marked(legs, at, later, fees);
  const tone = (v: number) => (v < -p.eps ? 'var(--bad)' : v > p.eps ? PALETTE[2] : 'var(--ink)');
  const cell = (label: string, v: string, color?: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{label}</div>
      <div style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', color }}>{v}</div>
    </div>
  );
  const limit = (v: number | null) => (v === null ? 'Unlimited' : v === 0 ? 'None' : cash(v));

  const draw = (c: Frame) => {
    const [left, right, top, bottom, zero] = [c.x(x[0]), c.x(x[1]), c.y(y[1]), c.y(y[0]), c.y(0)];
    const area = c.path([[x[0], 0], ...end, [x[1], 0]], true);
    const lane = bottom + 40;
    const last = end[end.length - 1][1];
    const open =
      p.maxProfit === null && last > 0
        ? 'Unlimited profit →'
        : p.maxLoss === null && last < 0
          ? 'Unlimited loss →'
          : '';
    let edge = -Infinity;
    const sorted = [...groups.entries()].sort((a, b) => a[0] - b[0]);
    return (
      <>
        <defs>
          <clipPath id={`${clip}u`}>
            <rect x={left} y={top} width={right - left} height={Math.max(0, zero - top)} />
          </clipPath>
          <clipPath id={`${clip}d`}>
            <rect x={left} y={zero} width={right - left} height={Math.max(0, bottom - zero)} />
          </clipPath>
          <clipPath id={`${clip}a`}>
            <rect x={left} y={top - 2} width={right - left} height={bottom - top + 4} />
          </clipPath>
        </defs>
        {yt.map((v, j) => (
          <g key={v}>
            <line
              x1={left}
              x2={right}
              y1={c.y(v)}
              y2={c.y(v)}
              stroke={v === 0 ? 'var(--muted)' : 'var(--line)'}
            />
            <text x={left - 8} y={c.y(v) + 4} textAnchor="end">
              {yLabels[j]}
            </text>
          </g>
        ))}
        {xt.map((v) => (
          <text key={v} x={c.x(v)} y={bottom + 17} textAnchor={c.x(v) > W - 24 ? 'end' : 'middle'}>
            {short(v, xstep)}
          </text>
        ))}
        <path d={area} fill={PALETTE[2]} fillOpacity={0.14} clipPath={`url(#${clip}u)`} />
        <path d={area} fill="var(--bad)" fillOpacity={0.1} clipPath={`url(#${clip}d)`} />
        {now.spot >= x[0] && now.spot <= x[1] && (
          <line
            x1={c.x(now.spot)}
            x2={c.x(now.spot)}
            y1={top}
            y2={bottom}
            stroke="var(--edge)"
            strokeDasharray="2 4"
            strokeWidth={1.5}
          />
        )}
        <g clipPath={`url(#${clip}a)`} fill="none" strokeLinejoin="round">
          <path d={c.path(end)} stroke={PALETTE[0]} strokeWidth={2.5} />
          {later.t > 0 && (
            <path d={c.path(early)} stroke={PALETTE[1]} strokeWidth={2} strokeDasharray="6 4" />
          )}
        </g>
        {p.breakevens
          .filter((v) => v > x[0] && v < x[1])
          .map((v) => (
            <circle key={v} cx={c.x(v)} cy={zero} r={3.5} fill="var(--ink)">
              <title>Breakeven {cash(v)}</title>
            </circle>
          ))}
        {open && (
          <text
            x={right - 4}
            y={last > 0 ? top + 12 : bottom - 6}
            textAnchor="end"
            style={{
              fill: 'var(--ink)',
              fontWeight: 600,
              paintOrder: 'stroke',
              stroke: '#fff',
              strokeWidth: 4,
            }}
          >
            {open}
          </text>
        )}
        <line x1={c.x(shown)} x2={c.x(shown)} y1={top - 12} y2={bottom} stroke="var(--ink)" />
        {later.t > 0 && (
          <circle
            cx={c.x(shown)}
            cy={c.y(Math.min(y[1], Math.max(y[0], e1)))}
            r={4}
            fill={PALETTE[1]}
          />
        )}
        <circle
          cx={c.x(shown)}
          cy={c.y(Math.min(y[1], Math.max(y[0], e0)))}
          r={4}
          fill={PALETTE[0]}
        />
        <Handle
          x={shown}
          y={c.yAt(top - 14)}
          axis="x"
          xRange={x}
          step={grab}
          label="Move evaluated price"
          text={cash(at)}
          color="#141a33"
          onDrag={drag}
          onMove={(v) => update({ scenario: v })}
        />
        {sorted.length > 0 && (
          <line x1={left} x2={right} y1={lane} y2={lane} stroke="var(--line)" strokeWidth={2} />
        )}
        {sorted.map(([k, which]) => {
          const label = which.map(name).join(' ');
          const half = label.length * 3.4 + 4;
          const px = c.x(k);
          const room = px - half > edge && px - half > 0 && px + half < W;
          if (room) edge = px + half;
          const long = which.every((j) => legs[j].n > 0);
          const mixed = !long && which.some((j) => legs[j].n > 0);
          const ink = mixed ? '#141a33' : long ? PALETTE[2] : '#b3261e';
          return (
            <Handle
              key={which[0]}
              x={k}
              y={c.yAt(lane)}
              axis="x"
              xRange={[Math.max(0.01, x[0]), Math.min(1e7, x[1])]}
              step={grab}
              label={`Strike of ${label}`}
              text={`${label} at ${cash(k)}`}
              onDrag={drag}
              onMove={(v) => move(which, v)}
            >
              <rect
                x={-7}
                y={-7}
                width={14}
                height={14}
                rx={3}
                fill={ink}
                stroke="#fff"
                strokeWidth={1.5}
              />
              {room && (
                <text y={20} textAnchor="middle" style={{ fontSize: 11 }}>
                  {label}
                </text>
              )}
            </Handle>
          );
        })}
      </>
    );
  };

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '10px 16px',
          paddingBottom: 12,
          borderBottom: '1px solid var(--line)',
        }}
      >
        {cell(`At expiry, ${cash(at)}`, cash(e0), tone(e0))}
        {cell(when, cash(e1), tone(e1))}
        {cell('Maximum profit', limit(p.maxProfit))}
        {cell('Maximum loss', limit(p.maxLoss))}
      </div>
      <figure className="fx-chart" style={{ margin: '8px 0', paddingBottom: 8 }}>
        <div ref={box}>
          <Canvas
            label="Profit or loss by underlying price"
            x={[x[0] - L * kx, x[1] + R * kx]}
            y={[y[0] - B * ky, y[1] + T * ky]}
            height={H}
            pad={0}
          >
            {draw}
          </Canvas>
        </div>
        <figcaption>
          <span>
            <i style={{ background: PALETTE[0] }} />
            At expiry
          </span>
          {later.t > 0 && (
            <span>
              <i style={{ background: PALETTE[1] }} />
              {when}
            </span>
          )}
          <span>
            <i style={{ background: 'var(--ink)', borderRadius: '50%' }} />
            Breakeven
          </span>
          <span className="fx-axis">Dotted line: current price</span>
        </figcaption>
      </figure>
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          fontSize: 14,
          margin: '16px 0 12px',
        }}
      >
        <span style={{ whiteSpace: 'nowrap' }}>Evaluate after</span>
        <input
          type="range"
          min={0}
          max={now.days}
          step={now.days >= 10 ? 1 : now.days / 20}
          value={after}
          onChange={(e) => update({ elapsed: Number(e.target.value) })}
          style={{ flex: 1, minWidth: 0, accentColor: PALETTE[1] }}
        />
        <span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          {formatNumber(after, { decimals: after % 1 ? 1 : 0 })} of {formatNumber(now.days)} days
        </span>
      </label>
      <p className="fx-muted" style={{ fontSize: 13, margin: '0 0 12px' }}>
        Drag the top handle to try a price. Drag a square to move a strike; a moved leg is repriced
        at its model value.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
        {PRESETS.map(([title, list]) => (
          <button key={title} type="button" className="fx-act" onClick={() => preset(list)}>
            {title}
          </button>
        ))}
      </div>
      <Results
        spec={{
          ...spec,
          chart: { ...spec.chart!, when: { spot: null } },
          layout: undefined,
          headline: false,
          outputs: Object.fromEntries(
            Object.entries(spec.outputs).map(([k, o]) => [
              k,
              ABOVE.includes(k) ? { ...o, hidden: true } : o,
            ]),
          ),
        }}
        inputs={inputs as any}
        outputs={outputs}
      />
    </>
  );
}
