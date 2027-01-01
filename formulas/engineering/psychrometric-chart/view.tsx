import { formatValue } from 'formulast';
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
import { useLayoutEffect, useRef, useState } from 'react';
import {
  dewOf,
  enthalpy,
  pressureAt,
  pws,
  ratioFromWet,
  ratioOf,
  satRatio,
  scale,
  T_MAX,
  T_MIN,
  vaporOf,
  wetOf,
} from './air';

type Row = Record<string, any>;
type Pt = [number, number];
const KEYS = [
  { rh: 'humidity', wet: 'wetBulb', dew: 'dewPoint', ratio: 'ratio', t: 'dryBulb' },
  { rh: 'endHumidity', wet: 'endWetBulb', dew: 'endDewPoint', ratio: 'endRatio', t: 'endDryBulb' },
] as const;
const INKS = [PALETTE[0], PALETTE[1]];
const halo = {
  paintOrder: 'stroke',
  stroke: '#fff',
  strokeWidth: 3,
  strokeLinejoin: 'round',
} as const;
const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const fix = (x: number, d: number) => Number(x.toFixed(d)) + 0;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

interface Axes {
  x0: number;
  x1: number;
  dx: number;
  y1: number;
  dy: number;
}

function axesFor(ts: number[], ws: number[], us: boolean): Axes {
  const lo = Math.min(...ts);
  const hi = Math.max(...ts);
  const [a, b, dx] = us ? [20, 110, 10] : [-10, 50, 10];
  const step = us ? 20 : 10;
  const x0 = Math.min(a, Math.floor((lo - dx / 2) / step) * step);
  const x1 = Math.max(b, Math.ceil((hi + dx / 2) / step) * step);
  const top = Math.max(...ws);
  const std = us ? 200 : 30;
  const need = top < std * 0.3 ? std / 2 : Math.max(std, top * 1.15);
  const dy =
    (us ? [20, 25, 50, 100, 200, 250, 500] : [2.5, 5, 10, 20, 25, 50, 100]).find(
      (d) => need / d <= 8,
    ) ?? 1000;
  return { x0, x1, dx: x1 - x0 > (us ? 130 : 70) ? dx * 2 : dx, y1: Math.ceil(need / dy) * dy, dy };
}

/** Width available, so margins can be set in pixels. */
function useRoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(560);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => el.clientWidth && setRoom(Math.max(260, Math.min(900, el.clientWidth)));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, room] as const;
}

export default function View({ inputs, outputs, spec, live, update }: ViewProps) {
  const [ref, room] = useRoom();
  const [held, setHeld] = useState<Axes | null>(null);
  const us = inputs.units === 'us';
  const s = scale(us);
  const p = ok(inputs.pressure) ? inputs.pressure * s.p : pressureAt((inputs.altitude ?? 0) * s.z);
  const tu = us ? '°F' : '°C';
  const wu = us ? 'gr/lb' : 'g/kg';
  const hu = us ? 'Btu/lb' : 'kJ/kg';
  const states: Row[] = outputs.states;
  const same =
    live.units === inputs.units && live.mode === inputs.mode && live.known === inputs.known;
  const known = inputs.known as 'rh' | 'wet' | 'dew' | 'ratio';

  const pts = states.map((r, n) => {
    const k = KEYS[n];
    let t = s.tIn(r.dryBulb);
    let w = r.humidityRatio / s.w;
    if (same && held && ok(live[k.t]) && ok(live[k[known]])) {
      t = s.tIn(live[k.t]);
      const v = live[k[known]];
      w =
        known === 'rh'
          ? ratioOf((v / 100) * pws(t), p)
          : known === 'ratio'
            ? v / s.w
            : known === 'dew'
              ? satRatio(s.tIn(v), p)
              : ratioFromWet(t, Math.min(t, s.tIn(v)), p, us);
      w = clamp(w, 1e-6, satRatio(t, p));
    }
    return { t, w };
  });
  const ax =
    held ??
    axesFor(
      states.map((r) => r.dryBulb),
      states.map((r) => r.humidityRatio),
      us,
    );
  const X = (t: number) => s.tOut(t);
  const Y = (w: number) => w * s.w;

  const move = (n: number, x: number, y: number) => {
    const k = KEYS[n];
    const t = clamp(s.tIn(x), T_MIN, T_MAX);
    const ws = satRatio(t, p);
    const w = clamp(y / s.w, ratioOf(0.01 * pws(t), p), ws);
    let v: number;
    if (known === 'rh') v = clamp(fix((100 * vaporOf(w, p)) / pws(t), 1), 1, 100);
    else if (known === 'ratio') {
      const cap = Math.floor(Math.min(200 * (us ? 7 : 1), Y(ws)) * 100) / 100;
      v = clamp(fix(Y(w), 2), us ? 0.07 : 0.01, cap);
    } else {
      const dew = dewOf(w, p, t) ?? -80;
      const c = known === 'dew' ? Math.max(-80, dew) : Math.max(-60, wetOf(t, w, p, us, dew));
      // Round down so the result never passes the dry bulb.
      v = Math.min(x, Math.floor(X(c) * 100 + 1e-6) / 100);
    }
    update({ [k.t]: x, [k[known]]: v });
  };

  const t0 = s.tIn(ax.x0);
  const t1 = s.tIn(ax.x1);
  const wTop = ax.y1 / s.w;
  const curve = (rh: number): Pt[] => {
    const out: Pt[] = [];
    const N = 60;
    for (let i = 0; i <= N; i++) {
      const t = t0 + ((t1 - t0) * i) / N;
      const w = ratioOf(rh * pws(t), p);
      if (w > wTop) {
        const [pt, pw] = out[out.length - 1] ?? [X(t), Y(w)];
        const q = (ax.y1 - pw) / (Y(w) - pw || 1);
        out.push([pt + (X(t) - pt) * q, ax.y1]);
        break;
      }
      out.push([X(t), Y(w)]);
    }
    return out;
  };

  const draw = (c: Frame) => {
    const narrow = c.width < 420;
    const fs = narrow ? 10.5 : 11.5;
    const [L, R, B, T] = [c.x(ax.x0), c.x(ax.x1), c.y(0), c.y(ax.y1)];
    const sat = curve(1);
    // Where the saturation curve crosses a given humidity ratio.
    const tSat = (w: number) => dewOf(w, p, 90) ?? -100;
    const xt: number[] = [];
    for (let v = ax.x0; v <= ax.x1 + 1e-9; v += ax.dx) xt.push(v);
    const yt: number[] = [];
    for (let v = 0; v <= ax.y1 + 1e-9; v += ax.dy) yt.push(v);

    const hStep = us
      ? ax.y1 > 300
        ? 20
        : ax.y1 < 150
          ? 5
          : 10
      : ax.y1 > 40
        ? 40
        : ax.y1 < 20
          ? 10
          : 20;
    const hs: { h: number; a: Pt; b: Pt }[] = [];
    const hEnd = enthalpy(t1, wTop, us);
    for (let h = Math.ceil(enthalpy(t0, 0, us) / hStep) * hStep; h < hEnd; h += hStep) {
      const wAt = (t: number) =>
        (h - enthalpy(t, 0, us)) / (enthalpy(t, 1, us) - enthalpy(t, 0, us));
      let [lo, hi] = [t0 - 60, t1];
      for (let i = 0; i < 30; i++) {
        const m = (lo + hi) / 2;
        if (enthalpy(m, satRatio(m, p), us) < h) lo = m;
        else hi = m;
      }
      let ta = lo;
      let wa = wAt(ta);
      if (ta < t0 || wa > wTop) continue;
      if (wa <= 0) continue;
      let tb = ta + (h - enthalpy(ta, 0, us)) / (enthalpy(1, 0, us) - enthalpy(0, 0, us));
      let wb = 0;
      if (tb > t1) {
        tb = t1;
        wb = wAt(t1);
      }
      ta = X(ta);
      wa = Y(wa);
      hs.push({ h, a: [ta, wa], b: [X(tb), Y(wb)] });
    }

    const rhs = narrow ? [0.2, 0.4, 0.6, 0.8] : [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    let line: Pt[] = [];
    if (pts.length === 2) {
      line = held
        ? Array.from({ length: 41 }, (_, i) => {
            const t = pts[0].t + ((pts[1].t - pts[0].t) * i) / 40;
            return [X(t), Y(Math.min(satRatio(t, p), pts[0].w + ((pts[1].w - pts[0].w) * i) / 40))];
          })
        : (outputs.path as Row[]).map((r) => [r.dryBulb, r.humidityRatio]);
    }
    let head = '';
    if (line.length > 1) {
      const [ex, ey] = [c.x(line[40][0]), c.y(line[40][1])];
      const [mx, my] = [c.x(line[20][0]), c.y(line[20][1])];
      const [nx, ny] = [c.x(line[22][0]), c.y(line[22][1])];
      const d = Math.hypot(nx - mx, ny - my);
      if (d > 0 && Math.hypot(ex - c.x(line[0][0]), ey - c.y(line[0][1])) > 50) {
        const [ux, uy] = [(nx - mx) / d, (ny - my) / d];
        head = `M${mx + ux * 7} ${my + uy * 7}L${mx - ux * 5 - uy * 6} ${my - uy * 5 + ux * 6}L${mx - ux * 5 + uy * 6} ${my - uy * 5 - ux * 6}z`;
      }
    }
    const every = narrow && xt.length > 6 ? 2 : 1;

    return (
      <g fontSize={fs}>
        <g stroke="var(--line)">
          {xt.map((v) => {
            const top = Math.min(ax.y1, Y(satRatio(s.tIn(v), p)));
            return <line key={v} x1={c.x(v)} x2={c.x(v)} y1={B} y2={c.y(top)} />;
          })}
          {yt.slice(1).map((v) => {
            const left = Math.max(ax.x0, X(tSat(v / s.w)));
            return left < ax.x1 ? (
              <line key={v} x1={c.x(left)} x2={R} y1={c.y(v)} y2={c.y(v)} />
            ) : null;
          })}
        </g>
        {hs.map((e) => (
          <path
            key={e.h}
            d={c.path([e.a, e.b])}
            stroke="var(--edge)"
            strokeDasharray="3 4"
            fill="none"
          />
        ))}
        {rhs.map((r) => {
          const cv = curve(r);
          const end = cv[cv.length - 1];
          const show = narrow || Math.round(r * 10) % 2 === 0;
          // Labels step down across the curves so they stay apart.
          const goal = Math.min(end[1] * 0.97, ax.y1 * (0.95 - (0.8 - r) * 0.9));
          const at = cv.find((q) => q[1] >= goal) ?? end;
          return (
            <g key={r}>
              <path d={c.path(cv)} stroke={PALETTE[6]} strokeWidth={1.2} fill="none" />
              {show && (
                <text
                  x={Math.min(R - 14, c.x(at[0]))}
                  y={c.y(at[1])}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="var(--muted)"
                  fontSize={fs - 1}
                  style={halo}
                >
                  {`${Math.round(r * 100)}%`}
                </text>
              )}
            </g>
          );
        })}
        <path d={c.path(sat)} stroke="var(--ink)" strokeWidth={2} fill="none" />
        <path d={`M${L} ${B}H${R}V${T}`} stroke="var(--ink)" fill="none" />
        {hs.map((e, i) => {
          if (narrow && i % 2) return null;
          const x = c.x(e.a[0]) - 6;
          const y = c.y(e.a[1]) - 6;
          return x > L + 8 ? (
            <text key={e.h} x={x} y={y} textAnchor="end" fill="var(--muted)" fontSize={fs - 1}>
              {e.h}
            </text>
          ) : null;
        })}
        <text x={L} y={T + 4} fill="var(--muted)">
          {`Enthalpy, ${hu}`}
        </text>
        <text x={L} y={T + 4 + fs + 4} fill="var(--muted)">
          {`${fix(p / s.p, us ? 2 : 1)} ${us ? 'psia' : 'kPa'}`}
        </text>
        {xt.map((v, i) =>
          i % every ? null : (
            <text key={v} x={c.x(v)} y={B + 15} textAnchor="middle" fill="var(--soft)">
              {v}
            </text>
          ),
        )}
        {yt.map((v) => (
          <text key={v} x={R + 5} y={c.y(v)} dominantBaseline="central" fill="var(--soft)">
            {v}
          </text>
        ))}
        <text x={(L + R) / 2} y={B + 31} textAnchor="middle" fill="var(--ink)">
          {`Dry-bulb temperature, ${tu}`}
        </text>
        <text
          transform={`translate(${R + (ax.y1 >= 100 ? 40 : 33)} ${(T + B) / 2}) rotate(-90)`}
          textAnchor="middle"
          fill="var(--ink)"
        >
          {`Humidity ratio, ${wu}`}
        </text>
        {line.length > 1 && (
          <>
            <path d={c.path(line)} stroke="var(--ink)" strokeWidth={2.5} fill="none" />
            {head && <path d={head} fill="var(--ink)" />}
          </>
        )}
        {pts.map((q, n) => {
          const x = c.x(X(q.t));
          const y = c.y(Y(q.w));
          const other = pts[1 - n];
          const right = other ? q.t >= other.t : true;
          const flip = right ? x > R - 80 : x < L + 80;
          const toRight = right !== flip;
          const above = y > B - 26 || (other && q.w > other.w && flip);
          const rh = (100 * vaporOf(q.w, p)) / pws(q.t);
          return (
            <text
              key={n}
              x={x + (toRight ? 11 : -11)}
              y={clamp(y + (above ? -12 : 20), T + 12, B - 6)}
              textAnchor={toRight ? 'start' : 'end'}
              fill="var(--ink)"
              fontWeight={600}
              style={{ ...halo, strokeWidth: 4 }}
              pointerEvents="none"
            >
              {`${fix(X(q.t), 1)}°, ${Math.round(rh)}%`}
            </text>
          );
        })}
        {pts.map((q, n) => (
          <Handle
            key={n}
            x={X(q.t)}
            y={Y(q.w)}
            color={INKS[n]}
            label={pts.length === 1 ? 'Air state' : n ? 'Final state' : 'Starting state'}
            text={`${fix(X(q.t), 1)} ${tu}, ${fix(Y(q.w), 1)} ${wu}`}
            step={[us ? 1 : 0.5, us ? 2 : 0.25]}
            xRange={[Math.max(ax.x0, X(T_MIN)), Math.min(ax.x1, X(T_MAX))]}
            yRange={[0, ax.y1]}
            onMove={(x, y) => move(n, x, y)}
            onDrag={(d) => setHeld(d ? ax : null)}
          />
        ))}
      </g>
    );
  };

  const cols = spec.outputs.states.columns as Record<string, any>;
  const rest = { ...spec.outputs };
  delete rest.states;
  if (states.length > 1) delete rest.enthalpy;
  const text = (label: string) => ({ kind: 'text' as const, label });
  const compare = Object.keys(cols)
    .filter((k) => k !== 'state' && k !== 'pressure')
    .map((k) => {
      const r: Row = { name: cols[k].label };
      states.forEach((st, n) => {
        r[`s${n}`] = st[k] === null ? '—' : formatValue(cols[k], st[k]);
      });
      return r;
    });
  const heads: Record<string, any> = { name: text('Property') };
  states.forEach((st, n) => {
    heads[`s${n}`] = text(st.state);
  });

  const H = Math.min(Math.max(200, room * 1.1), Math.max(320, Math.min(480, room * 0.62)));
  const [ml, mr, mt, mb] = [16, ax.y1 >= 100 ? 48 : 42, 10, 40];
  const kx = (ax.x1 - ax.x0) / (room - ml - mr);
  const ky = ax.y1 / (H - mt - mb);
  return (
    <>
      <div ref={ref}>
        <Canvas
          label="Psychrometric chart"
          x={[ax.x0 - ml * kx, ax.x1 + mr * kx]}
          y={[-mb * ky, ax.y1 + mt * ky]}
          height={H}
          pad={0}
        >
          {draw}
        </Canvas>
      </div>
      <Note>
        {pts.length === 2 ? 'Drag the blue start or the orange end' : 'Drag the point'}, or focus it
        and use the arrow keys. Curves show relative humidity; dashed lines show constant enthalpy.
      </Note>
      <Results
        spec={{ ...spec, chart: undefined, outputs: rest }}
        outputs={outputs}
        inputs={inputs}
      />
      <Section title="Air properties">
        <Table columns={heads} rows={compare} />
      </Section>
    </>
  );
}
