import { formatNumber } from 'formulast';
import { Headline, Note, Results, type ViewProps } from 'formulast/ui';
import { type PointerEvent, useLayoutEffect, useRef, useState } from 'react';

const INKS = ['#2340c8', '#e0662a', '#1f8a70', '#8c4fc4'];
const LIMIT = 1e12;

interface Mark {
  kind: string;
  curve: string;
  x: number;
  y: number | null;
}

function ticks(lo: number, hi: number, count: number) {
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9 && out.length < 40; k++)
    out.push(k === 0 ? 0 : k * step);
  return { out, step };
}

function label(v: number, step: number) {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) {
    const digits = Math.max(0, Math.min(8, Math.ceil(Math.log10(a / step))));
    return v
      .toExponential(digits)
      .replace(/\.?0+e/, 'e')
      .replace('e+', 'e');
  }
  const places = Math.max(0, Math.min(10, Math.ceil(-Math.log10(step) - 1e-9) + 1));
  return String(Number(v.toFixed(places)));
}

const show = (v: number) => formatNumber(Number(v.toPrecision(6)));

/** Value of a drawn curve at x, by interpolation. */
function at(pieces: number[][], x: number): number | null {
  for (const p of pieces) {
    if (p.length < 4 || x < p[0] || x > p[p.length - 2]) continue;
    let lo = 0;
    let hi = p.length / 2 - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (p[2 * m] <= x) lo = m;
      else hi = m;
    }
    const [xa, ya, xb, yb] = [p[2 * lo], p[2 * lo + 1], p[2 * hi], p[2 * hi + 1]];
    return xb === xa ? ya : ya + ((yb - ya) * (x - xa)) / (xb - xa);
  }
  return null;
}

function Dot({
  kind,
  x,
  y,
  ink,
  r = 4.5,
}: {
  kind: string;
  x: number;
  y: number;
  ink: string;
  r?: number;
}) {
  if (kind === 'crossing')
    return (
      <path
        d={`M${x} ${y - r - 1.5}l${r + 1.5} ${r + 1.5}l${-r - 1.5} ${r + 1.5}l${-r - 1.5} ${-r - 1.5}z`}
        fill="var(--ink)"
        stroke="#fff"
        strokeWidth={1.5}
      />
    );
  if (kind === 'max' || kind === 'min') {
    const s = kind === 'max' ? -1 : 1;
    return (
      <path
        d={`M${x} ${y + s * (r + 1)}L${x + r + 1} ${y - s * r}L${x - r - 1} ${y - s * r}z`}
        fill={ink}
        stroke="#fff"
        strokeWidth={1.5}
      />
    );
  }
  if (kind === 'intercept')
    return (
      <rect
        x={x - r + 0.5}
        y={y - r + 0.5}
        width={2 * r - 1}
        height={2 * r - 1}
        fill="#fff"
        stroke={ink}
        strokeWidth={2}
      />
    );
  return <circle cx={x} cy={y} r={r} fill={ink} stroke="#fff" strokeWidth={1.5} />;
}

export default function View({ inputs, outputs, spec, set }: ViewProps) {
  const d = outputs.drawing;
  const [x0, x1] = d.x as number[];
  const [y0, y1] = d.y as number[];
  const pieces = d.pieces as number[][][];
  const names = d.names as string[];
  const marks = outputs.points as Mark[];
  const kinds = spec.outputs.points.columns!.kind.options!;
  const v = outputs.variable as string;

  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(560);
  const [hover, setHover] = useState<{ x: number; mark?: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => el.clientWidth && setW(Math.max(260, Math.min(1000, el.clientWidth)));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const H = Math.round(Math.max(260, Math.min(440, W * 0.68)));
  const yt = ticks(y0, y1, H < 320 ? 5 : 7);
  const yl = yt.out.map((t) => label(t, yt.step));
  const L = Math.max(28, 12 + 7 * Math.max(1, ...yl.map((t) => t.length)));
  const [R, T, B] = [W - 10, 8, H - 24];
  const xt = ticks(x0, x1, Math.max(3, Math.floor((R - L) / 70)));
  const X = (x: number) => L + ((x - x0) / (x1 - x0)) * (R - L);
  const Y = (y: number) => B - ((y - y0) / (y1 - y0)) * (B - T);
  const seen = (m: Mark) => m.y !== null && m.y >= y0 && m.y <= y1;

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * H;
    if (px < L || px > R || py < T || py > B) return setHover(null);
    let best = 14;
    let mark: number | undefined;
    marks.forEach((m, i) => {
      if (!seen(m)) return;
      const dist = Math.hypot(X(m.x) - px, Y(m.y!) - py);
      if (dist < best) [best, mark] = [dist, i];
    });
    setHover({
      x: mark === undefined ? x0 + ((px - L) / (R - L)) * (x1 - x0) : marks[mark].x,
      mark,
    });
  };

  const go = (shift: number, zoom: number) => {
    const mid = (x0 + x1) / 2 + shift * (x1 - x0);
    const half = ((x1 - x0) * zoom) / 2;
    const tidy = (t: number) => Math.max(-LIMIT, Math.min(LIMIT, Number(t.toPrecision(10))));
    const [a, b] = [tidy(mid - half), tidy(mid + half)];
    if (b - a < 1e-6) return;
    setHover(null);
    set('from', a);
    set('to', b);
  };

  const path = (p: number[]) => {
    let s = '';
    for (let i = 0; i < p.length; i += 2)
      s += `${i ? 'L' : 'M'}${X(p[i]).toFixed(1)} ${Y(p[i + 1]).toFixed(1)}`;
    return s;
  };
  const picked = hover?.mark !== undefined ? marks[hover.mark] : undefined;
  const present = Object.keys(kinds).filter((k) =>
    marks.some((m) => m.kind === k && (seen(m) || k === 'pole')),
  );
  const { points, curves, ...singles } = spec.outputs;
  const rest = {
    ...spec,
    chart: undefined,
    headline: undefined,
    outputs: { points, curves, ...singles },
  };
  const others = { ...outputs, summary: null, note: null };

  return (
    <>
      <Headline
        label={spec.outputs.summary.label}
        value={<span data-output="summary">{outputs.summary}</span>}
      />
      <div ref={box}>
        <figure className="fx-chart">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`Plot of ${names.join(', ')} for ${v} from ${show(x0)} to ${show(x1)}`}
            style={{ touchAction: 'pan-y', cursor: 'crosshair' }}
            onPointerMove={move}
            onPointerDown={move}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
          >
            <defs>
              <clipPath id="plot-area">
                <rect x={L} y={T} width={R - L} height={B - T} />
              </clipPath>
            </defs>
            {yt.out.map((t, i) => (
              <g key={`y${t}`}>
                <line
                  x1={L}
                  x2={R}
                  y1={Y(t)}
                  y2={Y(t)}
                  stroke={t === 0 ? 'var(--muted)' : 'var(--line)'}
                />
                <text x={L - 6} y={Y(t) + 4} textAnchor="end">
                  {yl[i]}
                </text>
              </g>
            ))}
            {xt.out.map((t) => {
              const text = label(t, xt.step);
              const half = 3.5 * text.length;
              return (
                <g key={`x${t}`}>
                  <line
                    x1={X(t)}
                    x2={X(t)}
                    y1={T}
                    y2={B}
                    stroke={t === 0 ? 'var(--muted)' : 'var(--line)'}
                  />
                  <text x={Math.min(W - half, Math.max(half, X(t)))} y={H - 6} textAnchor="middle">
                    {text}
                  </text>
                </g>
              );
            })}
            <rect x={L} y={T} width={R - L} height={B - T} fill="none" stroke="var(--edge)" />
            <g clipPath="url(#plot-area)">
              {marks.map((m, i) =>
                m.kind === 'pole' ? (
                  <line
                    key={i}
                    x1={X(m.x)}
                    x2={X(m.x)}
                    y1={T}
                    y2={B}
                    stroke={INKS[d.on[i]]}
                    strokeDasharray="4 4"
                    strokeOpacity={0.6}
                  />
                ) : null,
              )}
              {pieces.map((ps, i) =>
                ps.map((p, j) =>
                  p.length === 2 ? (
                    <circle key={`${i}-${j}`} cx={X(p[0])} cy={Y(p[1])} r={2.5} fill={INKS[i]} />
                  ) : (
                    <path
                      key={`${i}-${j}`}
                      d={path(p)}
                      fill="none"
                      stroke={INKS[i]}
                      strokeWidth={2.25}
                      strokeLinejoin="round"
                    />
                  ),
                ),
              )}
              {hover && !picked && (
                <g>
                  <line x1={X(hover.x)} x2={X(hover.x)} y1={T} y2={B} stroke="var(--edge)" />
                  {pieces.map((ps, i) => {
                    const y = at(ps, hover.x);
                    return y === null ? null : (
                      <circle key={i} cx={X(hover.x)} cy={Y(y)} r={3.5} fill={INKS[i]} />
                    );
                  })}
                </g>
              )}
            </g>
            {marks.map((m, i) =>
              seen(m) ? (
                <g key={i}>
                  <title>{`${kinds[m.kind]} (${show(m.x)}, ${show(m.y!)})`}</title>
                  <Dot
                    kind={m.kind}
                    x={X(m.x)}
                    y={Y(m.y!)}
                    ink={INKS[d.on[i]]}
                    r={hover?.mark === i ? 6.5 : marks.length > 40 ? 3.5 : 4.5}
                  />
                </g>
              ) : null,
            )}
          </svg>
          <div
            style={{
              minHeight: 40,
              fontSize: 13,
              color: 'var(--soft)',
              marginTop: 6,
              fontVariantNumeric: 'tabular-nums',
            }}
            aria-live="polite"
          >
            {picked ? (
              <span>
                <strong>{kinds[picked.kind]}</strong> of {picked.curve}: ({show(picked.x)},{' '}
                {show(picked.y!)})
              </span>
            ) : hover ? (
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px' }}>
                <strong>
                  {v} = {show(hover.x)}
                </strong>
                {pieces.map((ps, i) => {
                  const y = at(ps, hover.x);
                  return (
                    <span key={i} style={{ color: INKS[i], fontWeight: 600 }}>
                      {y === null
                        ? '—'
                        : y < y0 || y > y1
                          ? 'off chart'
                          : `≈ ${formatNumber(Number(y.toPrecision(4)))}`}
                    </span>
                  );
                })}
              </span>
            ) : (
              <span style={{ color: 'var(--muted)' }}>Point at the plot to read values.</span>
            )}
          </div>
          <figcaption style={{ marginTop: 0 }}>
            {names.map((n, i) => (
              <span key={i} style={{ overflowWrap: 'anywhere' }}>
                <i style={{ background: INKS[i] }} />
                {n}
              </span>
            ))}
            {present.map((k) => (
              <span key={k}>
                <svg
                  width={14}
                  height={14}
                  viewBox="0 0 14 14"
                  style={{ width: 14, height: 14, flex: 'none' }}
                  aria-hidden="true"
                >
                  {k === 'pole' ? (
                    <line
                      x1={7}
                      x2={7}
                      y1={0}
                      y2={14}
                      stroke="var(--muted)"
                      strokeDasharray="3 2"
                    />
                  ) : (
                    <Dot kind={k} x={7} y={7} ink="var(--muted)" r={4} />
                  )}
                </svg>
                {kinds[k]}
              </span>
            ))}
          </figcaption>
        </figure>
        <div className="fx-acts" style={{ marginTop: 12, gap: 6 }}>
          <button type="button" className="fx-act" onClick={() => go(0, 0.5)}>
            Zoom in
          </button>
          <button type="button" className="fx-act" onClick={() => go(0, 2)}>
            Zoom out
          </button>
          <button type="button" className="fx-act" onClick={() => go(-0.5, 1)}>
            ← Left
          </button>
          <button type="button" className="fx-act" onClick={() => go(0.5, 1)}>
            Right →
          </button>
        </div>
      </div>
      {outputs.note && <Note>{outputs.note}</Note>}
      <Results spec={rest} outputs={others} inputs={inputs} />
    </>
  );
}
