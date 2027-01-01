import {
  AXIS,
  bounded,
  clip,
  decades,
  fit,
  HALO,
  headroom,
  ink,
  legend,
  line,
  MUTED,
  n,
  short,
  svg,
  text,
  tickLabels,
  ticks,
  tipped,
  widthOf,
} from '../_shared/w3-charts-svg';
import { type Plot, piles, xText } from './model';

const RULE = '#3a4260';
type Pt = [number, number];

const path = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${n(p[0])} ${n(p[1])}`).join('');
const corners = (pts: Pt[], stepped: boolean): Pt[] =>
  stepped ? pts.flatMap((p, i) => (i ? [[p[0], pts[i - 1][1]] as Pt, p] : [p])) : pts;
const lo = (a: number[]) => a.reduce((m, v) => Math.min(v, m), Infinity);
const hi = (a: number[]) => a.reduce((m, v) => Math.max(v, m), -Infinity);

/** A label on one or two lines that fit, or null. */
function wrap(t: string, px: number): string[] | null {
  if (widthOf(t) <= px) return [t];
  const words = t.split(' ');
  for (let k = words.length - 1; k > 0; k--) {
    const two = [words.slice(0, k).join(' '), words.slice(k).join(' ')];
    if (two.every((l) => widthOf(l) <= px)) return two;
  }
  return null;
}

/** The chart as a standalone SVG. */
export function draw(p: Plot, title: string | null): string {
  const W = 800;
  const count = p.xs.length;
  const bars = p.kind === 'bar';
  const dots = p.kind === 'scatter';
  const log = p.scale === 'log';
  const pile = p.stacked ? piles(p.ys) : null;
  const all: number[] = [];
  if (pile) for (const s of pile) for (const [, b] of s) all.push(b);
  else for (const s of p.ys) for (const v of s) if (v !== null) all.push(v);
  const marks = all.length;
  if (p.target !== null) all.push(p.target);
  let [t0, t1] = [0, 0];
  const fitted = (x: number) => p.trend![1] + p.trend![0] * x;
  if (p.trend) {
    [t0, t1] = [lo(p.xs as number[]), hi(p.xs as number[])];
    for (const x of [t0, t1]) if (!log || fitted(x) > 0) all.push(fitted(x));
  }
  const [min, max] = [lo(all), hi(all)];
  const ys = log
    ? decades(min, max)
    : p.scale === 'fit' || dots
      ? ticks(min, max)
      : ticks(Math.min(0, min), Math.max(0, max));
  const yLabels = tickLabels(ys);
  const L = 28 + Math.max(...yLabels.map((t) => widthOf(t)));
  const R = W - 28;
  const head = headroom(title);
  const key = legend(
    [
      ...p.names.map((s, j): [string, string] => [s, ink(j)]),
      ...(p.trend ? [['Trend', RULE] as [string, string]] : []),
    ],
    16,
    head + 26,
    W - 32,
  );
  const T = head + key.height + 30;
  const B = T + 340;
  const at = log ? Math.log10 : (v: number) => v;
  const [a, b] = [at(ys[0]), at(ys[ys.length - 1])];
  const y = (v: number) => B - ((at(v) - a) / (b - a)) * (B - T);

  const numeric = !bars && typeof p.xs[0] === 'number' && (count > 1 || dots);
  const along = p.logX ? Math.log10 : (v: number) => v;
  let [x0, x1] = numeric ? [lo(p.xs as number[]), hi(p.xs as number[])] : [0, 1];
  let xt: number[] = [];
  if (dots) {
    xt = p.logX ? decades(x0, x1) : ticks(x0, x1, 6);
    [x0, x1] = [xt[0], xt[xt.length - 1]];
  }
  const band = (R - L) / count;
  const px = (v: number) => L + ((along(v) - along(x0)) / (along(x1) - along(x0))) * (R - L);
  const x = (i: number) =>
    bars
      ? L + band * (i + 0.5)
      : numeric && x1 !== x0
        ? px(p.xs[i] as number)
        : L + (count === 1 ? 0.5 : i / (count - 1)) * (R - L);

  const back: string[] = [];
  const front: string[] = [];
  ys.forEach((t, i) => {
    back.push(line(L, y(t), R, y(t), t === 0 ? AXIS : undefined));
    back.push(text(L - 8, y(t) + 4, yLabels[i], { anchor: 'end', fill: MUTED }));
  });

  let foot = B + 30;
  const muted = { fill: MUTED };
  if (dots) {
    const xl = tickLabels(xt, p.axis === 'year');
    xt.forEach((t, i) => {
      back.push(line(px(t), T, px(t), B));
      back.push(text(px(t), B + 18, xl[i], { ...muted, anchor: 'middle' }));
    });
  } else {
    const labels = p.xs.map((v) => clip(xText(v, p.axis), 22));
    const widest = hi(labels.map((t) => widthOf(t)));
    const tight = bars && count <= 40 && widest > band - 6;
    const wrapped = tight ? labels.map((t) => wrap(t, band - 6)) : [];
    if (tight && wrapped.every((w) => w)) {
      foot = B + 44;
      wrapped.forEach((w, i) => {
        w!.forEach((t, k) => {
          back.push(text(x(i), B + 18 + 15 * k, t, { ...muted, anchor: 'middle' }));
        });
      });
    } else if (tight) {
      foot = B + 22 + widest * 0.65;
      labels.forEach((t, i) => {
        back.push(
          text(0, 4, t, {
            ...muted,
            anchor: 'end',
            extra: `transform="translate(${n(x(i) + 4)} ${B + 12}) rotate(-40)"`,
          }),
        );
      });
    } else {
      const every = Math.max(1, Math.ceil((widest + 14) / band));
      const spot = (i: number) => {
        const w = widthOf(labels[i]);
        return { w, c: Math.min(W - 6 - w / 2, Math.max(6 + w / 2, x(i))) };
      };
      const end = spot(count - 1);
      const keepEnd = !bars && count > 1;
      let edge = -Infinity;
      labels.forEach((t, i) => {
        const last = keepEnd && i === count - 1;
        if (i % every && !last) return;
        const { w, c } = spot(i);
        if (c - w / 2 < edge) return;
        if (keepEnd && i > 0 && !last && c + w / 2 + 10 > end.c - end.w / 2) return;
        edge = c + w / 2 + 10;
        back.push(text(c, B + 18, t, { ...muted, anchor: 'middle' }));
      });
    }
  }
  back.push(text((L + R) / 2, foot + 10, fit(p.xName, R - L), { anchor: 'middle', bold: true }));

  if (p.target !== null) {
    const ty = y(p.target);
    front.push(line(L, ty, R, ty, RULE, 'stroke-width="1.5" stroke-dasharray="6 4"'));
    front.push(
      text(R - 4, ty - T < 16 ? ty + 15 : ty - 6, `Target ${short(p.target)}`, {
        anchor: 'end',
        fill: RULE,
        extra: HALO,
      }),
    );
  }

  const say = (i: number, j: number) =>
    `${p.labels?.[i] ? `${p.labels[i]}, ` : ''}${xText(p.xs[i], p.axis)}, ${p.names[j]}: ${short(p.ys[j][i]!)}`;
  const dense = marks > 300;

  return bounded((tip) => {
    const body: string[] = [];
    if (dots && p.trend) {
      const idx = p.xs.map((_, i) => i).sort((u, v) => (p.xs[u] as number) - (p.xs[v] as number));
      const pts = (log || p.logX ? idx : [idx[0], idx[idx.length - 1]])
        .map((i) => p.xs[i] as number)
        .filter((v) => !log || fitted(v) > 0)
        .map((v): Pt => [px(v), y(fitted(v))]);
      body.push(`<path d="${path(pts)}" fill="none" stroke="${RULE}" stroke-width="2"/>`);
    }
    p.ys.forEach((s, j) => {
      const c = ink(j);
      const idx = s.map((_, i) => i).filter((i) => s[i] !== null);
      if (bars) {
        const k = pile ? 1 : p.ys.length;
        const w = Math.min(64, (band * 0.76) / k);
        const leftOf = (i: number) => x(i) - (w * k) / 2 + (pile ? 0 : j) * w;
        const span = (i: number) => {
          const [u, v] = pile ? pile[j][i] : [0, s[i]!];
          return [Math.min(y(u), y(v)), Math.max(0.5, Math.abs(y(v) - y(u)))];
        };
        if (dense) {
          const bw = n(Math.max(0.5, w));
          const d = idx.map((i) => {
            const [top, h] = span(i);
            return `M${n(leftOf(i))} ${n(top)}h${bw}v${n(h)}h-${bw}z`;
          });
          body.push(`<path d="${d.join('')}" fill="${c}"/>`);
          return;
        }
        body.push(`<g fill="${c}"${pile ? ' stroke="#ffffff" stroke-width="0.75"' : ''}>`);
        for (const i of idx) {
          const v = s[i]!;
          const [top, h] = span(i);
          const el = `<rect x="${n(leftOf(i))}" y="${n(top)}" width="${n(Math.max(0.5, w - (k > 1 ? 1 : 0)))}" height="${n(h)}"/>`;
          body.push(tipped(el, tip(say(i, j))));
          if (k === 1 && !pile && count <= 16) {
            const t = short(s[i]!);
            if (widthOf(t, 11) < band && (v >= 0 || y(v) + 14 < B))
              front.push(
                text(x(i), v >= 0 ? y(v) - 6 : y(v) + 14, t, { anchor: 'middle', size: 11 }),
              );
          }
        }
        body.push('</g>');
      } else if (dots) {
        const r = marks > 300 ? 3 : marks > 80 ? 4 : 5.5;
        if (dense) {
          const d = idx.map((i) => `M${n(x(i))} ${n(y(s[i]!))}h0`).join('');
          body.push(
            `<path d="${d}" stroke="${c}" stroke-width="${2 * r}" stroke-linecap="round" stroke-opacity="0.75"/>`,
          );
        } else {
          body.push(`<g fill="${c}" fill-opacity="0.8" stroke="#ffffff">`);
          for (const i of idx)
            body.push(
              tipped(`<circle cx="${n(x(i))}" cy="${n(y(s[i]!))}" r="${r}"/>`, tip(say(i, j))),
            );
          body.push('</g>');
        }
        if (p.labels && j === 0 && count <= 20)
          for (const i of idx) {
            const t = clip(p.labels[i], 16);
            const half = widthOf(t, 11) / 2 + 6;
            front.push(
              text(Math.min(W - half, Math.max(half, x(i))), y(s[i]!) - r - 5, t, {
                anchor: 'middle',
                size: 11,
                extra: HALO,
              }),
            );
          }
      } else if (p.kind === 'area') {
        const on = pile ? s.map((_, i) => i) : idx;
        const top = on.map((i): Pt => [x(i), y(pile ? pile[j][i][1] : s[i]!)]);
        const under = on.map((i): Pt => [x(i), y(pile ? pile[j][i][0] : 0)]).reverse();
        body.push(
          `<path d="${path([...top, ...under])}Z" fill="${c}" fill-opacity="${pile ? 0.55 : 0.22}"/>`,
        );
        body.push(
          `<path d="${path(top)}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/>`,
        );
      } else {
        let d = '';
        let run: Pt[] = [];
        const flush = () => {
          if (run.length === 1) d += `${path(run)}h0`;
          else if (run.length) d += path(corners(run, p.stepped));
          run = [];
        };
        s.forEach((v, i) => {
          if (v === null) flush();
          else run.push([x(i), y(v)]);
        });
        flush();
        body.push(
          `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"${j === 3 ? ' stroke-dasharray="5 4"' : ''}/>`,
        );
        if (marks <= 80) {
          body.push(`<g fill="${c}">`);
          for (const i of idx)
            body.push(
              tipped(`<circle cx="${n(x(i))}" cy="${n(y(s[i]!))}" r="3.5"/>`, tip(say(i, j))),
            );
          body.push('</g>');
        }
      }
    });
    return svg(
      W,
      Math.ceil(foot + 26),
      [...key.body, ...back, ...body, ...front],
      title,
      clip(`${p.names.join(', ')} by ${p.xName}`, 120),
    );
  });
}
