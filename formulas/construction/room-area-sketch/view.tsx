import { clamp } from 'formulast';
import { Canvas, Handle, PALETTE, type ViewProps } from 'formulast/ui';
import { useState } from 'react';
import { distinct, fit, num } from '../_shared/w3-spaces-plan';
import { Bar, Below, Btn, clean, Key, Knob, Label, now, useHeld } from '../_shared/w3-spaces-view';
import {
  anchor,
  type Corner,
  type Kind,
  keyOf,
  MOST,
  type Notch,
  notchRect,
  outline,
  parts,
  type Shape,
  sketch,
  wallLength,
} from './sketch';

const TURN: Corner[] = ['topRight', 'bottomRight', 'bottomLeft', 'topLeft'];
const FLOOR = '#e8ecfc';

export default function View({ live, inputs, outputs, spec, update }: ViewProps) {
  const i = now(spec, live, inputs);
  const shapes: Shape[] = i.shapes;
  const notches: Notch[] = i.notches;
  const us = i.units === 'us';
  const unit = us ? 'ft' : 'm';
  const step = us ? 0.5 : 0.1;
  const cols = spec.inputs.shapes.columns!;
  const [lo, hi] = [cols.width.min!, cols.width.max!];
  const [far0, far1] = [cols.x.min!, cols.x.max!];
  const snap = (v: number) => clean(Math.max(lo, Math.min(hi, Math.round(v / step) * step)));

  const names = distinct(
    shapes.map((s) => s.name),
    'Shape',
  );
  const notchAt = names.map((n) => notches.findIndex((q) => keyOf(q.shape) === keyOf(n)));
  const notchOf = (k: number): Notch | undefined => notches[notchAt[k]];
  const plan = sketch(shapes.map((s, k) => ({ kind: s.kind, rects: parts(s, notchOf(k)) })));

  const [picked, choose] = useState(0);
  const sel = Math.min(picked, shapes.length - 1);
  const cur = shapes[sel];
  const cut = notchOf(sel);

  const x0 = Math.min(...shapes.map((s) => s.x));
  const y0 = Math.min(...shapes.map((s) => s.y));
  const x1 = Math.max(...shapes.map((s) => s.x + s.width));
  const y1 = Math.max(...shapes.map((s) => s.y + s.depth));
  const room = Math.max(x1 - x0, y1 - y0) * 0.08;
  const [box, hold] = useHeld([x0 - room, y0 - room, x1 + room, y1 + room]);

  // Names are written out so notches keep following their shapes.
  const named = () => shapes.map((s, k) => ({ ...s, name: names[k].slice(0, 40) }));
  const put = (k: number, c: Partial<Shape>) => {
    const next = { ...shapes[k], ...c };
    const n = notchOf(k);
    const change: Record<string, any> = { shapes: shapes.map((s, m) => (m === k ? next : s)) };
    if (n && (n.width > next.width - lo || n.depth > next.depth - lo))
      change.notches = notches.map((q, m) =>
        m === notchAt[k]
          ? {
              ...q,
              width: clean(Math.max(lo, Math.min(q.width, next.width - lo))),
              depth: clean(Math.max(lo, Math.min(q.depth, next.depth - lo))),
            }
          : q,
      );
    update(change);
  };
  const setNotch = (c: Partial<Notch>) =>
    update({ notches: notches.map((q, m) => (m === notchAt[sel] ? { ...q, ...c } : q)) as any });
  const fresh = (name: string, s: Shape): Notch => ({
    shape: name,
    corner: 'topRight',
    width: snap(s.width * 0.4),
    depth: snap(s.depth * 0.4),
  });
  const add = (kind: Kind, ell = false) => {
    const base =
      kind === 'add' ? (ell ? 'L-shape' : 'Room') : kind === 'subtract' ? 'Cutout' : 'Fixture';
    let n = 1;
    while (names.some((q) => keyOf(q) === keyOf(`${base} ${n}`))) n++;
    const u = us ? 3 : 1;
    const s: Shape =
      kind === 'add'
        ? {
            name: `${base} ${n}`,
            kind,
            width: 3 * u,
            depth: 3 * u,
            x: clean(clamp(x1, far0, far1)),
            y: clean(y0),
          }
        : {
            name: `${base} ${n}`,
            kind,
            width: u,
            depth: u,
            x: clean(Math.round((cur.x + cur.width / 2 - u / 2) / step) * step),
            y: clean(
              kind === 'subtract'
                ? cur.y
                : Math.round((cur.y + cur.depth / 2 - u / 2) / step) * step,
            ),
          };
    update({
      shapes: [...named(), s] as any,
      ...(ell ? { notches: [...notches, fresh(s.name, s)] as any } : {}),
    });
    choose(shapes.length);
  };
  const remove = () => {
    update({
      shapes: named().filter((_, k) => k !== sel) as any,
      notches: notches.filter((_, m) => m !== notchAt[sel]) as any,
    });
    choose(Math.max(0, sel - 1));
  };
  const full = shapes.length >= MOST;
  const lastAdd = cur.kind === 'add' && shapes.filter((s) => s.kind === 'add').length === 1;
  const order = shapes
    .map((_, k) => k)
    .sort((a, b) => Number(shapes[a].kind !== 'add') - Number(shapes[b].kind !== 'add') || a - b);

  return (
    <>
      <div>
        <Bar label="Add a shape">
          <Btn onClick={() => add('add')} off={full}>
            + Rectangle
          </Btn>
          <Btn onClick={() => add('add', true)} off={full}>
            + L-shape
          </Btn>
          <Btn onClick={() => add('subtract')} off={full}>
            + Cutout
          </Btn>
          <Btn onClick={() => add('floor')} off={full}>
            + Floor fixture
          </Btn>
        </Bar>
        <Canvas
          label="Room sketch"
          x={[box[0], box[2]]}
          y={[box[1], box[3]]}
          equal
          down
          pad={30}
          grid={us ? 2 : 1}
        >
          {(c) => {
            const floor = plan.cells
              .map((r) =>
                c.path(
                  [
                    [r.x, r.y],
                    [r.x + r.w, r.y],
                    [r.x + r.w, r.y + r.h],
                    [r.x, r.y + r.h],
                  ],
                  true,
                ),
              )
              .join('');
            const least = (k: number) => (notchOf(k) ? 2 * lo : lo);
            const n = cut && notchRect(cur, cut);
            const right = cut && (cut.corner === 'topRight' || cut.corner === 'bottomRight');
            const low = cut && (cut.corner === 'bottomRight' || cut.corner === 'bottomLeft');
            return (
              <>
                <path d={floor} fill={FLOOR} stroke={FLOOR} strokeWidth={0.6} />
                {order.map((k) => {
                  const s = shapes[k];
                  const q = notchOf(k);
                  const pts = outline(s, q)
                    .map(
                      ([x, y]) =>
                        `${((x - s.x) * c.sx).toFixed(1)},${((y - s.y) * c.sy).toFixed(1)}`,
                    )
                    .join(' ');
                  const a = anchor(s, q);
                  const [w, h] = [a.w * c.sx, a.h * c.sy];
                  const [cx, cy] = [(a.x - s.x + a.w / 2) * c.sx, (a.y - s.y + a.h / 2) * c.sy];
                  const label = fit(names[k], w - 6, 12.5);
                  const dims = `${num(s.width)} × ${num(s.depth)}`;
                  const on = k === sel;
                  const ink =
                    s.kind === 'add' ? PALETTE[0] : s.kind === 'subtract' ? PALETTE[1] : PALETTE[2];
                  return (
                    <Handle
                      key={k}
                      shape
                      x={s.x}
                      y={s.y}
                      label={`Move ${names[k]}`}
                      text={`${num(s.x)}, ${num(s.y)} ${unit}`}
                      step={step}
                      xRange={[
                        Math.max(far0, box[0]),
                        Math.max(s.x, Math.min(far1, box[2] - s.width)),
                      ]}
                      yRange={[
                        Math.max(far0, box[1]),
                        Math.max(s.y, Math.min(far1, box[3] - s.depth)),
                      ]}
                      onDrag={(d) => {
                        if (d) choose(k);
                        hold(d);
                      }}
                      onMove={(x, y) => {
                        choose(k);
                        put(k, { x, y });
                      }}
                    >
                      <rect width={s.width * c.sx} height={s.depth * c.sy} fill="none" />
                      <polygon
                        points={pts}
                        fill={s.kind === 'add' ? ink : '#fff'}
                        fillOpacity={s.kind === 'add' ? (on ? 0.14 : 0) : 0.85}
                        stroke={ink}
                        strokeOpacity={on || s.kind !== 'add' ? 1 : 0.35}
                        strokeWidth={on ? 2.5 : 1.5}
                        strokeDasharray={s.kind === 'add' && on ? undefined : '6 4'}
                      />
                      {label && h >= 18 && (
                        <Label x={cx} y={cy + (h >= 36 ? -2 : 4)} size={12.5} bold>
                          {label}
                        </Label>
                      )}
                      {h >= 36 && fit(dims, w - 6, 11.5) === dims && (
                        <Label x={cx} y={cy + 14} size={11.5} fill="var(--soft)">
                          {dims}
                        </Label>
                      )}
                    </Handle>
                  );
                })}
                <path
                  d={plan.walls
                    .map((w) =>
                      c.path([
                        [w.x1, w.y1],
                        [w.x2, w.y2],
                      ]),
                    )
                    .join('')}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth={3}
                  strokeLinecap="square"
                  pointerEvents="none"
                />
                {plan.walls.map((w, k) => {
                  const t = num(wallLength(w));
                  if (wallLength(w) * c.sx < 30) return null;
                  const [cx, cy] = [c.x((w.x1 + w.x2) / 2), c.y((w.y1 + w.y2) / 2)];
                  const [dx, dy, an] =
                    w.side === 'top'
                      ? [0, -8, 'middle' as const]
                      : w.side === 'bottom'
                        ? [0, 17, 'middle' as const]
                        : w.side === 'left'
                          ? [-7, 4, 'end' as const]
                          : [7, 4, 'start' as const];
                  return (
                    <Label
                      key={k}
                      x={cx + dx}
                      y={cy + dy}
                      size={11.5}
                      fill="var(--muted)"
                      anchor={an}
                      halo
                    >
                      {t}
                    </Label>
                  );
                })}
                <Handle
                  x={cur.x + cur.width}
                  y={cur.y + cur.depth}
                  label={`Resize ${names[sel]}`}
                  text={`${num(cur.width)} × ${num(cur.depth)} ${unit}`}
                  step={step}
                  xRange={[
                    cur.x + least(sel),
                    cur.x + Math.max(cur.width, Math.min(hi, box[2] - cur.x)),
                  ]}
                  yRange={[
                    cur.y + least(sel),
                    cur.y + Math.max(cur.depth, Math.min(hi, box[3] - cur.y)),
                  ]}
                  onDrag={hold}
                  onMove={(x, y) =>
                    put(sel, {
                      width: clean(clamp(x - cur.x, least(sel), hi)),
                      depth: clean(clamp(y - cur.y, least(sel), hi)),
                    })
                  }
                >
                  <Knob />
                </Handle>
                {cut && n && (
                  <Handle
                    x={right ? n.x : n.x + n.w}
                    y={low ? n.y : n.y + n.h}
                    color={PALETTE[1]}
                    label={`Resize the notch in ${names[sel]}`}
                    text={`${num(cut.width)} × ${num(cut.depth)} ${unit}`}
                    step={step}
                    xRange={[cur.x + lo, cur.x + cur.width - lo]}
                    yRange={[cur.y + lo, cur.y + cur.depth - lo]}
                    onDrag={hold}
                    onMove={(x, y) =>
                      setNotch({
                        width: clean(
                          clamp(right ? cur.x + cur.width - x : x - cur.x, lo, cur.width - lo),
                        ),
                        depth: clean(
                          clamp(low ? cur.y + cur.depth - y : y - cur.y, lo, cur.depth - lo),
                        ),
                      })
                    }
                  />
                )}
              </>
            );
          }}
        </Canvas>
        <Key
          items={[
            [FLOOR, 'Floor'],
            [PALETTE[1], 'Cutout with walls'],
            [PALETTE[2], 'Floor only'],
          ]}
          hint={`Lengths in ${unit}. Drag to move.`}
        />
        <div style={{ marginTop: 12 }}>
          <Bar label="Choose a shape">
            {names.map((t, k) => (
              <Btn key={k} on={k === sel} onClick={() => choose(k)}>
                {t}
              </Btn>
            ))}
          </Bar>
          <Bar label={`Edit ${names[sel]}`}>
            {cut ? (
              <>
                <Btn onClick={() => setNotch({ corner: TURN[(TURN.indexOf(cut.corner) + 1) % 4] })}>
                  Move notch to next corner
                </Btn>
                <Btn
                  onClick={() =>
                    update({ notches: notches.filter((_, m) => m !== notchAt[sel]) as any })
                  }
                >
                  Make rectangle
                </Btn>
              </>
            ) : (
              <Btn
                off={cur.width < 3 * lo || cur.depth < 3 * lo}
                onClick={() =>
                  update({
                    shapes: named() as any,
                    notches: [...notches, fresh(names[sel], cur)] as any,
                  })
                }
              >
                Make L-shape
              </Btn>
            )}
            <Btn onClick={remove} off={lastAdd}>
              Remove
            </Btn>
          </Bar>
        </div>
      </div>
      <Below spec={spec} inputs={inputs} outputs={outputs} />
    </>
  );
}
