import {
  clamp,
  DAY,
  dayNumber,
  formatNumber,
  formatValue,
  HOUR,
  radians,
  readTime,
  writeTime,
} from 'formulast';
import { Canvas, Handle, Headline, Note, PALETTE, Results, type ViewProps } from 'formulast/ui';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { blocker, halfWall, type Ray, type Scene, scan, sky } from './model';

type P = [number, number];
type Box = { x: P; y: P };
const SUN = PALETTE[4];
const SHADE = PALETTE[3];

const r2 = (v: number) => Math.round(v * 100) / 100 + 0;
const nice = (v: number) => {
  const m = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 5, 10].map((k) => k * m).find((k) => k >= v * 0.999)!;
};

/** Outline of the shadow on the ground, around the obstacle's center. */
function shadowOf(s: Scene, ray: Ray, reach: number): P[] {
  const flat = Math.hypot(ray[0], ray[1]);
  if (ray[2] <= 0 || flat < 1e-9) return [];
  const k = Math.min(flat / ray[2], reach / Math.max(s.height, 1e-9));
  const ux = -ray[0] / flat;
  const uy = -ray[1] / flat;
  if (s.kind === 'wall') {
    const [wx, wy] = halfWall(s);
    const dx = ux * k * s.height;
    const dy = uy * k * s.height;
    return [
      [-wx, -wy],
      [wx, wy],
      [wx + dx, wy + dy],
      [-wx + dx, -wy + dy],
    ];
  }
  const a = s.width / 2;
  const c = (s.height - s.clear) / 2;
  const mid = (s.clear + c) * k;
  const along = Math.hypot(a, c * k);
  return Array.from({ length: 48 }, (_, i): P => {
    const t = (i / 48) * 2 * Math.PI;
    const p = mid + along * Math.cos(t);
    const q = a * Math.sin(t);
    return [ux * p - uy * q, uy * p + ux * q];
  });
}

function fit(s: Scene, o: P, ratio: number): Box {
  const [hx, hy] = s.kind === 'wall' ? halfWall(s).map(Math.abs) : [s.width / 2, s.width / 2];
  const x0 = Math.min(o[0] - hx, o[0] + s.east);
  const x1 = Math.max(o[0] + hx, o[0] + s.east);
  const y0 = Math.min(o[1] - hy, o[1] + s.north);
  const y1 = Math.max(o[1] + hy, o[1] + s.north);
  const w = Math.max(x1 - x0, (y1 - y0) / ratio, s.height * 1.2, 1) * 1.7;
  const h = w * ratio;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return { x: [cx - w / 2, cx + w / 2], y: [cy - h / 2, cy + h / 2] };
}

export default function View({ inputs, live, outputs, spec, set, update }: ViewProps) {
  const clip = `c${useId().replace(/\W/g, '')}`;
  const [anchor, setAnchor] = useState<P>([0, 0]);
  const [held, setHeld] = useState<Box | null>(null);
  const kept = useRef<{ box: Box; key: string } | null>(null);

  const num = (k: string) => {
    const v = live[k];
    const f = spec.inputs[k];
    return typeof v === 'number' && Number.isFinite(v)
      ? clamp(v, f.min ?? -Infinity, f.max ?? Infinity)
      : (inputs[k] as number);
  };
  const tree = inputs.obstacle === 'tree';
  const height = num('height');
  const scene: Scene = {
    kind: inputs.obstacle,
    east: num('east'),
    north: num('north'),
    above: num('above'),
    height,
    width: num(tree ? 'width' : 'length'),
    bearing: num('bearing'),
    clear: tree ? Math.min(num('clear'), height * 0.99) : 0,
  };
  const unit = inputs.units === 'us' ? 'ft' : 'm';
  const say = (v: number) => `${formatNumber(v, { decimals: 1 })} ${unit}`;

  const start = dayNumber(inputs.date) * DAY - outputs.offset;
  const at = useMemo(
    () => sky(inputs.latitude, inputs.longitude, start + DAY / 2),
    [inputs.latitude, inputs.longitude, start],
  );
  const floor = Math.sin(radians(inputs.lowest));
  const blocked = blocker(scene);
  const stateAt = (t: number) => {
    const r = at(start + t);
    return r[2] <= floor ? 0 : blocked(r) ? 1 : 2;
  };
  const spans = scan(stateAt, 0, DAY, 300, 5).filter((s) => s.state !== 0);

  const time = readTime(String(live.time ?? '')) ?? readTime(inputs.time) ?? 0;
  const ray = at(start + time);
  const now = stateAt(time);

  // Hold the frame still unless the scene outgrows it or shrinks far inside it.
  const outer = useRef<HTMLDivElement>(null);
  const [pixels, setPixels] = useState(560);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const read = () => el.clientWidth && setPixels(Math.max(260, Math.min(900, el.clientWidth)));
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const ratio = Math.round(clamp(400 / pixels, 0.45, 0.95) * 20) / 20;

  const fresh = fit(scene, anchor, ratio);
  const key = `${inputs.units}|${inputs.obstacle}|${ratio}`;
  let box = held ?? fresh;
  const old = kept.current;
  if (!held && old && old.key === key) {
    const w0 = old.box.x[1] - old.box.x[0];
    const w1 = fresh.x[1] - fresh.x[0];
    const inside = (v: number, r: P) =>
      v > r[0] + (r[1] - r[0]) * 0.06 && v < r[1] - (r[1] - r[0]) * 0.06;
    const [hx, hy] = tree ? [scene.width / 2, scene.width / 2] : halfWall(scene).map(Math.abs);
    const ok =
      w1 > w0 * 0.6 &&
      [anchor[0] - hx, anchor[0] + hx, anchor[0] + scene.east].every((v) => inside(v, old.box.x)) &&
      [anchor[1] - hy, anchor[1] + hy, anchor[1] + scene.north].every((v) => inside(v, old.box.y));
    if (ok) box = old.box;
  }
  kept.current = { box, key };
  const hold = (on: boolean) => setHeld(on ? box : null);

  const W = box.x[1] - box.x[0];
  const strip = (W * 54) / pixels;
  const grid = nice(W / 10);
  const step = nice(W / 200);
  const lim = spec.inputs.east.max ?? 1000;
  const place = (east: number, north: number) =>
    update({ east: r2(clamp(east, -lim, lim)), north: r2(clamp(north, -lim, lim)) });
  const sizeKey = tree ? 'width' : 'length';
  const size = (v: number) =>
    r2(
      clamp(
        Math.round(v / step) * step,
        spec.inputs[sizeKey].min ?? 0.1,
        spec.inputs[sizeKey].max ?? 100,
      ),
    );

  const [ox, oy] = anchor;
  const sx = ox + scene.east;
  const sy = oy + scene.north;
  const [wx, wy] = halfWall(scene);
  const shadow = shadowOf(scene, ray, W * 3).map(([x, y]): P => [ox + x, oy + y]);
  const flat = Math.hypot(ray[0], ray[1]) || 1;
  const dx = ray[0] / flat;
  const dy = ray[1] / flat;
  const dist = Math.hypot(scene.east, scene.north);
  const words = `${say(dist)} from center`;

  const lo = spans.length ? Math.floor(spans[0].from / HOUR) : 0;
  const hi = spans.length ? Math.ceil(spans[spans.length - 1].to / HOUR) : 24;
  const every = hi - lo > 16 ? 6 : hi - lo > 8 ? 3 : hi - lo > 4 ? 2 : 1;
  const ticks: number[] = [];
  for (let h = Math.ceil(lo / every) * every; h <= hi; h += every) ticks.push(h);

  const rest = {
    ...spec,
    layout: undefined,
    headline: false as const,
    outputs: Object.fromEntries(
      Object.entries(spec.outputs).map(([k, o]) => [
        k,
        ['sun', 'exposure', 'place', 'now'].includes(k) ? { ...o, hidden: true } : o,
      ]),
    ),
  };

  return (
    <>
      <Headline
        label={spec.outputs.sun.label}
        value={formatValue(spec.outputs.sun, outputs.sun)}
        note={`${outputs.exposure} · ${outputs.place}`}
      />
      <div ref={outer} style={{ width: '100%', maxWidth: 900, alignSelf: 'center' }}>
        <Canvas
          label={`Plan of the ${scene.kind} and the spot, north up, with the time of day below`}
          x={box.x}
          y={[box.y[0] - strip, box.y[1]]}
          equal
          pad={0}
        >
          {(c) => {
            const [L, T, R, bottom] = c.box;
            const B = c.y(box.y[0]);
            // The sun sits near the edge of the plan, in its true direction from the spot.
            const px = c.x(sx);
            const py = c.y(sy);
            const room = (p: number, d: number, a: number, b: number) =>
              Math.abs(d) < 1e-9 ? Infinity : ((d > 0 ? b - 16 : a + 16) - p) / d;
            const reach = Math.max(0, Math.min(room(px, dx, L, R), room(py, -dy, T, B)));
            const ex = px + dx * reach;
            const ey = py - dy * reach;
            const lines: string[] = [];
            for (let v = Math.ceil(box.x[0] / grid) * grid; v < box.x[1]; v += grid)
              lines.push(`M${c.x(v)} ${T}V${B}`);
            for (let v = Math.ceil(box.y[0] / grid) * grid; v < box.y[1]; v += grid)
              lines.push(`M${L} ${c.y(v)}H${R}`);
            const left = L + 12;
            const per = (R - L - 24) / (hi - lo);
            const tx = (h: number) => left + (h - lo) * per;
            const ty = B + Math.min(24, (bottom - B) / 2 - 6);
            return (
              <>
                <defs>
                  <clipPath id={clip}>
                    <rect x={L} y={T} width={R - L} height={B - T} />
                  </clipPath>
                </defs>
                <g clipPath={`url(#${clip})`}>
                  <rect
                    x={L}
                    y={T}
                    width={R - L}
                    height={B - T}
                    fill={now === 0 ? 'var(--ink)' : 'var(--sun-wash)'}
                    opacity={now === 0 ? 0.1 : 0.6}
                  />
                  <path d={lines.join('')} stroke="var(--ink)" strokeOpacity={0.07} fill="none" />
                  {shadow.length > 0 && (
                    <path d={c.path(shadow, true)} fill="var(--ink)" opacity={0.28} />
                  )}
                  <line
                    x1={c.x(ox)}
                    y1={c.y(oy)}
                    x2={c.x(sx)}
                    y2={c.y(sy)}
                    stroke="var(--muted)"
                    strokeDasharray="2 4"
                  />
                </g>
                <rect x={L} y={T} width={R - L} height={B - T} fill="none" stroke="var(--edge)" />
                <g transform={`translate(${R - 20} ${T + 12})`} fill="var(--ink)">
                  <path d="M0 0L6 16L0 12L-6 16Z" />
                  <text y={31} textAnchor="middle" fontSize={13} fontWeight={600}>
                    N
                  </text>
                </g>
                <g transform={`translate(${L + 12} ${T + 22})`}>
                  <path
                    d={`M0 -5V0H${grid * c.sx}V-5`}
                    fill="none"
                    stroke="var(--ink)"
                    strokeWidth={1.5}
                  />
                  <text
                    x={grid * c.sx + 6}
                    y={1}
                    fontSize={12}
                    fill="var(--ink)"
                    stroke="#fff"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {formatNumber(grid)} {unit}
                  </text>
                </g>
                <rect x={left} y={ty - 7} width={R - L - 24} height={14} fill="var(--wash)" />
                {spans.map((s) => (
                  <rect
                    key={s.from}
                    x={tx(s.from / HOUR)}
                    y={ty - 7}
                    width={Math.max(0.5, ((s.to - s.from) / HOUR) * per)}
                    height={14}
                    fill={s.state === 2 ? SUN : SHADE}
                  />
                ))}
                {ticks.map((h) => (
                  <text
                    key={h}
                    x={tx(h)}
                    y={ty + 24}
                    fontSize={12}
                    fill="var(--muted)"
                    textAnchor={tx(h) < L + 24 ? 'start' : tx(h) > R - 24 ? 'end' : 'middle'}
                  >
                    {String(h).padStart(2, '0')}:00
                  </text>
                ))}
                <Handle
                  x={c.xAt(tx(clamp(time / HOUR, lo, hi)))}
                  y={c.yAt(ty)}
                  axis="x"
                  step={(per * 5) / 60 / c.sx}
                  xRange={[c.xAt(left), c.xAt(tx(Math.min(hi, 24 - 5 / 60)))]}
                  label="Time of day"
                  text={writeTime(time)}
                  onMove={(x) => {
                    const m = Math.round(((c.x(x) - left) / per + lo) * 12) * 5;
                    set('time', writeTime(clamp(m * 60, 0, DAY - 300)));
                  }}
                />
                {tree ? (
                  <>
                    <Handle
                      x={ox}
                      y={oy}
                      shape
                      step={step}
                      yRange={box.y}
                      label="Move tree"
                      text={words}
                      onDrag={hold}
                      onMove={(x, y) => {
                        setAnchor([x, y]);
                        place(sx - x, sy - y);
                      }}
                    >
                      <circle
                        r={Math.max(8, (scene.width / 2) * c.sx)}
                        fill={PALETTE[2]}
                        fillOpacity={0.35}
                        stroke={PALETTE[2]}
                        strokeWidth={2}
                      />
                      <circle r={4} fill={PALETTE[2]} />
                    </Handle>
                    <Handle
                      x={ox - scene.width / 2}
                      y={oy}
                      axis="x"
                      xRange={[
                        Math.max(box.x[0], ox - (spec.inputs.width.max ?? 100) / 2),
                        ox - step,
                      ]}
                      step={step}
                      yRange={box.y}
                      color={PALETTE[2]}
                      label="Resize crown"
                      text={`${say(scene.width)} wide`}
                      onDrag={hold}
                      onMove={(x) => set('width', size(2 * (ox - x)))}
                    >
                      <circle r={5.5} fill="#fff" stroke={PALETTE[2]} strokeWidth={2.5} />
                    </Handle>
                  </>
                ) : (
                  <>
                    <Handle
                      x={ox}
                      y={oy}
                      shape
                      step={step}
                      yRange={box.y}
                      label="Move wall"
                      text={words}
                      onDrag={hold}
                      onMove={(x, y) => {
                        setAnchor([x, y]);
                        place(sx - x, sy - y);
                      }}
                    >
                      <line
                        x1={-wx * c.sx}
                        y1={wy * c.sy}
                        x2={wx * c.sx}
                        y2={-wy * c.sy}
                        stroke="transparent"
                        strokeWidth={28}
                      />
                      <line
                        x1={-wx * c.sx}
                        y1={wy * c.sy}
                        x2={wx * c.sx}
                        y2={-wy * c.sy}
                        stroke="var(--ink)"
                        strokeWidth={7}
                        strokeLinecap="square"
                      />
                      <circle r={6} fill="#fff" stroke="var(--ink)" strokeWidth={3} />
                    </Handle>
                    <Handle
                      x={ox + wx}
                      y={oy + wy}
                      step={step}
                      yRange={box.y}
                      label="Turn and stretch wall"
                      text={`${say(scene.width)}, ${Math.round(scene.bearing)}°`}
                      onDrag={hold}
                      onMove={(x, y) => {
                        const d = Math.hypot(x - ox, y - oy);
                        if (d < step) return;
                        const b = Math.round((Math.atan2(x - ox, y - oy) * 180) / Math.PI);
                        update({ length: size(2 * d), bearing: (b + 360) % 360 });
                      }}
                    >
                      <circle r={5.5} fill="#fff" stroke="var(--ink)" strokeWidth={2.5} />
                    </Handle>
                  </>
                )}
                {now !== 0 && (
                  <g pointerEvents="none">
                    <line
                      x1={c.x(sx)}
                      y1={c.y(sy)}
                      x2={ex}
                      y2={ey}
                      stroke={now === 2 ? PALETTE[1] : 'var(--muted)'}
                      strokeWidth={2}
                      strokeDasharray={now === 2 ? undefined : '5 4'}
                    />
                    <circle
                      cx={ex}
                      cy={ey}
                      r={9}
                      fill="var(--sun)"
                      stroke={PALETTE[1]}
                      strokeWidth={2}
                    />
                  </g>
                )}
                <Handle
                  x={sx}
                  y={sy}
                  step={step}
                  yRange={box.y}
                  label="Move spot"
                  text={words}
                  onDrag={hold}
                  onMove={(x, y) => place(x - ox, y - oy)}
                >
                  <circle
                    r={9}
                    fill={now === 2 ? 'var(--sun)' : SHADE}
                    stroke={PALETTE[0]}
                    strokeWidth={3.5}
                  />
                </Handle>
              </>
            );
          }}
        </Canvas>
      </div>
      <Note>
        {writeTime(time)}: {outputs.now}. Drag the spot, the {scene.kind}, or the time. Yellow is
        sun and gray is shade.
      </Note>
      <Results spec={rest} outputs={outputs} inputs={inputs} />
    </>
  );
}
