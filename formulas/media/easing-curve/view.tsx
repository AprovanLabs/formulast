import { Canvas, Handle, PALETTE, Results, type ViewProps } from 'formulast/ui';
import { useRef, useState } from 'react';
import { type Curve, cssOf, ease, extent, PRESETS, presetOf, Y_MAX, Y_MIN } from './curve';

type Range = [number, number];
const KEYS = ['x1', 'y1', 'x2', 'y2'] as const;

const within = (v: unknown, lo: number, hi: number, or: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or;

/** Room for the usual overshoot, widened in half steps when a point lies beyond. */
const fit = (c: Curve): Range => [
  Math.max(Y_MIN, Math.min(-0.5, Math.floor(Math.min(c[1], c[3]) * 4) / 4)),
  Math.min(Y_MAX, Math.max(1.5, Math.ceil(Math.max(c[1], c[3]) * 4) / 4)),
];

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;

export default function View({ inputs, outputs, live, update, set, spec }: ViewProps) {
  const c = KEYS.map((k, i) =>
    i % 2 ? within(live[k], Y_MIN, Y_MAX, inputs[k]) : within(live[k], 0, 1, inputs[k]),
  ) as unknown as Curve;
  const at = within(live.at, 0, 100, inputs.at) / 100;
  const now = ease(c, at);
  const [held, setHeld] = useState<Range | null>(null);
  const range = held ?? fit(c);
  const hold = (on: boolean) => setHeld(on ? range : null);
  const active = presetOf(c);

  const [lo, hi] = extent(c);
  const place = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const dot = useRef<HTMLDivElement>(null);
  const play = () => {
    const ms = Math.min(10000, Math.max(100, inputs.duration));
    for (const a of dot.current?.getAnimations?.() ?? []) a.cancel();
    dot.current?.animate?.([{ left: place(0) }, { left: place(1) }], {
      duration: ms,
      easing: cssOf(c),
      iterations: 2,
      direction: 'alternate',
    });
  };

  const shown = outputs.samples.length > 41 ? [] : outputs.samples;
  const { profile: _p, ...rest } = spec.outputs;
  const results = { ...rest };
  for (const k of ['overshoot', 'undershoot'])
    if (!outputs[k]) results[k] = { ...results[k], hidden: true };

  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons */}
      <div className="fx-brushes" role="group" aria-label="Presets" style={{ marginBottom: 0 }}>
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            className="fx-act"
            aria-pressed={p === active}
            onClick={() => update({ x1: p.c[0], y1: p.c[1], x2: p.c[2], y2: p.c[3] })}
          >
            {p.name}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 300px', maxWidth: 460, minWidth: 0, margin: '0 auto' }}>
          <Canvas label="Easing curve" x={[0, 1]} y={range} height={420} pad={30} grid={0.25}>
            {(g) => {
              const [X, Y] = [g.x, g.y];
              const label = { fontSize: 12, fill: 'var(--muted)' };
              return (
                <>
                  <rect
                    x={X(0)}
                    y={Y(1)}
                    width={X(1) - X(0)}
                    height={Y(0) - Y(1)}
                    fill="var(--brand-wash)"
                    fillOpacity={0.5}
                    stroke="var(--edge)"
                  />
                  <line
                    x1={X(0)}
                    y1={Y(0)}
                    x2={X(1)}
                    y2={Y(1)}
                    stroke="var(--edge)"
                    strokeDasharray="4 4"
                  />
                  {[0, 1].map((v) => (
                    <text key={v} x={X(0) - 8} y={Y(v) + 4} textAnchor="end" {...label}>
                      {v}
                    </text>
                  ))}
                  <text x={X(0.5)} y={g.height - 2} textAnchor="middle" {...label}>
                    Time
                  </text>
                  <text
                    transform={`translate(12 ${Y(0.5)}) rotate(-90)`}
                    textAnchor="middle"
                    {...label}
                  >
                    Progress
                  </text>
                  <line
                    x1={X(at)}
                    x2={X(at)}
                    y1={g.box[1]}
                    y2={g.box[3]}
                    stroke={PALETTE[2]}
                    strokeDasharray="3 3"
                  />
                  <path
                    d={g.path([
                      [0, 0],
                      [c[0], c[1]],
                    ])}
                    stroke={PALETTE[0]}
                    strokeWidth={1.5}
                  />
                  <path
                    d={g.path([
                      [1, 1],
                      [c[2], c[3]],
                    ])}
                    stroke={PALETTE[1]}
                    strokeWidth={1.5}
                  />
                  <path
                    d={`M${X(0)} ${Y(0)}C${X(c[0])} ${Y(c[1])} ${X(c[2])} ${Y(c[3])} ${X(1)} ${Y(1)}`}
                    fill="none"
                    stroke="var(--ink)"
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                  {shown.map((s: any) => (
                    <circle
                      key={s.elapsed}
                      cx={X(s.elapsed / 100)}
                      cy={Y(s.eased)}
                      r={2.5}
                      fill="var(--ink)"
                    />
                  ))}
                  <circle
                    cx={X(at)}
                    cy={Y(now)}
                    r={5}
                    fill={PALETTE[2]}
                    stroke="#fff"
                    strokeWidth={2}
                  />
                  <Handle
                    x={at}
                    y={range[0]}
                    axis="x"
                    step={0.01}
                    xRange={[0, 1]}
                    label="Inspected time"
                    text={`${Math.round(at * 100)}% → ${pct(now)}`}
                    onMove={(v) => set('at', Math.round(v * 100))}
                  >
                    <rect
                      x={-6}
                      y={-6}
                      width={12}
                      height={12}
                      rx={2}
                      fill={PALETTE[2]}
                      stroke="#fff"
                      strokeWidth={2}
                    />
                  </Handle>
                  <Handle
                    bind={{ x: 'x1', y: 'y1' }}
                    label="First control point"
                    onDrag={hold}
                    yRange={[Y_MIN, Y_MAX]}
                    color={PALETTE[0]}
                  />
                  <Handle
                    bind={{ x: 'x2', y: 'y2' }}
                    label="Second control point"
                    onDrag={hold}
                    yRange={[Y_MIN, Y_MAX]}
                    color={PALETTE[1]}
                  />
                </>
              );
            }}
          </Canvas>
        </div>
        <div
          style={{
            flex: '1 1 280px',
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <span style={{ fontSize: 14, color: 'var(--muted)' }}>
                Motion preview, {Math.round(at * 100)}% of the time
              </span>
              <button type="button" className="fx-act" onClick={play}>
                Play
              </button>
            </div>
            <div style={{ position: 'relative', height: 28, margin: '0 12px' }}>
              <div
                style={{
                  position: 'absolute',
                  top: 13,
                  left: place(0),
                  right: `calc(100% - ${place(1)})`,
                  borderTop: '2px solid var(--line)',
                }}
              />
              {[0, 1].map((v) => (
                <div
                  key={v}
                  style={{
                    position: 'absolute',
                    top: 6,
                    height: 16,
                    left: place(v),
                    borderLeft: '1.5px solid var(--edge)',
                  }}
                />
              ))}
              <div
                ref={dot}
                style={{
                  position: 'absolute',
                  top: 4,
                  left: place(now),
                  width: 20,
                  height: 20,
                  marginLeft: -10,
                  borderRadius: 5,
                  background: PALETTE[2],
                }}
              />
            </div>
          </div>
          <Results
            spec={{
              ...spec,
              chart: undefined,
              outputs: Object.fromEntries(
                Object.entries(results).filter(([, s]) => s.kind !== 'table' && !s.syntax),
              ),
            }}
            outputs={outputs}
            inputs={inputs}
          />
        </div>
      </div>
      <Results
        spec={{
          ...spec,
          chart: undefined,
          outputs: Object.fromEntries(
            Object.entries(results).filter(([, s]) => s.kind === 'table' || s.syntax),
          ),
        }}
        outputs={outputs}
        inputs={inputs}
      />
    </>
  );
}
