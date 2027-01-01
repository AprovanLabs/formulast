// Declared diagrams: heatmaps, flows, layouts, trees, and the like.
import { type ReactNode, useId, useState } from 'react';
import type { Grid, Spec, Value, Values } from '../core/fields';
import { formatNumber, formatValue } from '../core/format';
import type {
  BoxPlot,
  Flow,
  Heatmap,
  Layout,
  Network,
  Tree,
  Treemap,
  Venn,
  Waterfall,
} from '../core/formula';
import { networkLayout, type Rect, sankey, squarify, treeLayout, waterfall } from '../lib/layout';
import { FrameProvider, frameOf, Handle, stepFor } from './canvas';
import { useAround } from './host';
import {
  decades,
  groupsOf,
  Legend,
  linesOf,
  MORE_INKS,
  marksOf,
  onInk,
  type Row,
  Rule,
  short,
  ticks,
} from './pieces';
import { clip, SHADES } from './views';

type Any = Heatmap | Waterfall | Flow | Network | Treemap | Layout | BoxPlot | Venn | Tree;
interface P<C> {
  chart: C;
  columns: Record<string, Spec>;
  rows: Row[];
  values: Values;
  width: number;
  grid?: Grid;
  spec?: Spec;
}

const num = (v: Value | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;
const ink = (i: number) => MORE_INKS[i % MORE_INKS.length];
const tint = (c: string, share = 20) => `color-mix(in srgb, ${c} ${share}%, #fff)`;
const PLAIN: Spec = { kind: 'number', label: '' };
const cellOf = (s?: Spec): Spec => ({ ...(s?.of ?? PLAIN), kind: 'number' });
const say = (columns: Record<string, Spec>, k: string | undefined, r: Row) =>
  k && r[k] !== null && r[k] !== undefined ? formatValue(columns[k], r[k]) : '';
const unit = (s: Spec) => (s.unit && s.format !== 'duration' ? ` (${s.unit})` : '');
const fits = (px: number) => Math.floor(px / 6.8);
const nothing = <p className="fx-muted">Nothing to draw.</p>;

/** One mark people can point at or tap to read in full. */
function usePick() {
  const [picked, set] = useState<string | null>(null);
  return {
    mark: (text: string) => ({
      onPointerEnter: (e: { pointerType: string }) => e.pointerType === 'mouse' && set(text),
      onClick: () => set(text),
    }),
    line: <p className="fx-picked fx-readout">{picked ?? 'Point at or tap a part to read it.'}</p>,
  };
}

function Figure({
  name,
  w,
  h,
  children,
  foot,
  after,
  live,
  kind,
}: {
  name: string;
  w: number;
  h: number;
  children: ReactNode;
  foot?: ReactNode;
  after?: ReactNode;
  live?: boolean;
  kind: string;
}) {
  return (
    <figure className="fx-chart" data-view={kind}>
      <svg viewBox={`0 0 ${w} ${h}`} role={live ? 'group' : 'img'} aria-label={name}>
        {children}
      </svg>
      {after}
      {foot && <figcaption>{foot}</figcaption>}
    </figure>
  );
}

export function Diagram(p: P<Any>) {
  const c = p.chart;
  switch (c.type) {
    case 'heatmap':
      return <Heat {...p} chart={c} />;
    case 'waterfall':
      return <Bridge {...p} chart={c} />;
    case 'flow':
      return <Flows {...p} chart={c} />;
    case 'network':
      return <Net {...p} chart={c} />;
    case 'treemap':
      return <Tiles {...p} chart={c} />;
    case 'layout':
      return <Plan {...p} chart={c} />;
    case 'box':
      return <Boxes {...p} chart={c} />;
    case 'venn':
      return <Sets {...p} chart={c} />;
    case 'tree':
      return <Branches {...p} chart={c} />;
  }
}

const WARM = ['#fbe3d6', '#f2a98a', '#e0662a', '#a8431a'];
const MID = '#f1efe6';

function Heat({ chart, columns, rows, width: W, grid, spec }: P<Heatmap>) {
  const pick = usePick();
  let xs: string[];
  let ys: string[];
  let cells: (number | null)[][];
  let s: Spec;
  if (grid) {
    s = cellOf(spec);
    xs = grid.columns;
    ys = grid.labels ?? grid.rows.map((_, i) => String(i + 1));
    cells = grid.rows.map((r) => r.map(num));
  } else if (Array.isArray(chart.y)) {
    const list = chart.y;
    s = { ...columns[list[0]], label: '' };
    xs = list.map((k) => columns[k].label);
    ys = rows.map((r) => say(columns, chart.x, r));
    cells = rows.map((r) => list.map((k) => num(r[k])));
  } else {
    s = columns[chart.value!];
    const xi = new Map<string, number>();
    const yi = new Map<string, number>();
    for (const r of rows) {
      const [a, b] = [say(columns, chart.x, r), say(columns, chart.y, r)];
      if (!xi.has(a)) xi.set(a, xi.size);
      if (!yi.has(b)) yi.set(b, yi.size);
    }
    xs = [...xi.keys()];
    ys = [...yi.keys()];
    cells = ys.map(() => xs.map(() => null));
    for (const r of rows)
      cells[yi.get(say(columns, chart.y, r))!][xi.get(say(columns, chart.x, r))!] = num(
        r[chart.value!],
      );
  }
  const all = cells.flat().filter((v): v is number => v !== null);
  if (!all.length) return nothing;
  const total = ys.length;
  ys = ys.slice(0, 80);
  const [lo, hi] = chart.range ?? [Math.min(...all), Math.max(...all)];
  const mid = chart.center;
  const reach = mid === undefined ? 0 : Math.max(Math.abs(hi - mid), Math.abs(mid - lo)) || 1;
  const cool = [SHADES[0], SHADES[2], SHADES[3], SHADES[4]];
  const color = (v: number) => {
    if (mid !== undefined) {
      const t = Math.min(1, Math.abs(v - mid) / reach);
      if (t < 0.1) return MID;
      return (v < mid ? WARM : cool)[Math.min(3, Math.floor(((t - 0.1) / 0.9) * 4))];
    }
    if (hi === lo) return SHADES[2];
    return SHADES[Math.max(0, Math.min(4, Math.round(((v - lo) / (hi - lo)) * 4)))];
  };
  const chars = Math.min(W < 480 ? 10 : 20, Math.max(...ys.map((t) => t.length)));
  const L = chars * 7 + 12;
  const cw = Math.min(96, (W - L) / xs.length);
  const ch = Math.max(8, Math.min(40, Math.max(cw, ys.length <= 20 ? 24 : 12)));
  const write = (say: (v: number) => string) =>
    cells.slice(0, 80).map((r) => r.map((v) => (v === null ? '' : say(v))));
  const roomy = (ts: string[][]) =>
    ch >= 18 && ts.every((r) => r.every((t) => t.length * 6.6 + 4 <= cw));
  // Declared decimals hold while they fit in the cells.
  let texts =
    s.decimals === undefined ? [] : write((v) => formatValue({ ...s, unit: undefined }, v));
  if (!texts.length || !roomy(texts)) texts = write((v) => short(v, s));
  const inside = roomy(texts);
  const longest = Math.min(14, Math.max(...xs.map((t) => t.length)));
  const slant = longest * 7 > cw;
  const T = slant ? Math.min(80, longest * 5 + 14) : 22;
  const every = Math.max(1, Math.ceil(14 / cw));
  const everyY = Math.max(1, Math.ceil(13 / ch));
  const [from, to] = mid === undefined || chart.range ? [lo, hi] : [mid - reach, mid + reach];
  let scale = mid === undefined ? SHADES : [...WARM].reverse().concat(MID, cool);
  if (chart.range && mid !== undefined && (from !== mid - reach || to !== mid + reach)) {
    // Only the shades that fall inside a lopsided range.
    scale = [];
    for (let i = 0; i <= 100; i++) {
      const c = color(from + ((to - from) * i) / 100);
      if (scale[scale.length - 1] !== c) scale.push(c);
    }
  }
  return (
    <Figure
      kind="heatmap"
      name={chart.title ?? `Heatmap${s.label ? ` of ${s.label}` : ''}`}
      w={W}
      h={T + ch * ys.length + 2}
      after={inside ? undefined : pick.line}
      foot={
        <>
          <span>
            {s.label ? `${s.label}: ` : ''}
            {formatValue(s, from)}
            <span className="fx-scale" aria-hidden="true">
              {scale.map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
            </span>
            {formatValue(s, to)}
          </span>
          {total > 80 && <span>Showing 80 of {total} rows</span>}
        </>
      }
    >
      {xs.map((t, j) => {
        if (j % every) return null;
        const x = L + cw * (j + 0.5);
        return slant ? (
          <text key={j} transform={`translate(${x} ${T - 6}) rotate(-45)`} x={0} y={4}>
            {clip(t, 14)}
          </text>
        ) : (
          <text key={j} x={x} y={T - 8} textAnchor="middle">
            {t}
          </text>
        );
      })}
      {ys.map((t, i) => (
        <g key={i}>
          {i % everyY === 0 && (
            <text className="fx-lane" x={L - 8} y={T + ch * (i + 0.5) + 4} textAnchor="end">
              {clip(t, chars)}
            </text>
          )}
          {xs.map((u, j) => {
            const v = cells[i][j];
            const x = L + cw * j;
            const y = T + ch * i;
            const gap = cw > 10 && ch > 10 ? 1 : 0;
            if (v === null || v === undefined)
              return (
                <rect
                  key={j}
                  x={x + gap}
                  y={y + gap}
                  width={cw - 2 * gap}
                  height={ch - 2 * gap}
                  fill="#f7f6f1"
                />
              );
            const c = color(v);
            const text = `${t}, ${u}: ${formatValue(s, v)}`;
            return (
              <g key={j} {...pick.mark(text)}>
                <rect
                  x={x + gap}
                  y={y + gap}
                  width={cw - 2 * gap}
                  height={ch - 2 * gap}
                  rx={gap * 2}
                  fill={c}
                >
                  <title>{text}</title>
                </rect>
                {inside && (
                  <text
                    className="fx-in"
                    x={x + cw / 2}
                    y={y + ch / 2 + 4}
                    textAnchor="middle"
                    style={{ fill: onInk(c) }}
                  >
                    {texts[i][j]}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      ))}
    </Figure>
  );
}

/** A vertical axis with its grid lines. */
function axis(
  vals: number[],
  s: Spec,
  H: number,
  W: number,
  o: { scale?: string; T?: number; B?: number } = {},
) {
  const log = o.scale === 'log' && vals.some((v) => v > 0);
  const use = log ? vals.filter((v) => v > 0) : vals;
  const [lo, hi] = [Math.min(...use), Math.max(...use)];
  const ys = log
    ? decades(lo, hi)
    : o.scale === 'fit'
      ? ticks(lo, hi)
      : ticks(Math.min(0, lo), Math.max(0, hi));
  const marks = marksOf(ys, s);
  const L = Math.max(40, Math.min(96, 14 + 7 * Math.max(...marks.map((m) => m.length))));
  const [T, B, R] = [o.T ?? 10, H - (o.B ?? 26), W - 12];
  const at = log ? Math.log10 : (v: number) => v;
  const [a, b] = [at(ys[0]), at(ys[ys.length - 1])];
  const y = (v: number) => T + (1 - (at(log ? Math.max(v, ys[0]) : v) - a) / (b - a)) * (B - T);
  const grid = ys.map((t, i) => (
    <g key={t}>
      <line x1={L} x2={R} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#a3a6b5' : '#e9e8e2'} />
      <text x={L - 8} y={y(t) + 4} textAnchor="end">
        {marks[i]}
      </text>
    </g>
  ));
  return { y, L, R, T, B, grid };
}

/** Names under evenly spaced slots. */
function slots(names: string[], L: number, R: number, H: number) {
  const band = (R - L) / names.length;
  const most = Math.max(6, Math.min(18, fits(band)));
  const texts = names.map((t) => clip(t, Math.max(most, 10)));
  const every = Math.max(1, Math.ceil((7 * Math.max(...texts.map((t) => t.length)) + 8) / band));
  const x = (i: number) => L + band * (i + 0.5);
  const labels = texts.map((t, i) =>
    i % every ? null : (
      <text key={i} x={x(i)} y={H - 8} textAnchor="middle">
        {t}
      </text>
    ),
  );
  return { band, x, labels };
}

function Bridge({ chart, columns, rows, width: W }: P<Waterfall>) {
  const pick = usePick();
  const s = columns[chart.y];
  const list = rows.slice(0, 60);
  if (!list.length) return nothing;
  const bars = waterfall(
    list.map((r) => num(r[chart.y])),
    list.map((r) => !!chart.total && r[chart.total] === true),
  );
  const H = W < 420 ? 240 : 280;
  const a = axis(
    bars.flatMap((b) => [b.from, b.to]),
    s,
    H,
    W,
    { T: 22 },
  );
  const names = list.map((r) => say(columns, chart.x, r));
  const { band, x, labels } = slots(names, a.L, a.R, H);
  const w = Math.min(56, band * 0.7);
  const color = (b: (typeof bars)[0]) => (b.total ? ink(0) : b.to >= b.from ? ink(2) : ink(1));
  const delta = (b: (typeof bars)[0], f: (v: number) => string) =>
    b.total ? f(b.to) : `${b.to >= b.from ? '+' : ''}${f(b.to - b.from)}`;
  return (
    <Figure
      kind="waterfall"
      name={chart.title ?? `Waterfall of ${s.label}`}
      w={W}
      h={H}
      after={band < 56 ? pick.line : undefined}
      foot={
        <>
          {[
            ['Rise', ink(2), bars.some((b) => !b.total && b.to >= b.from)],
            ['Fall', ink(1), bars.some((b) => !b.total && b.to < b.from)],
            ['Total', ink(0), bars.some((b) => b.total)],
          ].map(([t, c, on]) =>
            on ? (
              <span key={t as string}>
                <i style={{ background: c as string }} />
                {t}
              </span>
            ) : null,
          )}
          <span className="fx-axis">
            {s.label}
            {unit(s)}
          </span>
        </>
      }
    >
      {a.grid}
      {labels}
      {bars.map((b, i) => {
        const top = Math.min(a.y(b.from), a.y(b.to));
        const h = Math.max(1.5, Math.abs(a.y(b.from) - a.y(b.to)));
        const text = `${names[i]}: ${delta(b, (v) => formatValue(s, v))}${b.total ? '' : `, total ${formatValue(s, b.to)}`}`;
        const tag = delta(b, (v) => short(v, s));
        return (
          <g key={i} {...pick.mark(text)}>
            {i > 0 && (
              <line
                x1={x(i - 1) + w / 2}
                x2={x(i) - w / 2}
                y1={a.y(bars[i - 1].to)}
                y2={a.y(bars[i - 1].to)}
                stroke="#a3a6b5"
                strokeDasharray="3 3"
              />
            )}
            <rect
              x={x(i) - w / 2}
              y={top}
              width={w}
              height={h}
              rx={Math.min(3, w / 4)}
              fill={color(b)}
            >
              <title>{text}</title>
            </rect>
            {tag.length * 7.2 <= band && (
              <text className="fx-lane" x={x(i)} y={top - 6} textAnchor="middle">
                {tag}
              </text>
            )}
          </g>
        );
      })}
    </Figure>
  );
}

function linksOf({ chart, columns, rows, grid, spec }: P<Flow | Network>) {
  if (grid) {
    const from =
      grid.labels ??
      (grid.rows.length === grid.columns.length
        ? grid.columns
        : grid.rows.map((_, i) => `Row ${i + 1}`));
    const loop =
      chart.type === 'network' &&
      grid.rows.length === grid.columns.length &&
      from.every((f, i) => f === grid.columns[i]);
    const to = grid.columns.map((c) => (!loop && from.includes(c) ? `${c} ` : c));
    return {
      s: cellOf(spec),
      names: [...new Set([...from, ...to])],
      links: grid.rows.flatMap((r, i) =>
        r.flatMap((v, j) =>
          num(v) ? [{ from: from[i], to: to[j], value: v as number, row: {} as Row }] : [],
        ),
      ),
    };
  }
  const links = rows.map((r) => ({
    from: say(columns, chart.from, r),
    to: say(columns, chart.to, r),
    value: chart.value ? (num(r[chart.value]) ?? 0) : 1,
    row: r,
  }));
  return {
    s: chart.value ? columns[chart.value] : PLAIN,
    names: [...new Set(links.flatMap((l) => [l.from, l.to]))],
    links,
  };
}

function Flows(p: P<Flow>) {
  const pick = usePick();
  const { chart, width: W } = p;
  const { s, links } = linksOf(p);
  const kept = links.filter((l) => l.value > 0).slice(0, 300);
  if (!kept.length) return nothing;
  const count = new Set(kept.flatMap((l) => [l.from, l.to])).size;
  const H = Math.max(260, Math.min(640, 60 + count * 22));
  const node = 12;
  const g = sankey(kept, W, H - 8, { node, gap: 14 });
  const order = new Map(g.nodes.map((n, i) => [n, i]));
  const last = Math.max(...g.nodes.map((n) => n.layer));
  const tight = W / Math.max(1, last) < 200;
  const room = Math.max(6, fits((W / Math.max(1, last)) * (last > 1 ? 0.8 : 0.48)));
  const caption = (n: (typeof g.nodes)[number]) => {
    const v = tight ? '' : short(n.value, s);
    return { name: clip(n.name.trim(), tight ? room : Math.max(4, room - v.length - 1)), v };
  };
  // Where labels would overlap, the larger flows win.
  const named = new Set<string>();
  const taken: [number, number, number][] = [];
  for (const n of [...g.nodes].sort((a, b) => b.value - a.value)) {
    const y = n.y + n.h / 2;
    const c = caption(n);
    const w = (c.name.length + (c.v ? c.v.length + 1 : 0)) * 6.8 + 6;
    const x0 = n.layer === last ? n.x - 6 - w : n.x + node + 6;
    if (taken.some(([a, b, t]) => Math.abs(t - y) < 13 && x0 < b && a < x0 + w)) continue;
    taken.push([x0, x0 + w, y]);
    named.add(n.name);
  }
  return (
    <Figure
      kind="flow"
      name={chart.title ?? `Flow${s.label ? ` of ${s.label}` : ''}`}
      w={W}
      h={H}
      after={pick.line}
      foot={
        g.links.length < kept.length ? (
          <span>{kept.length - g.links.length} flows that loop back are not drawn</span>
        ) : undefined
      }
    >
      <g transform="translate(0 4)">
        {g.links.map((l) => {
          const [x0, x1] = [l.source.x + node, l.target.x];
          const m = (x0 + x1) / 2;
          const h = Math.max(1, l.h);
          const text = `${l.from.trim()} → ${l.to.trim()}: ${formatValue(s, l.value)}`;
          return (
            <path
              key={l.index}
              className="fx-flow"
              fill={ink(order.get(l.source)!)}
              fillOpacity={0.32}
              d={`M${x0} ${l.y0}C${m} ${l.y0} ${m} ${l.y1} ${x1} ${l.y1}V${l.y1 + h}C${m} ${l.y1 + h} ${m} ${l.y0 + h} ${x0} ${l.y0 + h}Z`}
              {...pick.mark(text)}
            >
              <title>{text}</title>
            </path>
          );
        })}
        {g.nodes.map((n, i) => {
          const end = n.layer === last;
          const text = `${n.name.trim()}: ${formatValue(s, n.value)}`;
          const c = caption(n);
          return (
            <g key={n.name} {...pick.mark(text)}>
              <rect x={n.x} y={n.y} width={node} height={Math.max(1.5, n.h)} rx={2} fill={ink(i)}>
                <title>{text}</title>
              </rect>
              {named.has(n.name) && (
                <text
                  className="fx-halo"
                  x={end ? n.x - 6 : n.x + node + 6}
                  y={n.y + n.h / 2 + 4}
                  textAnchor={end ? 'end' : 'start'}
                >
                  {c.name}
                  {c.v && <tspan className="fx-dim"> {c.v}</tspan>}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </Figure>
  );
}

function Net(p: P<Network>) {
  const pick = usePick();
  const id = useId();
  const { chart, columns, rows, width: W } = p;
  const { s, names: every, links } = linksOf(p);
  const names = every.slice(0, 40);
  if (!names.length) return nothing;
  const H = Math.max(280, Math.min(520, 200 + names.length * 18));
  const [mx, my] = [W < 480 ? 70 : 80, 58];
  const at = networkLayout(names, links, W - 2 * mx, H - 2 * my);
  const groups = groupsOf(columns, rows, chart.group);
  const kept = links.filter((l) => at.has(l.from) && at.has(l.to)).slice(0, 200);
  const pairs = new Set(kept.map((l) => `${l.from}\0${l.to}`));
  const big = Math.max(1e-300, ...kept.map((l) => Math.abs(l.value)));
  const r = names.length > 20 ? 6 : 9;
  const inks = chart.group ? groups.names.map((_, i) => ink(i)) : ['#5c6480'];
  const label = kept.length <= 30;
  const marks: ReactNode[] = [];
  // How far, in radians, a direction from a node is from its nearest link.
  const ways = new Map<string, number[]>(names.map((n) => [n, []]));
  for (const l of kept) {
    if (l.from === l.to) continue;
    const [a, b] = [at.get(l.from)!, at.get(l.to)!];
    ways.get(l.from)!.push(Math.atan2(b.y - a.y, b.x - a.x));
    ways.get(l.to)!.push(Math.atan2(a.y - b.y, a.x - b.x));
  }
  const clear = (n: string, ang: number) =>
    Math.min(
      Math.PI,
      ...ways.get(n)!.map((w) => Math.abs(Math.atan2(Math.sin(w - ang), Math.cos(w - ang)))),
    );
  const [UP, DOWN] = [-Math.PI / 2, Math.PI / 2];
  const above = new Set(names.filter((n) => clear(n, UP) > clear(n, DOWN) + 0.3));
  // Loops take the clearest side away from the node's name.
  const loopAt = (n: string) => {
    const sides = above.has(n) ? [0, Math.PI, DOWN] : [UP, 0, Math.PI];
    return sides.reduce((best, d) => (clear(n, d) > clear(n, best) + 0.3 ? d : best));
  };
  const edges = kept.map((l, i) => {
    const [a, b] = [at.get(l.from)!, at.get(l.to)!];
    const [ax, ay, bx, by] = [a.x + mx, a.y + my, b.x + mx, b.y + my];
    const g = chart.group ? groups.names.indexOf(groups.of(l.row)) : 0;
    const text = `${l.from.trim()} → ${l.to.trim()}${chart.value || p.grid ? `: ${formatValue(s, l.value)}` : ''}`;
    let d: string;
    let [tx, ty] = [0, 0];
    if (l.from === l.to) {
      const ang = loopAt(l.from);
      const pt = (o: number, len: number) =>
        `${ax + Math.cos(ang + o) * len} ${ay + Math.sin(ang + o) * len}`;
      d = `M${pt(-0.6, r)}C${pt(-1, r + 40)} ${pt(1, r + 40)} ${pt(0.6, r + 4)}`;
      [tx, ty] = [
        Math.min(W - 14, Math.max(14, ax + Math.cos(ang) * (r + 40))),
        ay + Math.sin(ang) * (r + 36) + 4,
      ];
    } else {
      const [dx, dy] = [bx - ax, by - ay];
      const len = Math.hypot(dx, dy) || 1;
      const bend = pairs.has(`${l.to}\0${l.from}`) ? Math.min(40, 12 + len * 0.15) : 0;
      const [cx, cy] = [(ax + bx) / 2 - (dy / len) * bend, (ay + by) / 2 + (dx / len) * bend];
      const off = (x: number, y: number, k: number) => {
        const q = Math.hypot(cx - x, cy - y) || 1;
        return `${x + ((cx - x) / q) * k} ${y + ((cy - y) / q) * k}`;
      };
      d = `M${off(ax, ay, r + 2)}Q${cx} ${cy} ${off(bx, by, r + 5)}`;
      [tx, ty] = [(ax + 2 * cx + bx) / 4, (ay + 2 * cy + by) / 4 + 4];
    }
    const valued = !!chart.value || !!p.grid;
    if (label && valued)
      marks.push(
        <text key={i} className="fx-halo" x={tx} y={ty} textAnchor="middle">
          {short(l.value, s)}
        </text>,
      );
    return (
      <g key={i} {...pick.mark(text)}>
        <title>{text}</title>
        <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
        <path
          d={d}
          fill="none"
          stroke={inks[g]}
          strokeWidth={valued ? 1.25 + 2.5 * (Math.abs(l.value) / big) : 1.75}
          markerEnd={`url(#${id}-${g})`}
        />
      </g>
    );
  });
  return (
    <Figure
      kind="network"
      name={chart.title ?? 'Network'}
      w={W}
      h={H}
      after={label ? undefined : pick.line}
      foot={
        chart.group || every.length > 40 ? (
          <>
            <Legend names={groups.names} />
            {every.length > 40 && <span>Showing 40 of {every.length} nodes</span>}
          </>
        ) : undefined
      }
    >
      <defs>
        {inks.map((c, i) => (
          <marker
            key={i}
            id={`${id}-${i}`}
            viewBox="0 0 10 10"
            refX={8}
            refY={5}
            markerWidth={9}
            markerHeight={9}
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M0 0L10 5L0 10Z" fill={c} />
          </marker>
        ))}
      </defs>
      {edges}
      {marks}
      {names.map((n) => {
        const { x, y } = at.get(n)!;
        return (
          <g key={n} transform={`translate(${x + mx} ${y + my})`}>
            <circle r={r} fill={ink(0)} stroke="#fff" strokeWidth={2}>
              <title>{n.trim()}</title>
            </circle>
            <text
              className="fx-halo fx-strong"
              y={above.has(n) ? -r - 7 : r + 15}
              textAnchor="middle"
            >
              {clip(n.trim(), W < 480 ? 12 : 18)}
            </text>
          </g>
        );
      })}
    </Figure>
  );
}

function Tiles({ chart, columns, rows, width: W }: P<Treemap>) {
  const pick = usePick();
  const s = columns[chart.value];
  const list = rows.filter((r) => (num(r[chart.value]) ?? 0) > 0);
  if (!list.length) return nothing;
  const total = list.reduce((t, r) => t + (r[chart.value] as number), 0);
  const H = Math.round(Math.max(260, Math.min(420, W * 0.6)));
  const groups = groupsOf(columns, rows, chart.group);
  const parts = chart.group
    ? groups.names.map((g) => list.filter((r) => groups.of(r) === g))
    : [list];
  const sum = (l: Row[]) => l.reduce((t, r) => t + (r[chart.value] as number), 0);
  const outer = squarify(parts.map(sum), { x: 0, y: 0, w: W, h: H });
  const ranked = [...list].sort((a, b) => (b[chart.value] as number) - (a[chart.value] as number));
  return (
    <Figure
      kind="treemap"
      name={chart.title ?? `Treemap of ${s.label}`}
      w={W}
      h={H}
      after={pick.line}
      foot={chart.group ? <Legend names={groups.names} /> : undefined}
    >
      {parts.map((part, g) => {
        const o = outer[g];
        const head = chart.group && o.h > 70 && o.w > 60 ? 20 : 0;
        const m = chart.group ? 1.5 : 0;
        const inner = squarify(
          part.map((r) => r[chart.value] as number),
          { x: o.x + m, y: o.y + m + head, w: o.w - 2 * m, h: o.h - 2 * m - head },
        );
        return (
          <g key={g}>
            {head > 0 && (
              <>
                <rect
                  x={o.x + m}
                  y={o.y + m}
                  width={o.w - 2 * m}
                  height={o.h - 2 * m}
                  fill={tint(ink(g), 22)}
                />
                <text className="fx-in" x={o.x + 8} y={o.y + 16} style={{ fill: '#141a33' }}>
                  {clip(groups.names[g], fits(o.w - 14))}
                </text>
              </>
            )}
            {part.map((r, i) => {
              const b = inner[i];
              const v = r[chart.value] as number;
              const c = chart.group ? ink(g) : ink(ranked.indexOf(r));
              const name = say(columns, chart.label, r);
              const text = `${chart.group ? `${groups.names[g]}, ` : ''}${name}: ${formatValue(s, v)} (${formatNumber((v / total) * 100, { decimals: 1 })}%)`;
              const n = fits(b.w - 12);
              return (
                <g key={i} {...pick.mark(text)}>
                  <rect
                    x={b.x}
                    y={b.y}
                    width={b.w}
                    height={b.h}
                    fill={c}
                    stroke="#fff"
                    strokeWidth={1.5}
                  >
                    <title>{text}</title>
                  </rect>
                  {n >= 3 && b.h >= 22 && (
                    <text className="fx-in" x={b.x + 7} y={b.y + 17} style={{ fill: onInk(c) }}>
                      {clip(name, n)}
                    </text>
                  )}
                  {n >= 3 && b.h >= 40 && (
                    <text
                      className="fx-in"
                      x={b.x + 7}
                      y={b.y + 33}
                      style={{ fill: onInk(c), fontWeight: 400 }}
                    >
                      {clip(short(v, s), n)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </Figure>
  );
}

function Plan({ chart, columns, rows, values, width: W }: P<Layout>) {
  const pick = usePick();
  const around = useAround();
  const [held, hold] = useState<Rect | null>(null);
  const s = columns[chart.width];
  const table = chart.drag && around.update ? around.form?.[chart.drag]?.columns : undefined;
  const live = (
    table && Array.isArray(around.live?.[chart.drag!]) ? around.live![chart.drag!] : []
  ) as Row[];
  const keys = [chart.x, chart.y, chart.width, chart.height];
  const items = rows.flatMap((r, i) => {
    const v = keys.map((k) => num(r[k]));
    if (v.some((n) => n === null)) return [];
    const src = live[i];
    const movable = !!src && num(src[chart.x]) !== null && num(src[chart.y]) !== null;
    const sizable =
      movable &&
      !!chart.resize &&
      num(src[chart.width]) !== null &&
      num(src[chart.height]) !== null;
    const [x, y, w, h] = v as number[];
    return [
      {
        r,
        i,
        movable,
        sizable,
        x: movable ? (src[chart.x] as number) : x,
        y: movable ? (src[chart.y] as number) : y,
        w: Math.abs(sizable ? (src[chart.width] as number) : w),
        h: Math.abs(sizable ? (src[chart.height] as number) : h),
        panel: say(columns, chart.panel, r),
        cut: !!chart.cut && r[chart.cut] === true,
      },
    ];
  });
  if (!items.length) return nothing;
  const bound = (b: number | string | undefined) => num(typeof b === 'string' ? values[b] : b);
  const [bw, bh] = [bound(chart.bounds?.[0]), bound(chart.bounds?.[1])];
  const fixed = !!bw && !!bh && bw > 0 && bh > 0;
  let area: Rect;
  if (fixed) area = { x: 0, y: 0, w: bw, h: bh };
  else if (held) area = held;
  else {
    const x0 = Math.min(0, ...items.map((t) => t.x));
    const y0 = Math.min(0, ...items.map((t) => t.y));
    const x1 = Math.max(...items.map((t) => t.x + t.w));
    const y1 = Math.max(...items.map((t) => t.y + t.h));
    // Room to move things outward when nothing bounds them.
    const spare = table ? 1.25 : 1;
    area = { x: x0, y: y0, w: (x1 - x0 || 1) * spare, h: (y1 - y0 || 1) * spare };
  }
  const panels = [...new Set(items.map((t) => t.panel))];
  const shown = panels.slice(0, 12);
  const groups = groupsOf(columns, rows, chart.group);
  const across = shown.length > 1 && W >= 560 ? 2 : 1;
  const pw = (W - (across - 1) * 16) / across;
  const pad = table ? 10 : 1;
  const k = Math.min((pw - 2 * pad) / area.w, (shown.length > 1 ? 320 : 480) / area.h);
  const [dw, dh] = [area.w * k, area.h * k];
  const [fw, fh] = [dw + 2 * pad, dh + 2 * pad];
  const frame = frameOf(
    fw,
    fh,
    [pad, pad, pad + dw, pad + dh],
    (v) => pad + (v - area.x) * k,
    (v) => pad + (v - area.y) * k,
    (p) => area.x + (p - pad) / k,
    (p) => area.y + (p - pad) / k,
  );
  const step = chart.step ?? stepFor(Math.max(area.w, area.h), table?.[chart.x]);
  const put = (i: number, c: Row) =>
    around.update!({ [chart.drag!]: live.map((o, m) => (m === i ? { ...o, ...c } : o)) as Value });
  const drag = (on: boolean) => hold(on ? area : null);
  const lim = (c: string, lo: number, hi: number): [number, number] => {
    const a = Math.max(lo, table![c].min ?? -Infinity);
    return [a, Math.max(a, Math.min(hi, table![c].max ?? Infinity))];
  };
  return (
    <figure className="fx-chart" data-view="layout">
      <div
        className="fx-panels"
        style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}
      >
        {shown.map((name) => (
          <div key={name}>
            {chart.panel && <div className="fx-label">{name}</div>}
            <svg
              viewBox={`0 0 ${fw} ${fh}`}
              style={{ width: fw, maxWidth: '100%' }}
              role={table ? 'group' : 'img'}
              aria-label={[chart.title ?? 'Layout', name].filter(Boolean).join(', ')}
            >
              <rect
                x={pad}
                y={pad}
                width={dw}
                height={dh}
                fill={fixed ? '#f6f3ea' : 'none'}
                stroke={fixed ? '#3a4260' : table ? '#b9b7ad' : 'none'}
                strokeDasharray={fixed ? undefined : '4 4'}
                strokeWidth={1.5}
              />
              <FrameProvider value={frame}>
                {items
                  .filter((t) => t.panel === name)
                  .map((t) => {
                    const [w, h] = [t.w * k, t.h * k];
                    const c = groups.ink(t.r);
                    const title = say(columns, chart.label, t.r);
                    const size = `${short(t.w, s)} × ${short(t.h, s)}`;
                    const full = `${formatValue(s, t.w)} × ${formatValue(columns[chart.height], t.h)}`;
                    const text = `${title ? `${title}: ` : ''}${full}`;
                    const n = fits(w - 8);
                    const shape = (
                      <>
                        <rect
                          width={w}
                          height={h}
                          fill={t.cut ? '#fff' : tint(c, 24)}
                          stroke={t.cut ? '#5c6480' : c}
                          strokeWidth={w > 6 && h > 6 ? 1.5 : 0.75}
                          strokeDasharray={t.cut ? '5 4' : undefined}
                        />
                        {n >= 2 && h >= 18 && (
                          <text
                            className="fx-in"
                            x={w / 2}
                            y={h / 2 + (title && h >= 36 ? -3 : 4)}
                            textAnchor="middle"
                            style={{ fill: '#141a33' }}
                          >
                            {title ? clip(title, n) : size.length <= n ? size : ''}
                          </text>
                        )}
                        {title && h >= 36 && size.length <= n && (
                          <text
                            className="fx-in"
                            x={w / 2}
                            y={h / 2 + 13}
                            textAnchor="middle"
                            style={{ fill: '#3a4260', fontWeight: 400 }}
                          >
                            {size}
                          </text>
                        )}
                      </>
                    );
                    if (!t.movable)
                      return (
                        <g
                          key={t.i}
                          transform={`translate(${frame.x(t.x)} ${frame.y(t.y)})`}
                          {...pick.mark(text)}
                        >
                          <title>{text}</title>
                          {shape}
                        </g>
                      );
                    const who = title || `Row ${t.i + 1}`;
                    const [right, bottom] = [area.x + area.w, area.y + area.h];
                    return (
                      <g key={t.i}>
                        <Handle
                          x={t.x}
                          y={t.y}
                          label={`Move ${who}`}
                          text={`${formatValue(columns[chart.x], t.x)}, ${formatValue(columns[chart.y], t.y)}`}
                          step={step}
                          xRange={lim(chart.x, area.x, right - t.w)}
                          yRange={lim(chart.y, area.y, bottom - t.h)}
                          onDrag={drag}
                          onMove={(x, y) => put(t.i, { [chart.x]: x, [chart.y]: y })}
                          shape
                        >
                          {shape}
                        </Handle>
                        {t.sizable && (
                          <Handle
                            x={t.x + t.w}
                            y={t.y + t.h}
                            label={`Resize ${who}`}
                            text={full}
                            step={step}
                            xRange={
                              lim(chart.width, step, right - t.x).map((v) => v + t.x) as [
                                number,
                                number,
                              ]
                            }
                            yRange={
                              lim(chart.height, step, bottom - t.y).map((v) => v + t.y) as [
                                number,
                                number,
                              ]
                            }
                            onDrag={drag}
                            onMove={(x, y) =>
                              put(t.i, {
                                [chart.width]: Number((x - t.x).toPrecision(10)),
                                [chart.height]: Number((y - t.y).toPrecision(10)),
                              })
                            }
                          >
                            <rect
                              x={-6}
                              y={-6}
                              width={12}
                              height={12}
                              rx={2}
                              fill="#fff"
                              stroke={c}
                              strokeWidth={3}
                            />
                          </Handle>
                        )}
                      </g>
                    );
                  })}
              </FrameProvider>
            </svg>
          </div>
        ))}
      </div>
      {!table && pick.line}
      <figcaption>
        <Legend names={groups.names} />
        {panels.length > 12 && <span>Showing 12 of {panels.length}</span>}
        {table && <span>Drag a shape, or select it and use the arrow keys.</span>}
        {fixed && (
          <span className="fx-axis">
            {formatValue(s, bw)} × {formatValue(columns[chart.height], bh)}
          </span>
        )}
        {!fixed && s.unit && <span className="fx-axis">Sizes in {s.unit}</span>}
      </figcaption>
    </figure>
  );
}

function Boxes({ chart, columns, rows, values, width: W }: P<BoxPlot>) {
  const pick = usePick();
  const s = columns[chart.median];
  const list = rows.slice(0, 40).flatMap((r) => {
    const v = [chart.low, chart.q1, chart.median, chart.q3, chart.high].map((k) => num(r[k]));
    if (v.some((n) => n === null)) return [];
    const out = chart.outliers
      ? String(r[chart.outliers] ?? '')
          .split(/[,;\s]+/)
          .filter(Boolean)
          .map(Number)
          .filter(Number.isFinite)
          .slice(0, 100)
      : [];
    return [{ name: say(columns, chart.x, r), v: v as number[], out }];
  });
  if (!list.length) return nothing;
  const rules = linesOf(chart.lines, values).filter((l) => l.across);
  const H = W < 420 ? 260 : 300;
  const a = axis([...list.flatMap((b) => [...b.v, ...b.out]), ...rules.map((l) => l.v)], s, H, W, {
    scale: chart.scale ?? 'fit',
  });
  const { band, x, labels } = slots(
    list.map((b) => b.name),
    a.L,
    a.R,
    H,
  );
  const w = Math.min(64, band * 0.6);
  const rule = (top: boolean) =>
    rules.map((l, i) => (
      <Rule key={i} across at={a.y(l.v)} box={[a.L, a.T, a.R, a.B]} label={l.label} top={top} />
    ));
  const f = (v: number) => formatValue(s, v);
  return (
    <Figure
      kind="box"
      name={chart.title ?? `Box plot of ${s.label}`}
      w={W}
      h={H}
      after={pick.line}
      foot={s.unit ? <span className="fx-axis">Values in {s.unit}</span> : undefined}
    >
      {a.grid}
      {labels}
      {rule(false)}
      {list.map((b, i) => {
        const [lo, q1, m, q3, hi] = b.v.map(a.y);
        const c = x(i);
        const text = `${b.name}: median ${f(b.v[2])}, middle half ${f(b.v[1])} to ${f(b.v[3])}, range ${f(b.v[0])} to ${f(b.v[4])}${b.out.length ? `, ${b.out.length} outlier${b.out.length > 1 ? 's' : ''}` : ''}`;
        return (
          <g key={i} {...pick.mark(text)} stroke={ink(0)} strokeWidth={1.75}>
            <title>{text}</title>
            <path
              d={`M${c} ${lo}V${q1}M${c} ${q3}V${hi}M${c - w / 4} ${lo}h${w / 2}M${c - w / 4} ${hi}h${w / 2}`}
            />
            <rect
              x={c - w / 2}
              y={q3}
              width={w}
              height={Math.max(1, q1 - q3)}
              fill={tint(ink(0), 18)}
            />
            <line x1={c - w / 2} x2={c + w / 2} y1={m} y2={m} strokeWidth={3} stroke="#141a33" />
            {b.out.map((o, j) => (
              <circle key={j} cx={c} cy={a.y(o)} r={3.5} fill="#fff" stroke={ink(1)} />
            ))}
          </g>
        );
      })}
      {rule(true)}
    </Figure>
  );
}

/** Shapes and label spots for Venn diagrams, in a 400 by 300 box. Spots go by set bitmask. */
const VENN: Record<
  number,
  { shapes: number[][]; spots: Record<number, [number, number]>; names: [number, number][] }
> = {
  2: {
    shapes: [
      [150, 155, 100, 100, 0],
      [250, 155, 100, 100, 0],
    ],
    spots: { 1: [110, 155], 2: [290, 155], 3: [200, 155] },
    names: [
      [120, 38],
      [280, 38],
    ],
  },
  3: {
    shapes: [
      [155, 120, 85, 85, 0],
      [245, 120, 85, 85, 0],
      [200, 195, 85, 85, 0],
    ],
    spots: {
      1: [122, 100],
      2: [278, 100],
      4: [200, 236],
      3: [200, 88],
      5: [150, 176],
      6: [250, 176],
      7: [200, 146],
    },
    names: [
      [90, 28],
      [310, 28],
      [200, 298],
    ],
  },
  4: {
    shapes: [
      [150, 194, 120, 70, 45],
      [190, 154, 120, 70, 45],
      [210, 154, 120, 70, -45],
      [250, 194, 120, 70, -45],
    ],
    spots: {
      1: [84, 172],
      2: [144, 80],
      3: [116, 120],
      4: [256, 80],
      5: [134, 222],
      6: [200, 108],
      7: [160, 148],
      8: [316, 172],
      9: [200, 268],
      10: [266, 222],
      11: [236, 240],
      12: [284, 120],
      13: [164, 240],
      14: [240, 148],
      15: [200, 204],
    },
    names: [
      [62, 112],
      [128, 40],
      [272, 40],
      [338, 112],
    ],
  },
};

function Sets({ chart, columns, rows, width: W }: P<Venn>) {
  const pick = usePick();
  const s = columns[chart.value];
  const g = VENN[chart.sets.length];
  if (!g) return nothing;
  const names = chart.sets.map((k) => columns[k].label);
  const got = new Map<number, number>();
  for (const r of rows) {
    const v = num(r[chart.value]);
    if (v === null) continue;
    const m = chart.sets.reduce((t, k, i) => t | (r[k] === true ? 1 << i : 0), 0);
    got.set(m, (got.get(m) ?? 0) + v);
  }
  const inks = [ink(0), ink(1), ink(2), ink(5)];
  const outside = got.get(0);
  return (
    <div className="fx-venn" style={{ maxWidth: Math.min(W, 520) }}>
      <Figure
        kind="venn"
        name={chart.title ?? `Overlaps of ${names.join(', ')}`}
        w={400}
        h={310}
        after={pick.line}
        foot={outside !== undefined ? <span>In none: {formatValue(s, outside)}</span> : undefined}
      >
        {g.shapes.map(([cx, cy, rx, ry, rot], i) => (
          <ellipse
            key={i}
            cx={cx}
            cy={cy}
            rx={rx}
            ry={ry}
            transform={`rotate(${rot} ${cx} ${cy})`}
            fill={inks[i]}
            fillOpacity={0.16}
            stroke={inks[i]}
            strokeWidth={2}
          />
        ))}
        {names.map((n, i) => (
          <text
            key={i}
            className="fx-strong"
            x={g.names[i][0]}
            y={g.names[i][1]}
            textAnchor="middle"
          >
            {clip(n, chart.sets.length === 4 ? 14 : 20)}
          </text>
        ))}
        {Object.entries(g.spots).map(([m, [x, y]]) => {
          const v = got.get(Number(m)) ?? 0;
          const inside = names.filter((_, i) => Number(m) & (1 << i));
          const text = `${inside.length === 1 ? `Only ${inside[0]}` : inside.join(' and ')}: ${formatValue(s, v)}`;
          return (
            <g key={m} {...pick.mark(text)}>
              <title>{text}</title>
              <circle cx={x} cy={y} r={16} fill="transparent" />
              <text
                className="fx-strong"
                x={x}
                y={y + 5}
                textAnchor="middle"
                style={{ fontSize: chart.sets.length === 4 ? 12.5 : 14 }}
              >
                {short(v, s)}
              </text>
            </g>
          );
        })}
      </Figure>
    </div>
  );
}

function Branches({ chart, columns, rows, width: W }: P<Tree>) {
  const list = rows.slice(0, 200);
  const index = new Map<Value, number>();
  list.forEach((r, i) => {
    if (!index.has(r[chart.label])) index.set(r[chart.label], i);
  });
  const nodes = treeLayout(
    list.map((r) => {
      const p = r[chart.parent];
      return p === null || p === '' ? -1 : (index.get(p) ?? -1);
    }),
  );
  if (!nodes.length) return nothing;
  const groups = groupsOf(columns, rows, chart.group);
  const chosen = (i: number) => !!chart.chosen && list[i][chart.chosen] === true;
  const color = (i: number) => (chart.group ? groups.ink(list[i]) : ink(0));
  const text = (i: number, k?: string) => say(columns, k, list[i]);
  const depth = Math.max(...nodes.map((n) => n.depth)) + 1;
  const leaves = Math.max(...nodes.map((n) => n.across)) + 1;
  const foot =
    chart.group || rows.length > 200 ? (
      <>
        <Legend names={groups.names} />
        {rows.length > 200 && <span>Showing 200 of {rows.length} nodes</span>}
      </>
    ) : undefined;
  const name = chart.title ?? `Tree of ${columns[chart.label].label}`;

  // Too wide to draw side by side: an indented outline.
  if (depth * (chart.edge ? 190 : 150) > W || leaves > 40)
    return (
      <figure className="fx-chart" data-view="tree" aria-label={name}>
        <ul className="fx-outline">
          {nodes.map((n) => (
            <li
              key={n.index}
              style={{ marginLeft: Math.min(n.depth, 8) * 16 }}
              data-chosen={chosen(n.index) || undefined}
            >
              {text(n.index, chart.edge) && (
                <span className="fx-muted">{text(n.index, chart.edge)}</span>
              )}
              <div style={{ borderColor: color(n.index) }}>
                <b>{text(n.index, chart.label)}</b>
                {text(n.index, chart.value) && <span>{text(n.index, chart.value)}</span>}
              </div>
            </li>
          ))}
        </ul>
        {foot && <figcaption>{foot}</figcaption>}
      </figure>
    );

  const colW = W / depth;
  const gap = chart.edge ? Math.min(90, colW * 0.4) : Math.min(48, colW * 0.25);
  const bw = Math.min(200, colW - gap);
  const bh = chart.value ? 44 : 30;
  const rowH = bh + 12;
  const H = leaves * rowH;
  const at = new Map(
    nodes.map((n) => [n.index, { x: n.depth * colW + 2, y: n.across * rowH + rowH / 2 }]),
  );
  const chars = fits(bw - 16);
  return (
    <Figure kind="tree" name={name} w={W} h={H} foot={foot}>
      {nodes
        .filter((n) => n.parent >= 0)
        .sort((a, b) => Number(chosen(a.index)) - Number(chosen(b.index)))
        .map((n) => {
          const [a, b] = [at.get(n.parent)!, at.get(n.index)!];
          const x0 = a.x + bw;
          const m = x0 + Math.min(24, (b.x - x0) / 2);
          const on = chosen(n.index) && chosen(n.parent);
          const e = text(n.index, chart.edge);
          return (
            <g key={n.index}>
              <path
                d={`M${x0} ${a.y}H${m}V${b.y}H${b.x}`}
                fill="none"
                stroke={on ? ink(0) : '#b9b7ad'}
                strokeWidth={on ? 3 : 1.5}
              />
              {e && (
                <text className="fx-halo" x={b.x - 6} y={b.y - 6} textAnchor="end">
                  {clip(e, Math.max(4, fits(b.x - m)))}
                </text>
              )}
            </g>
          );
        })}
      {nodes.map((n) => {
        const { x, y } = at.get(n.index)!;
        const [t, v] = [text(n.index, chart.label), text(n.index, chart.value)];
        const on = chosen(n.index);
        return (
          <g key={n.index} transform={`translate(${x} ${y - bh / 2})`}>
            <title>{[text(n.index, chart.edge), t, v].filter(Boolean).join(': ')}</title>
            <rect
              width={bw}
              height={bh}
              rx={6}
              fill={tint(color(n.index), on ? 26 : 10)}
              stroke={color(n.index)}
              strokeWidth={on ? 3 : 1.25}
            />
            <text className="fx-in fx-strong" x={9} y={chart.value ? 18 : 19}>
              {clip(t, chars)}
            </text>
            {v && (
              <text className="fx-in" x={9} y={35} style={{ fill: '#3a4260', fontWeight: 400 }}>
                {clip(v, chars)}
              </text>
            )}
          </g>
        );
      })}
    </Figure>
  );
}
