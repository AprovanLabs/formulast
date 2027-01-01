// Diagrams people edit directly, by dragging or with the arrow keys.
import {
  createContext,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { Spec, Value, Values } from '../core/fields';
import { formatNumber, formatValue } from '../core/format';
import { useAround } from './host';

/** Maps between the values of a diagram and its pixels. */
export interface Frame {
  /** Size of the drawing in pixels. */
  width: number;
  height: number;
  /** The drawing area in pixels: left, top, right, bottom. */
  box: [number, number, number, number];
  /** Pixels for a value. */
  x: (v: number) => number;
  y: (v: number) => number;
  /** The value at a pixel. */
  xAt: (px: number) => number;
  yAt: (py: number) => number;
  /** Pixels per unit along each axis. */
  sx: number;
  sy: number;
  /** An SVG path through points given as values. */
  path: (points: readonly (readonly [number, number])[], close?: boolean) => string;
}

const FrameContext = createContext<Frame | null>(null);
export const FrameProvider = FrameContext.Provider;

/** The frame of the canvas around a component. */
export function useFrame(): Frame {
  const f = useContext(FrameContext);
  if (!f) throw new Error('Place this inside a <Canvas>');
  return f;
}

export function frameOf(
  width: number,
  height: number,
  box: Frame['box'],
  x: (v: number) => number,
  y: (v: number) => number,
  xAt: (px: number) => number,
  yAt: (py: number) => number,
): Frame {
  return {
    width,
    height,
    box,
    x,
    y,
    xAt,
    yAt,
    sx: Math.abs(x(1) - x(0)),
    sy: Math.abs(y(1) - y(0)),
    path: (pts, close) =>
      pts.map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join('') +
      (close && pts.length ? 'Z' : ''),
  };
}

/** A round step near a hundredth of a span. */
export function stepFor(span: number, s?: Spec): number {
  if (s?.step) return s.step;
  const raw = Math.abs(span) / 100 || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((v) => v >= raw * 0.999)!;
  return s?.integer ? Math.max(1, Math.round(step)) : Number(step.toPrecision(2));
}

/** A value rounded to a step and kept within bounds. */
export function snap(v: number, step: number, min = -Infinity, max = Infinity): number {
  const r = Number((Math.round(v / step) * step).toPrecision(12));
  return Math.min(max, Math.max(min, r)) + 0;
}

/** The width of an element, followed as it changes. */
export function useWidth(most = 900) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => el.clientWidth && setWidth(Math.max(260, Math.min(most, el.clientWidth)));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, [most]);
  return [box, width] as const;
}

const span = (r: readonly [number, number]): [number, number] =>
  Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[0] !== r[1] ? [r[0], r[1]] : [0, 1];

/**
 * A drawing in your own units that fills the width. Put SVG inside, placed with the frame
 * passed to `children`, and `Handle`s to edit inputs. `y` grows upward unless `down`.
 */
export function Canvas({
  label,
  x,
  y,
  height,
  equal,
  down,
  pad = 12,
  grid,
  children,
}: {
  /** What the drawing shows, for screen readers. */
  label: string;
  /** The values at the left and right edges. */
  x: readonly [number, number];
  /** The values at the bottom and top edges, or top and bottom with `down`. */
  y: readonly [number, number];
  /** Height in pixels. Defaults to about two thirds of the width. */
  height?: number;
  /** Keeps one scale on both axes, as for plans and shapes. */
  equal?: boolean;
  /** Makes `y` grow downward. */
  down?: boolean;
  /** Pixels kept clear around the edges. */
  pad?: number;
  /** Spacing of background grid lines, in your units. */
  grid?: number;
  children: ReactNode | ((frame: Frame) => ReactNode);
}) {
  const [ref, W] = useWidth();
  const [x0, x1] = span(x);
  const [y0, y1] = span(y);
  const ratio = Math.abs((y1 - y0) / (x1 - x0));
  const H = height
    ? Math.min(height, Math.max(200, W * 1.1))
    : equal
      ? Math.max(120, Math.min(560, (W - 2 * pad) * ratio + 2 * pad))
      : Math.round(Math.max(220, Math.min(400, W * 0.62)));
  let [w, h] = [W - 2 * pad, H - 2 * pad];
  if (equal) {
    if (w * ratio > h) w = h / ratio;
    else h = w * ratio;
  }
  const [L, T] = [(W - w) / 2, (H - h) / 2];
  const kx = w / (x1 - x0);
  const ky = h / (y1 - y0);
  const frame = frameOf(
    W,
    H,
    [L, T, L + w, T + h],
    (v) => L + (v - x0) * kx,
    (v) => (down ? T + (v - y0) * ky : T + h - (v - y0) * ky),
    (p) => x0 + (p - L) / kx,
    (p) => y0 + (down ? p - T : T + h - p) / ky,
  );
  const lines = (a: number, b: number) => {
    const out: number[] = [];
    if (!grid || grid <= 0) return out;
    const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
    const g = grid * Math.max(1, Math.ceil((hi - lo) / grid / 100));
    for (let v = Math.ceil(lo / g - 1e-9) * g; v <= hi + g * 1e-9; v += g) out.push(v);
    return out;
  };
  return (
    <div ref={ref} className="fx-canvas">
      {/* biome-ignore lint/a11y/useSemanticElements: a drawing that holds controls */}
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
        {grid ? (
          <g stroke="#e9e8e2">
            {lines(x0, x1).map((v) => (
              <line key={`x${v}`} x1={frame.x(v)} x2={frame.x(v)} y1={T} y2={T + h} />
            ))}
            {lines(y0, y1).map((v) => (
              <line key={`y${v}`} x1={L} x2={L + w} y1={frame.y(v)} y2={frame.y(v)} />
            ))}
          </g>
        ) : null}
        <FrameProvider value={frame}>
          {typeof children === 'function' ? children(frame) : children}
        </FrameProvider>
      </svg>
    </div>
  );
}

/** Where a pointer is, in the pixels of an SVG. */
function pointIn(el: SVGGraphicsElement, e: { clientX: number; clientY: number }) {
  const m = el.ownerSVGElement?.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
}

type Range = readonly [number, number];

/**
 * A point on a canvas that people drag or move with the arrow keys. Name number inputs in
 * `bind` to tie it to them, or give `x`, `y`, and `onMove`. An axis left out stays fixed.
 */
export function Handle({
  x,
  y,
  bind,
  onMove,
  onDrag,
  label,
  text,
  step,
  xRange,
  yRange,
  axis,
  color = '#2340c8',
  shape,
  children,
}: {
  x?: number;
  y?: number;
  /** Number inputs the handle reads and sets. */
  bind?: { x?: string; y?: string };
  /** Called with the new position. */
  onMove?: (x: number, y: number) => void;
  /** Called when a drag starts and ends. */
  onDrag?: (dragging: boolean) => void;
  label?: string;
  /** The position in words. Defaults to the bound inputs' values. */
  text?: string;
  /** Rounding, and how far one arrow key moves. Shift moves ten times as far. */
  step?: number | Range;
  xRange?: Range;
  yRange?: Range;
  /** Which ways it moves. Defaults to both, or to the bound inputs. */
  axis?: 'x' | 'y' | 'both';
  color?: string;
  /** Your own shape, drawn around 0, 0 in pixels. */
  children?: ReactNode;
  /** `true` when `children` is the whole thing to grab, such as a room or a piece of furniture. */
  shape?: boolean;
}) {
  const f = useFrame();
  const around = useAround();
  const drag = useRef<{ dx: number; dy: number; id: number } | null>(null);
  const [on, setOn] = useState(false);
  const grip = useRef<SVGGElement>(null);
  // Browsers ignore `touch-action` inside an SVG, so a touch that starts here is held by hand.
  useLayoutEffect(() => {
    const el = grip.current;
    if (!el) return;
    const hold = (e: TouchEvent) => {
      if (e.cancelable && e.touches.length === 1) e.preventDefault();
    };
    el.addEventListener('touchstart', hold, { passive: false });
    el.addEventListener('touchmove', hold, { passive: false });
    return () => {
      el.removeEventListener('touchstart', hold);
      el.removeEventListener('touchmove', hold);
    };
  }, []);
  const live = around.live ?? around.inputs;
  const spec = (k?: string): Spec | undefined => (k ? around.form?.[k] : undefined);
  const [sx, sy] = [spec(bind?.x), spec(bind?.y)];
  const read = (k: string | undefined, v: number | undefined, mid: number) => {
    const got = k ? live[k] : v;
    return typeof got === 'number' && Number.isFinite(got) ? got : (v ?? mid);
  };
  const [L, T, R, B] = f.box;
  const vx = read(bind?.x, x, f.xAt((L + R) / 2));
  const vy = read(bind?.y, y, f.yAt((T + B) / 2));
  const way = axis ?? (bind && !onMove ? (bind.x && bind.y ? 'both' : bind.x ? 'x' : 'y') : 'both');
  const [moveX, moveY] = [way !== 'y', way !== 'x'];
  const ends = (a: number, b: number, r?: Range, s?: Spec): Range => {
    const [lo, hi] = r ?? [Math.min(a, b), Math.max(a, b)];
    return [Math.max(lo, s?.min ?? -Infinity), Math.min(hi, s?.max ?? Infinity)];
  };
  const rx = ends(f.xAt(L), f.xAt(R), xRange, sx);
  const ry = ends(f.yAt(T), f.yAt(B), yRange, sy);
  const given = (i: number) => (typeof step === 'number' ? step : step?.[i]);
  const kx = given(0) ?? stepFor(rx[1] - rx[0], sx);
  const ky = given(1) ?? stepFor(ry[1] - ry[0], sy);
  const px = Math.min(f.width, Math.max(0, f.x(vx)));
  const py = Math.min(f.height, Math.max(0, f.y(vy)));

  const go = (a: number, b: number) => {
    const na = moveX && a !== vx ? snap(a, kx, rx[0], rx[1]) : vx;
    const nb = moveY && b !== vy ? snap(b, ky, ry[0], ry[1]) : vy;
    if (na === vx && nb === vy) return;
    const changes: Values = {};
    if (bind?.x && na !== vx) changes[bind.x] = na;
    if (bind?.y && nb !== vy) changes[bind.y] = nb;
    if (Object.keys(changes).length) around.update?.(changes);
    onMove?.(na, nb);
  };
  const end = () => {
    if (!drag.current) return;
    drag.current = null;
    setOn(false);
    onDrag?.(false);
  };
  const key = (e: KeyboardEvent) => {
    const n = e.shiftKey ? 10 : 1;
    const right = f.xAt(R) >= f.xAt(L) ? 1 : -1;
    const up = f.yAt(T) >= f.yAt(B) ? 1 : -1;
    let [a, b] = [0, 0];
    if (e.key === 'ArrowRight') a = 1;
    else if (e.key === 'ArrowLeft') a = -1;
    else if (e.key === 'ArrowUp') b = 1;
    else if (e.key === 'ArrowDown') b = -1;
    else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const i = e.key === 'Home' ? 0 : 1;
      if (way === 'x') go(rx[i], vy);
      else go(vx, ry[i]);
      return;
    } else return;
    e.preventDefault();
    // On one axis either pair of arrows works.
    if (way === 'x') go(vx + (a * right || b) * kx * n, vy);
    else if (way === 'y') go(vx, vy + (b * up || a) * ky * n);
    else go(vx + a * right * kx * n, vy + b * up * ky * n);
  };
  const say = (s: Spec | undefined, v: number) => (s ? formatValue(s, v) : formatNumber(v));
  const words =
    text ?? [moveX ? say(sx, vx) : '', moveY ? say(sy, vy) : ''].filter(Boolean).join(', ');
  const bound = [sx?.label, sy?.label].filter(Boolean).join(' and ');
  const name = label ?? (bound ? `Move ${bound}` : 'Point');
  const main = way === 'x' ? ([vx, rx] as const) : ([vy, ry] as const);
  const flip = px > f.width - 90;
  return (
    <g
      ref={grip}
      className="fx-handle"
      data-axis={way}
      data-on={on || undefined}
      data-shape={shape || undefined}
      transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}
      role="slider"
      tabIndex={0}
      aria-label={name}
      aria-valuemin={main[1][0]}
      aria-valuemax={main[1][1]}
      aria-valuenow={Math.min(main[1][1], Math.max(main[1][0], main[0]))}
      aria-valuetext={words}
      aria-orientation={way === 'x' ? 'horizontal' : way === 'y' ? 'vertical' : undefined}
      onKeyDown={key}
      onPointerDown={(e: PointerEvent<SVGGElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const el = e.currentTarget;
        el.focus({ preventScroll: true });
        el.setPointerCapture(e.pointerId);
        const p = pointIn(el, e);
        drag.current = { dx: p.x - f.x(vx), dy: p.y - f.y(vy), id: e.pointerId };
        setOn(true);
        onDrag?.(true);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const p = pointIn(e.currentTarget, e);
        go(f.xAt(p.x - d.dx), f.yAt(p.y - d.dy));
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      {!shape && <circle r={18} fill="transparent" />}
      {!shape && (
        <circle className="fx-ring" r={13} fill="none" stroke="#141a33" strokeWidth={2.5} />
      )}
      {children ?? (
        <circle r={7.5} fill="#fff" stroke={color} strokeWidth={3.5} className="fx-knob" />
      )}
      <text
        className="fx-tip"
        x={flip ? -14 : 14}
        y={py < 28 ? 22 : -12}
        textAnchor={flip ? 'end' : 'start'}
      >
        {words}
      </text>
    </g>
  );
}

/**
 * A grid of cells people paint with a chosen value, by clicking, dragging, or the keyboard.
 * `cells` holds one value per cell, row by row. Returns the cells after each stroke.
 */
export function PaintGrid({
  label,
  columns,
  cells,
  brushes,
  onChange,
}: {
  label: string;
  columns: number;
  cells: readonly (string | null)[];
  /** Each value that can be painted, with its name and color. */
  brushes: readonly { value: string; label: string; color?: string; mark?: string }[];
  onChange: (cells: (string | null)[]) => void;
}) {
  const [brush, setBrush] = useState<string | null>(brushes[0]?.value ?? null);
  const [at, setAt] = useState(0);
  const painting = useRef<(string | null)[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const cols = Math.max(1, Math.min(60, Math.floor(columns)));
  const shown = cells.slice(0, 3600);
  const now = Math.min(at, Math.max(0, shown.length - 1));
  const active = brush === null || brushes.some((b) => b.value === brush) ? brush : null;
  const of = (v: string | null) => {
    const i = brushes.findIndex((b) => b.value === v);
    return i < 0 ? null : { ...brushes[i], color: brushes[i].color ?? PALETTE[i % PALETTE.length] };
  };
  const paint = (i: number, v: string | null) => {
    const list = painting.current ?? [...cells];
    if (list[i] === v) return;
    list[i] = v;
    onChange([...list]);
  };
  const stop = () => {
    painting.current = null;
  };
  const focus = (i: number) => {
    if (i < 0 || i >= shown.length) return;
    setAt(i);
    (box.current?.children[i] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="fx-paint">
      {/* biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons */}
      <div className="fx-brushes" role="group" aria-label="Paint with">
        {[...brushes.map((b) => b.value), null].map((v) => {
          const b = of(v);
          return (
            <button
              key={v ?? '\0'}
              type="button"
              className="fx-act"
              aria-pressed={active === v}
              onClick={() => setBrush(v)}
            >
              <i style={{ background: b?.color ?? '#fff' }} />
              {b?.label ?? 'Erase'}
            </button>
          );
        })}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: cells that take a brush */}
      <div
        ref={box}
        role="group"
        aria-label={label}
        className="fx-cells"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          maxWidth: cols * 56,
        }}
        onPointerMove={(e) => {
          if (!painting.current) return;
          const el = document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest<HTMLElement>('[data-cell]');
          if (el && box.current?.contains(el)) paint(Number(el.dataset.cell), active);
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onPointerLeave={stop}
      >
        {shown.map((v, i) => {
          const b = of(v);
          return (
            <button
              key={i}
              type="button"
              data-cell={i}
              tabIndex={i === now ? 0 : -1}
              aria-label={`Row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}: ${b?.label ?? v ?? 'empty'}`}
              title={b?.label}
              style={b ? { background: b.color, color: inkOn(b.color) } : undefined}
              onFocus={() => setAt(i)}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  e.currentTarget.releasePointerCapture(e.pointerId);
                painting.current = [...cells];
                setAt(i);
                paint(i, active);
              }}
              onClick={(e) => {
                // Pointer presses paint already; this is the keyboard and assistive tools.
                if (e.detail === 0) paint(i, v === active ? null : active);
              }}
              onKeyDown={(e) => {
                const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
                if (d) {
                  e.preventDefault();
                  focus(i + d);
                } else if (e.key === 'Delete' || e.key === 'Backspace') {
                  e.preventDefault();
                  paint(i, null);
                }
              }}
            >
              {b ? (b.mark ?? b.label.slice(0, 1)) : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Colors for series and groups, in order. The same as `--series-1` to `--series-8`. */
export const PALETTE: readonly string[] = [
  '#2340c8',
  '#e0662a',
  '#1f8a70',
  '#8a8fa3',
  '#f0b400',
  '#8c4fc4',
  '#8fa2ee',
  '#f2a98a',
];

/** Black or white, whichever reads better on a `#rrggbb` color. */
export function inkOn(ink: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(ink.slice(i, i + 2), 16) / 255;
    return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#000' : '#fff';
}

/** The inputs as they stand now, ahead of results, and a way to change several at once. */
export function useLive<I = Record<string, any>>(): {
  live: I;
  update: (changes: Partial<Record<keyof I, Value>>) => void;
} {
  const a = useAround();
  return {
    live: (a.live ?? a.inputs) as I,
    update: (c) => a.update?.(c as Values),
  };
}
