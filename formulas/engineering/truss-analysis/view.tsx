import { Canvas, type Frame, Note, PALETTE, Results, type ViewProps } from 'formulast/ui';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { brief, unitOf } from '../_shared/w3-engineering-structure';

type Row = Record<string, any>;
const TENSION = PALETTE[0];
const COMPRESSION = PALETTE[1];
const ZERO = PALETTE[3];
const ink = (v: number) => (v > 0 ? TENSION : v < 0 ? COMPRESSION : ZERO);
const halo = {
  paintOrder: 'stroke',
  stroke: '#fff',
  strokeWidth: 3.5,
  strokeLinejoin: 'round',
} as const;

function Arrow({
  x,
  y,
  dx,
  dy,
  len,
}: {
  x: number;
  y: number;
  dx: number;
  dy: number;
  len: number;
}) {
  // Tip at (x, y), pointing along (dx, dy).
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    <g transform={`translate(${x} ${y}) rotate(${deg})`}>
      <line x1={-len} x2={-6} stroke="var(--ink)" strokeWidth={2} />
      <path d="M0 0L-9 -4.5V4.5z" fill="var(--ink)" />
    </g>
  );
}

function Swatch({ color, text, dash }: { color: string; text: string; dash?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
      <svg width={20} height={8} aria-hidden="true">
        <line
          x1={1}
          x2={19}
          y1={4}
          y2={4}
          stroke={color}
          strokeWidth={dash ? 2 : 4}
          strokeDasharray={dash ? '4 3' : undefined}
        />
      </svg>
      {text}
    </span>
  );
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

export default function View({ inputs, outputs, spec }: ViewProps) {
  const [ref, room] = useRoom();
  const [pick, setPick] = useState<string | null>(null);
  const joints: Row[] = outputs.geometry;
  const bars: Row[] = outputs.memberForces;
  const at = new Map(joints.map((j) => [j.joint as string, j]));
  const fu = unitOf(inputs.units, 'force');
  const lu = unitOf(inputs.units, 'length');
  const xs = joints.map((j) => j.x as number);
  const ys = joints.map((j) => j.y as number);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0) || 1;
  const w = Math.max(x1 - x0, size * 0.02);
  const h = Math.max(y1 - y0, size * 0.02);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const big = Math.max(1e-12, ...bars.map((b) => Math.abs(b.force)));
  const bigLoad = Math.max(1e-12, ...joints.map((j) => Math.hypot(j.loadRight, j.loadUp)));
  const moves = joints.map((j) => Math.hypot(j.moveRight ?? 0, j.moveUp ?? 0));
  const most = Math.max(...moves);
  // The table below lists the same values for keyboard users.
  const mark = (m: string) => ({
    onPointerEnter: (e: { pointerType: string }) => e.pointerType === 'mouse' && setPick(m),
    onClick: () => setPick(m),
  });
  const leave = {
    onPointerLeave: (e: { pointerType: string }) => e.pointerType === 'mouse' && setPick(null),
  };
  const narrow = room < 420;
  const reach = narrow ? 22 : 32;
  const onWall = (j: Row) =>
    j.support === 'wall' ||
    (j.support === 'pin' &&
      joints.some((o) => o !== j && o.support === 'wall' && Math.abs(o.x - j.x) < size * 1e-6));
  // On standard trusses the share of load right over a support goes straight into it.
  const loaded = joints.filter(
    (j) => (j.loadRight || j.loadUp) && (inputs.shape === 'custom' || j.support === 'free'),
  );
  const pulls = (j: Row) =>
    (cx - j.x) * -j.loadRight + (cy - j.y) * -j.loadUp >
    0.01 * size * Math.hypot(j.loadRight, j.loadUp);
  const m = [narrow ? 16 : 28, 22, narrow ? 16 : 28, 22]; // left, top, right, bottom
  const need = (side: number, v: number) => {
    m[side] = Math.max(m[side], v);
  };
  const near = (a: number, b: number) => Math.abs(a - b) < size * 0.12;
  for (const j of joints) {
    if (j.support === 'free') continue;
    if (onWall(j)) need(j.x <= cx ? 0 : 2, 30);
    else if (near(j.y, y0)) need(3, 44);
  }
  for (const j of loaded) {
    const g = pulls(j) ? 1 : -1;
    const [ox, oy] = [g * j.loadRight, g * j.loadUp];
    if (oy > 0 && near(j.y, y1)) need(1, reach + 24);
    if (oy < 0 && near(j.y, y0)) need(3, reach + 24);
    if (ox < 0 && near(j.x, x0)) need(0, reach + 34);
    if (ox > 0 && near(j.x, x1)) need(2, reach + 34);
  }
  const tallest = Math.min(360, Math.max(200, room * 1.1));
  const k0 = Math.min((room - m[0] - m[2]) / w, (tallest - m[1] - m[3]) / h);
  const H = Math.max(120, h * k0 + m[1] + m[3]);
  const left = (room - w * k0 - m[0] - m[2]) / 2 + m[0];
  const bottom = (H - h * k0 - m[1] - m[3]) / 2 + m[3];
  const fx0 = cx - w / 2 - left / k0;
  const fy0 = cy - h / 2 - bottom / k0;
  const chosen = bars.find((b) => b.member === pick);

  const draw = (c: Frame) => {
    const fs = narrow ? 10.5 : 12;
    const P = (j: Row): [number, number] => [c.x(j.x), c.y(j.y)];
    const taken: [number, number, number, number][] = [];
    const fits = (x: number, y: number, bw: number, bh: number) => {
      const r: [number, number, number, number] = [x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2];
      if (r[0] < 0 || r[2] > c.width || r[1] < 0 || r[3] > c.height) return false;
      if (taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) return false;
      taken.push(r);
      return true;
    };
    const width = (s: string, f = fs) => s.length * f * 0.58 + 4;
    const clampX = (x: number, bw: number) =>
      Math.min(c.width - bw / 2 - 1, Math.max(bw / 2 + 1, x));

    const segs = bars.map((b) => {
      const [ax, ay] = P(at.get(b.from)!);
      const [bx, by] = P(at.get(b.to)!);
      return { b, ax, ay, bx, by, len: Math.hypot(bx - ax, by - ay) };
    });
    const cross = (s: (typeof segs)[number]) =>
      segs.some((o) => {
        if (o === s || [o.b.from, o.b.to].some((n) => n === s.b.from || n === s.b.to)) return false;
        const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
          (qx - px) * (ry - py) - (qy - py) * (rx - px);
        return (
          side(s.ax, s.ay, s.bx, s.by, o.ax, o.ay) * side(s.ax, s.ay, s.bx, s.by, o.bx, o.by) < 0 &&
          side(o.ax, o.ay, o.bx, o.by, s.ax, s.ay) * side(o.ax, o.ay, o.bx, o.by, s.bx, s.by) < 0
        );
      });

    const labels: { x: number; y: number; s: string; fill: string; bold?: boolean; f?: number }[] =
      [];
    const arrows: ReactNode[] = [];
    const glyphs: ReactNode[] = [];

    for (const j of joints) {
      const [x, y] = P(j);
      taken.push([x - 5, y - 5, x + 5, y + 5]);
      if (j.support !== 'free') {
        const turn = onWall(j) ? (j.x <= cx ? 90 : -90) : 0;
        const roller = j.support !== 'pin';
        glyphs.push(
          <g
            key={j.joint}
            transform={`translate(${x} ${y}) rotate(${turn})`}
            stroke="var(--ink)"
            strokeWidth={1.5}
          >
            <path d="M0 2L-8 14H8z" fill="#fff" />
            {roller && <circle cx={-4} cy={17.5} r={2.5} fill="#fff" />}
            {roller && <circle cx={4} cy={17.5} r={2.5} fill="#fff" />}
            <line x1={-11} x2={11} y1={roller ? 21 : 17} y2={roller ? 21 : 17} />
          </g>,
        );
        if (!turn) taken.push([x - 11, y, x + 11, y + 22]);
        else taken.push(turn > 0 ? [x - 22, y - 11, x, y + 11] : [x, y - 11, x + 22, y + 11]);
      }
    }

    for (const j of loaded) {
      const [x, y] = P(j);
      const mag = Math.hypot(j.loadRight, j.loadUp);
      const dx = j.loadRight / mag;
      const dy = -j.loadUp / mag;
      const len = reach * (0.65 + 0.35 * (mag / bigLoad));
      // Push from outside, or pull when the tail would sit inside the truss.
      const inside = pulls(j);
      const tipX = inside ? x + dx * (len + 4) : x - dx * 5;
      const tipY = inside ? y + dy * (len + 4) : y - dy * 5;
      arrows.push(<Arrow key={j.joint} x={tipX} y={tipY} dx={dx} dy={dy} len={len} />);
      const ex = inside ? tipX : x - dx * (len + 5);
      const ey = inside ? tipY : y - dy * (len + 5);
      const ox = inside ? dx : -dx;
      const oy = inside ? dy : -dy;
      taken.push([
        Math.min(x, ex) - 3,
        Math.min(y, ey) - 3,
        Math.max(x, ex) + 3,
        Math.max(y, ey) + 3,
      ]);
      const s = brief(mag);
      const bw = width(s, fs - 1);
      const lx = clampX(ex + ox * (bw / 2 + 5), bw);
      const ly = ey + oy * (fs / 2 + 6);
      if (fits(lx, ly, bw, fs + 1))
        labels.push({ x: lx, y: ly, s, fill: 'var(--ink)', bold: true, f: fs - 1 });
    }

    for (const r of outputs.reactions as Row[]) {
      const j = at.get(r.joint)!;
      const [x, y] = P(j);
      const parts = [];
      if (r.up) parts.push(`${r.up > 0 ? '↑' : '↓'}${brief(Math.abs(r.up))}`);
      if (r.right) parts.push(`${r.right > 0 ? '→' : '←'}${brief(Math.abs(r.right))}`);
      const s = parts.join(' ');
      if (!s) continue;
      const bw = width(s, fs - 1);
      const lx = clampX(x, bw);
      for (const ly of onWall(j) ? [y - 20, y + 20, y + 34] : [y + 31, y + 34 + fs, y - 16]) {
        if (fits(lx, ly, bw, fs + 1)) {
          labels.push({ x: lx, y: ly, s, fill: 'var(--soft)', f: fs - 1 });
          break;
        }
      }
    }

    const order = [...segs].sort((p, q) => Math.abs(q.b.force) - Math.abs(p.b.force));
    for (const s of order) {
      const text = brief(Math.abs(s.b.force));
      const bw = width(text);
      const spots = cross(s) ? [0.28, 0.72, 0.4] : [0.5, 0.35, 0.65];
      const ux = (s.bx - s.ax) / s.len;

      if (s.len < (Math.abs(ux) > 0.7 ? bw : fs * 1.6)) continue;
      for (const t of spots) {
        const lx = s.ax + (s.bx - s.ax) * t;
        const ly = s.ay + (s.by - s.ay) * t;
        if (fits(lx, ly, bw, fs + 2)) {
          labels.push({ x: lx, y: ly, s: text, fill: 'var(--ink)' });
          break;
        }
      }
    }

    if (joints.length <= (narrow ? 8 : 20))
      for (const j of joints) {
        const [x, y] = P(j);
        const bw = width(j.joint, fs - 1.5);
        const sx = x < c.x(cx) - 1 ? -1 : 1;
        const sy = y < c.y(cy) ? -1 : 1;
        const d = bw / 2 + 6;
        const spots = [
          [sx * d, sy * 10],
          [-sx * d, sy * 10],
          [sx * d, -sy * 10],
          [-sx * d, -sy * 10],
          [0, sy * 13],
          [sx * (d + 6), 0],
        ];
        for (const [ox, oy] of spots)
          if (fits(x + ox, y + oy, bw, fs)) {
            labels.push({ x: x + ox, y: y + oy, s: j.joint, fill: 'var(--muted)', f: fs - 1.5 });
            break;
          }
      }

    const k = most > 0 ? Math.min(size * 0.025, Math.max(h, size * 0.2) * 0.1) / most : 0;
    return (
      <g fontSize={fs}>
        {k > 0 &&
          segs.map((s) => {
            const a = at.get(s.b.from)!;
            const b = at.get(s.b.to)!;
            return (
              <path
                key={s.b.member}
                d={c.path([
                  [a.x + a.moveRight * k, a.y + a.moveUp * k],
                  [b.x + b.moveRight * k, b.y + b.moveUp * k],
                ])}
                stroke="var(--edge)"
                strokeWidth={1.5}
                fill="none"
              />
            );
          })}
        {glyphs}
        {arrows}
        {segs.map((s) => (
          <g key={s.b.member} {...mark(s.b.member)} style={{ cursor: 'pointer' }}>
            <line
              x1={s.ax}
              y1={s.ay}
              x2={s.bx}
              y2={s.by}
              stroke={ink(s.b.force)}
              strokeWidth={
                (s.b.force ? 2 + (narrow ? 3 : 4) * (Math.abs(s.b.force) / big) : 2) +
                (chosen === s.b ? 2 : 0)
              }
              strokeDasharray={s.b.force ? undefined : '5 4'}
              strokeLinecap="round"
              opacity={chosen && chosen !== s.b ? 0.55 : 1}
            />
            <line x1={s.ax} y1={s.ay} x2={s.bx} y2={s.by} stroke="transparent" strokeWidth={14} />
          </g>
        ))}
        {joints.map((j) => (
          <circle
            key={j.joint}
            cx={c.x(j.x)}
            cy={c.y(j.y)}
            r={3.5}
            fill="#fff"
            stroke="var(--ink)"
            strokeWidth={1.5}
          />
        ))}
        <g pointerEvents="none" textAnchor="middle" dominantBaseline="central" style={halo}>
          {labels.map((l, n) => (
            <text
              key={n}
              x={l.x}
              y={l.y}
              fill={l.fill}
              fontSize={l.f ?? fs}
              fontWeight={l.bold ? 600 : 500}
            >
              {l.s}
            </text>
          ))}
        </g>
      </g>
    );
  };

  // The member name already says which joints it joins.
  const table = spec.outputs.memberForces;
  const columns = { ...table.columns };
  delete columns.from;
  delete columns.to;
  const shown = {
    ...spec,

    outputs: { ...spec.outputs, memberForces: { ...table, columns } },
  };
  return (
    <>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '4px 14px',
          fontSize: 13,
          color: 'var(--soft)',
        }}
      >
        <Swatch color={TENSION} text="Tension" />
        <Swatch color={COMPRESSION} text="Compression" />
        {outputs.zeroForce > 0 && <Swatch color={ZERO} text="Zero force" dash />}
        {most > 0 && <Swatch color="var(--edge)" text="Deflected shape, exaggerated" />}
        <span>Forces in {fu}</span>
      </div>
      <div ref={ref} {...leave}>
        <Canvas
          label="Truss drawn to scale, colored by tension and compression"
          x={[fx0, fx0 + room / k0]}
          y={[fy0, fy0 + H / k0]}
          equal
          pad={0}
          height={H}
        >
          {draw}
        </Canvas>
      </div>
      <Note>
        {chosen
          ? `${chosen.member}: ${brief(Math.abs(chosen.force))} ${fu} ${chosen.force > 0 ? 'in tension' : chosen.force < 0 ? 'in compression' : ''}, ${brief(chosen.length)} ${lu} long.`
          : `Drawn to scale, ${brief(x1 - x0)} × ${brief(y1 - y0)} ${lu}. Point at or tap a member to read it.${inputs.shape === 'custom' ? '' : " Load right over a support isn't drawn."}`}
      </Note>
      <Results spec={shown} outputs={outputs} inputs={inputs} />
    </>
  );
}
