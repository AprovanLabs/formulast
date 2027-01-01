import { Canvas, Handle, type ViewProps } from 'formulast/ui';
import { useState } from 'react';
import { num } from '../_shared/w3-spaces-plan';
import { Bar, Below, Btn, clean, Dims, Key, Label, now } from '../_shared/w3-spaces-view';
import {
  type Axis,
  axis,
  CYCLE,
  FILL,
  isSliver,
  lay,
  MOST,
  type Pattern,
  phases,
  pitch,
  rowsIn,
  settle,
  slack,
  wrap,
} from './tiles';

const MODES = [
  ['avoid', 'Avoid slivers'],
  ['fewest', 'Fewest cuts'],
  ['corner', 'From corner'],
  ['manual', 'By hand'],
] as const;

export default function View({ live, inputs, outputs, spec, update }: ViewProps) {
  const i = now(spec, live, inputs);
  const unit = i.units === 'us' ? 'in' : 'cm';
  const step = i.units === 'us' ? 0.125 : 0.5;
  const cycle = CYCLE[i.pattern as Pattern];
  const ax = axis(i.width - 2 * i.gap, i.tileWidth, i.joint, cycle, unit);
  const ay = axis(i.height - 2 * i.gap, i.tileHeight, i.joint, 1, unit);
  const same = i.units === inputs.units;
  const hand = i.mode === 'manual';
  const fits =
    ax.span > slack(ax) &&
    ay.span > slack(ay) &&
    (Math.ceil(ax.span / pitch(ax)) + 1) * (Math.ceil(ay.span / pitch(ay)) + 1) <= MOST;
  const oy = !fits
    ? 0
    : hand
      ? settle(ay, phases(ay, 1, 1), i.offsetY)
      : wrap(same ? outputs.startY : 0, ay);
  const ox = !fits
    ? 0
    : hand
      ? settle(ax, phases(ax, cycle, rowsIn(ay, oy)), i.offsetX)
      : wrap(same ? outputs.startX : 0, ax);
  const tiles = fits ? lay(ax, ay, cycle, ox, oy) : [];
  const share = i.limit / 100;

  // The handle rides on a tile corner near the middle and follows the pointer during a drag.
  const [held, hold] = useState<[number, number] | null>(null);
  const mid = (o: number, a: Axis) =>
    o + Math.max(0, Math.floor((a.span / 2 - o) / pitch(a))) * pitch(a) + i.gap;
  const [hx, hy] = held ?? [mid(ox, ax), mid(oy, ay)];
  const r = (v: number, a: Axis) => {
    const q = clean(Math.round(wrap(v, a) * 1000) / 1000);
    return q >= pitch(a) ? 0 : q;
  };
  const move = (x: number, y: number) => {
    if (held) hold([x, y]);
    update({ mode: 'manual', offsetX: r(x - i.gap, ax), offsetY: r(y - i.gap, ay) });
  };
  const pick = (mode: string) =>
    update(mode === 'manual' ? { mode, offsetX: r(ox, ax), offsetY: r(oy, ay) } : { mode });

  return (
    <>
      <div>
        <Bar label="Starting point">
          {MODES.map(([m, t]) => (
            <Btn key={m} on={i.mode === m} onClick={() => pick(m)}>
              {t}
            </Btn>
          ))}
        </Bar>
        <Canvas label="Tile layout" x={[0, i.width]} y={[0, i.height]} equal down pad={34}>
          {(c) => {
            const d = { whole: '', cut: '', sliver: '' };
            const labels: { x: number; y: number; t: string }[] = [];
            const seen = new Set<string>();
            for (const t of tiles) {
              const kind = isSliver(t, ax, ay, share)
                ? 'sliver'
                : t.cutX || t.cutY
                  ? 'cut'
                  : 'whole';
              const [x, y, w, h] = [c.x(t.x + i.gap), c.y(t.y + i.gap), t.w * c.sx, t.h * c.sy];
              d[kind] +=
                `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`;
              if (kind === 'whole' || (t.cutX && t.cutY)) continue;
              const text = num(t.cutX ? t.w : t.h, 1);
              const id = `${t.cutX ? 'x' : 'y'}${text}${t.cutX ? t.x > ax.span / 2 : t.y > ay.span / 2}`;
              const roomy = w > text.length * 7 + 4 && h > 15;
              const mid = t.cutX ? t.y + t.h >= ay.span * 0.3 : t.x + t.w >= ax.span * 0.3;
              if (roomy && mid && !seen.has(id)) {
                seen.add(id);
                labels.push({ x: x + w / 2, y: y + h / 2 + 4, t: text });
              }
            }
            const [L, T, R, B] = c.box;
            return (
              <>
                <rect x={L} y={T} width={R - L} height={B - T} fill="var(--wash)" />
                {(['whole', 'cut', 'sliver'] as const).map((n) => (
                  <path
                    key={n}
                    d={d[n]}
                    fill={FILL[n]}
                    stroke={n === 'sliver' ? 'var(--bad)' : 'var(--muted)'}
                    strokeWidth={0.7}
                  />
                ))}
                <rect
                  x={L}
                  y={T}
                  width={R - L}
                  height={B - T}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth={2}
                />
                {labels.map((l) => (
                  <Label key={`${l.x},${l.y}`} x={l.x} y={l.y} size={11.5}>
                    {l.t}
                  </Label>
                ))}
                <Dims box={c.box} w={i.width} h={i.height} unit={unit} off={12} />
                {fits && (
                  <Handle
                    x={hx}
                    y={hy}
                    label="Shift the tile grid"
                    text={`${num(ox, 1)}, ${num(oy, 1)} ${unit}`}
                    step={step}
                    xRange={[i.gap - pitch(ax), i.gap + ax.span + pitch(ax)]}
                    yRange={[i.gap - pitch(ay), i.gap + ay.span + pitch(ay)]}
                    onDrag={(on) => hold(on ? [hx, hy] : null)}
                    onMove={move}
                  >
                    <circle r={11} fill="var(--brand)" stroke="#fff" strokeWidth={2.5} />
                    <path d="M-6 0H6M0 -6V6" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
                  </Handle>
                )}
              </>
            );
          }}
        </Canvas>
        <Key
          items={[
            [FILL.whole, 'Whole tile'],
            [FILL.cut, 'Cut'],
            [FILL.sliver, 'Sliver'],
          ]}
          hint="Drag the blue handle to shift the grid"
        />
      </div>
      <Below spec={spec} inputs={inputs} outputs={outputs} />
    </>
  );
}
