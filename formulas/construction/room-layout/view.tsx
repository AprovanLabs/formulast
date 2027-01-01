import { clamp } from 'formulast';
import { overlap } from 'formulast/lib/layout';
import { Canvas, Handle, PALETTE, type ViewProps } from 'formulast/ui';
import { useState } from 'react';
import { distinct, fit, num } from '../_shared/w3-spaces-plan';
import { Bar, Below, Btn, clean, Key, Knob, Label, now } from '../_shared/w3-spaces-view';
import {
  DOORS,
  type Door,
  type DoorKind,
  doorName,
  FACING,
  type Facing,
  type Item,
  inspect,
  MOST,
  MOST_DOORS,
  needs,
  onWall,
  rectOf,
  SIDES,
  type Side,
  say,
  swingPath,
  swings,
  turned,
  wallLength,
  wallRect,
  zone,
} from './room';

// Name, width, depth, clearance in meters, and the sides that need it.
const PRESETS: [string, number, number, number, Facing][] = [
  ['Bed', 1.6, 2, 0.6, 'notTop'],
  ['Sofa', 2.1, 0.9, 0.45, 'bottom'],
  ['Table', 1.4, 0.9, 0.8, 'all'],
  ['Desk', 1.2, 0.6, 0.8, 'bottom'],
  ['Wardrobe', 1.2, 0.6, 0.8, 'bottom'],
  ['Chair', 0.8, 0.8, 0.45, 'bottom'],
  ['Cabinet', 1, 0.45, 0.75, 'bottom'],
];
const GOOD = '#dfe5fb';
const HURT = '#f6d5d2';
const CLEAR = '#fff3c4';
const PATH = '#dcefe8';

export default function View({ live, inputs, outputs, spec, update }: ViewProps) {
  const i = now(spec, live, inputs);
  const [W, H] = [i.width as number, i.depth as number];
  const items: Item[] = i.items;
  const doors: Door[] = i.doors;
  const us = i.units === 'us';
  const unit = us ? 'ft' : 'm';
  const step = us ? 0.25 : 0.05;
  const cols = spec.inputs.items.columns!;
  const snap = (v: number) => clean(Math.round(v / step) * step);
  const sized = (v: number) => clean(clamp(snap(v), cols.width.min!, cols.width.max!));

  const names = distinct(
    items.map((t) => t.name),
    'Item',
  );
  const r = inspect(W, H, items, doors, i.walkway, i.approach);
  const hurt = new Set(r.issues.flatMap((q) => [q.item, q.kind === 'overlap' ? q.other : -1]));
  const hurtDoor = new Set(r.issues.map((q) => q.door));

  const [picked, choose] = useState<[boolean, number]>([false, 0]);
  const [paths, showPaths] = useState(false);
  const onDoor = picked[0] && doors.length > 0;
  const sel = Math.min(picked[1], (onDoor ? doors.length : items.length) - 1);
  const cur = onDoor ? null : items[sel];
  const door = onDoor ? doors[sel] : null;

  const save = (next: Item[]) => update({ items: next as any });
  const saveDoors = (next: Door[]) => update({ doors: next as any });
  const put = (k: number, c: Partial<Item>) =>
    save(items.map((t, m) => (m === k ? { ...t, ...c } : t)));
  const putDoor = (k: number, c: Partial<Door>) =>
    saveDoors(doors.map((d, m) => (m === k ? { ...d, ...c } : d)));

  const inside = (t: Item): Item => ({
    ...t,
    x: clean(clamp(t.x, 0, Math.max(0, W - t.width))),
    y: clean(clamp(t.y, 0, Math.max(0, H - t.depth))),
  });
  const add = ([base, w, d, c, facing]: (typeof PRESETS)[number]) => {
    const k = us ? 1 / 0.3048 : 1;
    let [name, n] = [base, 1];
    while (names.some((q) => q.toLowerCase() === name.toLowerCase())) name = `${base} ${++n}`;
    const [width, depth] = [sized(w * k), sized(d * k)];
    const o = r.open;
    save([
      ...items,
      inside({
        name,
        width,
        depth,
        x: snap(o.x + (o.w - width) / 2),
        y: snap(o.y + (o.h - depth) / 2),
        clearance: snap(c * k),
        facing,
      }),
    ]);
    choose([false, items.length]);
  };

  const clash = (wall: Side, at: number, width: number, skip: number) =>
    doors.some(
      (o, m) =>
        m !== skip && o.wall === wall && at < o.at + o.width - 1e-9 && o.at < at + width - 1e-9,
    );
  /** A place with room for a door, trying walls in turn and preferring clear floor. */
  const spot = (from: number, width: number, skip = -1, want = 0) => {
    let any: { wall: Side; at: number } | null = null;
    if (width > Math.min(W, H)) return any;
    for (let n = 0; n < (skip < 0 ? 4 : 3); n++) {
      const wall = SIDES[(from + n) % 4];
      const len = wallLength(wall, W, H) - width;
      const tries = [want, ...Array.from({ length: 13 }, (_, q) => snap((q * len) / 12))];
      for (const v of [...tries, ...doors.map((d) => d.at + d.width)]) {
        const at = clean(clamp(v, 0, len));
        if (clash(wall, at, width, skip)) continue;
        any ??= { wall, at };
        const q = wallRect(wall, W, H, at, at + width, 0, width);
        if (!items.some((t) => overlap(q, rectOf(t)) > 0)) return { wall, at };
      }
      if (any && skip >= 0) return any;
    }
    return any;
  };
  const doorWidth = us ? 2.75 : 0.8;
  const firstSpot = doors.length < MOST_DOORS && spot(2, doorWidth, -1, snap(doorWidth / 4));
  const addDoor = (kind: DoorKind) => {
    if (!firstSpot) return;
    saveDoors([...doors, { kind, ...firstSpot, width: doorWidth }]);
    choose([true, doors.length]);
  };
  const moved = door && spot(SIDES.indexOf(door.wall) + 1, door.width, sel, door.at);
  const kinds = Object.keys(DOORS) as DoorKind[];
  const nextKind = door && kinds[(kinds.indexOf(door.kind) + 1) % kinds.length];
  const kindFits =
    door &&
    nextKind &&
    (!swings({ ...door, kind: nextKind }) || door.width <= W + H - wallLength(door.wall, W, H));

  const range = (v: number, size: number, span: number): [number, number] => [
    Math.min(0, v),
    Math.max(v, span - size, 0),
  ];
  const grow = (v: number, size: number, span: number): [number, number] => [
    v + cols.width.min!,
    v + Math.max(size, Math.min(cols.width.max!, span - v)),
  ];
  const nudge = (n: number) =>
    put(sel, { clearance: clean(clamp(cur!.clearance + n * 2 * step, 0, cols.clearance.max!)) });
  const shown = r.issues.slice(0, 6);

  return (
    <>
      <div>
        <Bar label="Add to the room">
          {PRESETS.map((p) => (
            <Btn key={p[0]} onClick={() => add(p)} off={items.length >= MOST}>
              + {p[0]}
            </Btn>
          ))}
          <Btn onClick={() => addDoor('hingeStart')} off={!firstSpot}>
            + Door
          </Btn>
          <Btn onClick={() => addDoor('glazing')} off={!firstSpot}>
            + Window
          </Btn>
        </Bar>
        <Canvas label="Room layout" x={[0, W]} y={[0, H]} equal down pad={34} grid={us ? 2 : 0.5}>
          {(c) => {
            const [L, T, R, B] = c.box;
            const frame = { x: L, y: T, width: R - L, height: B - T };
            const box = (q: { x: number; y: number; w: number; h: number }) =>
              c.path(
                [
                  [q.x, q.y],
                  [q.x + q.w, q.y],
                  [q.x + q.w, q.y + q.h],
                  [q.x, q.y + q.h],
                ],
                true,
              );
            const h2 = i.walkway / 2;
            return (
              <>
                <defs>
                  <clipPath id="fx-room-clip">
                    <rect {...frame} />
                  </clipPath>
                </defs>
                <g clipPath="url(#fx-room-clip)" pointerEvents="none">
                  {paths && (
                    <path
                      d={r.walk
                        .map((q) =>
                          box({ x: q.x - h2, y: q.y - h2, w: q.w + 2 * h2, h: q.h + 2 * h2 }),
                        )
                        .join('')}
                      fill={PATH}
                      stroke={PATH}
                      strokeWidth={0.6}
                    />
                  )}
                  {items.map((t, k) =>
                    needs(t).map((s) => {
                      const short = r.issues.some(
                        (q) => q.kind === 'clearance' && q.item === k && q.side === s,
                      );
                      return (
                        <path
                          key={`${k}${s}`}
                          d={box(zone(rectOf(t), s, t.clearance))}
                          fill={short ? HURT : CLEAR}
                          fillOpacity={0.8}
                          stroke={short ? 'var(--bad)' : '#c99a00'}
                          strokeDasharray="5 4"
                        />
                      );
                    }),
                  )}
                  {doors.map((d, k) => {
                    if (d.kind === 'glazing') return null;
                    const ink = hurtDoor.has(k) ? 'var(--bad)' : 'var(--muted)';
                    if (!swings(d))
                      return (
                        <path
                          key={k}
                          d={box(wallRect(d.wall, W, H, d.at, d.at + d.width, 0, i.approach))}
                          fill="none"
                          stroke={ink}
                          strokeDasharray="3 4"
                        />
                      );
                    const p = swingPath(d, W, H, c.x, c.y, c.sx);
                    return (
                      <g key={k}>
                        <path d={p.area} fill={hurtDoor.has(k) ? HURT : 'none'} fillOpacity={0.7} />
                        <path
                          d={p.arc}
                          fill="none"
                          stroke={ink}
                          strokeDasharray="5 4"
                          strokeWidth={1.5}
                        />
                        <path
                          d={p.leaf}
                          stroke={hurtDoor.has(k) ? ink : 'var(--ink)'}
                          strokeWidth={2.5}
                        />
                      </g>
                    );
                  })}
                </g>
                <rect
                  {...frame}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth={4}
                  pointerEvents="none"
                />
                <Label x={(L + R) / 2} y={T - 16} bold>
                  {`${num(W)} ${unit}`}
                </Label>
                <g transform={`rotate(-90 ${L - 16} ${(T + B) / 2})`}>
                  <Label x={L - 16} y={(T + B) / 2} bold>
                    {`${num(H)} ${unit}`}
                  </Label>
                </g>
                {doors.map((d, k) => {
                  const flat = d.wall === 'top' || d.wall === 'bottom';
                  const [x, y] = onWall(d.wall, W, H, d.at, 0);
                  const len = d.width * c.sx;
                  const on = onDoor && k === sel;
                  const glass = d.kind === 'glazing';
                  const ink = on
                    ? 'var(--brand)'
                    : hurtDoor.has(k)
                      ? 'var(--bad)'
                      : glass
                        ? PALETTE[2]
                        : 'var(--ink)';
                  const span: [number, number] = [
                    0,
                    Math.max(0, wallLength(d.wall, W, H) - d.width),
                  ];
                  const line = `M0 0H${len}`;
                  return (
                    <Handle
                      key={`d${k}`}
                      shape
                      x={x}
                      y={y}
                      axis={flat ? 'x' : 'y'}
                      label={`Move ${doorName(d, k)}`}
                      text={`${num(d.at)} ${unit} from ${flat ? 'left' : 'top'}`}
                      step={step}
                      xRange={flat ? span : [x, x]}
                      yRange={flat ? [y, y] : span}
                      onDrag={(on) => on && choose([true, k])}
                      onMove={(a, b) => {
                        choose([true, k]);
                        const at = clean(flat ? a : b);
                        if (!clash(d.wall, at, d.width, k)) putDoor(k, { at });
                      }}
                    >
                      <rect
                        x={flat ? 0 : -10}
                        y={flat ? -10 : 0}
                        width={flat ? len : 20}
                        height={flat ? 20 : len}
                        fill="transparent"
                      />
                      <g transform={flat ? undefined : 'rotate(90)'}>
                        <path d={line} stroke="#fff" strokeWidth={6} />
                        {(glass || on) && (
                          <path
                            d={line}
                            stroke={ink}
                            strokeWidth={3}
                            strokeDasharray={glass ? undefined : '3 3'}
                          />
                        )}
                        <path d={`M0 -5V5M${len} -5V5`} stroke={ink} strokeWidth={2.5} />
                      </g>
                    </Handle>
                  );
                })}
                {items.map((t, k) => {
                  const [w, h] = [t.width * c.sx, t.depth * c.sy];
                  const bad = hurt.has(k);
                  const on = !onDoor && k === sel;
                  const tall = h > w * 1.4 && w < 90;
                  const [along, across] = tall ? [h, w] : [w, h];
                  const label = fit(names[k], along - 6, 12.5);
                  const dims = `${num(t.width)} × ${num(t.depth)}`;
                  const two = across >= 36 && fit(dims, along - 6, 11) === dims;
                  return (
                    <Handle
                      key={`i${k}`}
                      shape
                      x={t.x}
                      y={t.y}
                      label={`Move ${names[k]}`}
                      text={`${num(t.x)}, ${num(t.y)} ${unit}`}
                      step={step}
                      xRange={range(t.x, t.width, W)}
                      yRange={range(t.y, t.depth, H)}
                      onDrag={(d) => d && choose([false, k])}
                      onMove={(x, y) => {
                        choose([false, k]);
                        put(k, { x, y });
                      }}
                    >
                      <rect
                        width={w}
                        height={h}
                        fill={bad ? HURT : GOOD}
                        fillOpacity={0.92}
                        stroke={bad ? 'var(--bad)' : 'var(--brand)'}
                        strokeWidth={on ? 3.5 : 1.5}
                      />
                      {needs(t).map((s) => (
                        <path
                          key={s}
                          d={
                            {
                              top: `M4 4H${w - 4}`,
                              bottom: `M4 ${h - 4}H${w - 4}`,
                              left: `M4 4V${h - 4}`,
                              right: `M${w - 4} 4V${h - 4}`,
                            }[s]
                          }
                          stroke="#c99a00"
                          strokeWidth={3}
                        />
                      ))}
                      <g transform={tall ? `rotate(-90 ${w / 2} ${h / 2})` : undefined}>
                        {label && across >= 16 && (
                          <Label x={w / 2} y={h / 2 + (two ? -2 : 4)} size={12.5} bold>
                            {label}
                          </Label>
                        )}
                        {label && two && (
                          <Label x={w / 2} y={h / 2 + 13} size={11} fill="var(--soft)">
                            {dims}
                          </Label>
                        )}
                      </g>
                    </Handle>
                  );
                })}
                {cur &&
                  SIDES.map((s) => {
                    const g = r.gaps[sel][s];
                    const t = num(g);
                    if (g * c.sx < 26) return null;
                    const [cx, cy] = [cur.x + cur.width / 2, cur.y + cur.depth / 2];
                    const [dx, dy] = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[
                      s
                    ];
                    const a: [number, number] = [
                      cx + (dx * cur.width) / 2,
                      cy + (dy * cur.depth) / 2,
                    ];
                    const b: [number, number] = [a[0] + dx * g, a[1] + dy * g];
                    return (
                      <g key={s} pointerEvents="none">
                        <path d={c.path([a, b])} stroke="var(--muted)" strokeDasharray="2 3" />
                        <Label
                          x={c.x((a[0] + b[0]) / 2)}
                          y={c.y((a[1] + b[1]) / 2) + 4}
                          size={11.5}
                          halo
                        >
                          {t}
                        </Label>
                      </g>
                    );
                  })}
                {cur && (
                  <Handle
                    x={cur.x + cur.width}
                    y={cur.y + cur.depth}
                    label={`Resize ${names[sel]}`}
                    text={`${num(cur.width)} × ${num(cur.depth)} ${unit}`}
                    step={step}
                    xRange={grow(cur.x, cur.width, W)}
                    yRange={grow(cur.y, cur.depth, H)}
                    onMove={(x, y) =>
                      put(sel, { width: sized(x - cur.x), depth: sized(y - cur.y) })
                    }
                  >
                    <Knob />
                  </Handle>
                )}
              </>
            );
          }}
        </Canvas>
        <Key
          items={[
            [GOOD, 'Fits'],
            [HURT, 'Problem'],
            [CLEAR, 'Clearance needed'],
          ]}
          hint={`Lengths in ${unit}. Drag furniture and doors.`}
        />
        <ul
          role="status"
          style={{
            margin: '10px 0',
            paddingLeft: 18,
            fontSize: 14,
            color: shown.length ? 'var(--bad)' : PALETTE[2],
          }}
        >
          {shown.length ? (
            shown.map((q, n) => <li key={n}>{say(q, names, doors, unit)}</li>)
          ) : (
            <li>Everything fits.</li>
          )}
          {r.issues.length > 6 && <li>And {r.issues.length - 6} more below.</li>}
        </ul>
        <Bar label="Choose something to edit">
          {names.map((t, k) => (
            <Btn key={`i${k}`} on={!onDoor && k === sel} onClick={() => choose([false, k])}>
              {t}
            </Btn>
          ))}
          {doors.map((d, k) => (
            <Btn key={`d${k}`} on={onDoor && k === sel} onClick={() => choose([true, k])}>
              {doorName(d, k)}
            </Btn>
          ))}
          {r.reach && (
            <Btn on={paths} onClick={() => showPaths(!paths)} swatch={PATH}>
              Show walkways
            </Btn>
          )}
        </Bar>
        {cur && (
          <Bar label={`Edit ${names[sel]}`}>
            <Btn
              onClick={() => {
                const t = turned(cur);
                put(sel, inside({ ...t, x: snap(t.x), y: snap(t.y) }));
              }}
            >
              Rotate
            </Btn>
            <Btn off={cur.clearance <= 0} onClick={() => nudge(-1)}>
              − Clearance
            </Btn>
            <span style={{ alignSelf: 'center', fontSize: 14 }}>
              {num(cur.clearance)} {unit}
            </span>
            <Btn off={cur.clearance >= cols.clearance.max!} onClick={() => nudge(1)}>
              + Clearance
            </Btn>
            <select
              className="fx-input"
              style={{
                width: 'auto',
                minHeight: 0,
                padding: '2px 6px',
                fontSize: 13,
                borderRadius: 6,
              }}
              aria-label={`Sides of ${names[sel]} that need clearance`}
              value={cur.facing}
              onChange={(e) => put(sel, { facing: e.target.value as Facing })}
            >
              {Object.entries(FACING).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
            <Btn
              off={items.length <= 1}
              onClick={() => {
                save(items.filter((_, m) => m !== sel));
                choose([false, Math.max(0, sel - 1)]);
              }}
            >
              Remove
            </Btn>
          </Bar>
        )}
        {door && (
          <Bar label={`Edit ${doorName(door, sel)}`}>
            <Btn off={!moved} onClick={() => moved && putDoor(sel, moved)}>
              Move to next wall
            </Btn>
            <Btn off={!kindFits} onClick={() => nextKind && putDoor(sel, { kind: nextKind })}>
              Change type: {DOORS[door.kind]}
            </Btn>
            <Btn
              onClick={() => {
                saveDoors(doors.filter((_, m) => m !== sel));
                choose(doors.length > 1 ? [true, Math.max(0, sel - 1)] : [false, 0]);
              }}
            >
              Remove
            </Btn>
          </Bar>
        )}
      </div>
      <Below spec={spec} inputs={inputs} outputs={outputs} />
    </>
  );
}
