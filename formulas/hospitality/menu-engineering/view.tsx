import { formatNumber } from 'formulast';
import { Results, Section, Table, type ViewProps } from 'formulast/ui';

type Item = { dish: string; kind: string; mix: number; margin: number };

const INK = 'var(--ink)';
const ACCENT = 'var(--brand, #2563a8)';
const WARM = '#b4532a';
const MUTED = 'var(--muted)';
const COLOR: Record<string, string> = { Star: ACCENT, Plowhorse: INK, Puzzle: WARM, Dog: MUTED };

const short = (v: number) => formatNumber(Number(v.toPrecision(3)));
const dollars = (v: number) => {
  const a = Math.abs(v);
  const t = a >= 10 ? formatNumber(Math.round(a)) : short(a);
  return `${v < 0 ? '-' : ''}$${t}`;
};

export default function View({ spec, outputs }: ViewProps) {
  const items = outputs.items as Item[];
  const avg = outputs.average as number;
  const cut = outputs.threshold as number;
  const { items: table, ...single } = spec.outputs;

  const xMax = Math.max(cut * 1.25, ...items.map((d) => d.mix)) * 1.08;
  const ys = items.map((d) => d.margin);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const pad = Math.max((hi - lo) * 0.15, Math.abs(avg) * 0.1, 1);
  const y0 = lo >= 0 ? Math.max(0, lo - pad) : lo - pad;
  const y1 = hi + pad;
  const [L, R, T, B] = [48, 432, 24, 256];
  const X = (v: number) => L + (v / xMax) * (R - L);
  const Y = (v: number) => B - ((v - y0) / (y1 - y0)) * (B - T);
  const cx = X(cut);
  const cy = Y(avg);

  // Place labels only where they don't collide.
  const taken: [number, number, number, number][] = items.map((d) => [
    X(d.mix) - 5,
    Y(d.margin) - 5,
    X(d.mix) + 5,
    Y(d.margin) + 5,
  ]);
  const labels = items.map((d) => {
    const text = d.dish.length > 16 ? `${d.dish.slice(0, 15)}…` : d.dish;
    const w = text.length * 6.2;
    const x = X(d.mix);
    const y = Y(d.margin);
    for (const side of [1, -1]) {
      const left = side > 0 ? x + 8 : x - 8 - w;
      const box: [number, number, number, number] = [left, y - 7, left + w, y + 7];
      if (box[0] < L || box[2] > R) continue;
      if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]))
        continue;
      taken.push(box);
      return {
        text,
        x: side > 0 ? x + 8 : x - 8,
        y: y + 4,
        anchor: side > 0 ? ('start' as const) : ('end' as const),
      };
    }
    return null;
  });

  const corner = (kind: string, text: string, x: number, y: number, anchor: 'start' | 'end') => (
    <text x={x} y={y} textAnchor={anchor} style={{ fill: COLOR[kind], fontWeight: 600 }}>
      {text} ({items.filter((d) => d.kind === kind).length})
    </text>
  );

  return (
    <>
      <Results spec={{ ...spec, outputs: single }} outputs={outputs} />
      <Section title="Menu matrix">
        <figure className="fx-chart" style={{ maxWidth: 560 }}>
          <svg
            viewBox="0 0 440 296"
            role="img"
            aria-label="Scatter plot of menu mix against contribution margin"
          >
            <rect
              x={cx}
              y={T}
              width={R - cx}
              height={cy - T}
              style={{ fill: 'var(--brand-wash, #eef3f9)' }}
            />
            <rect
              x={L}
              y={T}
              width={R - L}
              height={B - T}
              fill="none"
              style={{ stroke: 'var(--edge)' }}
            />
            <line x1={cx} x2={cx} y1={T} y2={B} strokeDasharray="4 3" style={{ stroke: MUTED }} />
            <line x1={L} x2={R} y1={cy} y2={cy} strokeDasharray="4 3" style={{ stroke: MUTED }} />
            {corner('Puzzle', 'Puzzles', L, T - 8, 'start')}
            {corner('Star', 'Stars', R, T - 8, 'end')}
            {corner('Dog', 'Dogs', L, B + 34, 'start')}
            {corner('Plowhorse', 'Plowhorses', R, B + 34, 'end')}
            <text x={L - 6} y={cy + 4} textAnchor="end">
              {dollars(avg)}
            </text>
            {cy - T > 18 && (
              <text x={L - 6} y={T + 10} textAnchor="end">
                {dollars(y1)}
              </text>
            )}
            {B - cy > 18 && (
              <text x={L - 6} y={B} textAnchor="end">
                {dollars(y0)}
              </text>
            )}
            <text x={Math.min(Math.max(cx, L + 60), R - 60)} y={B + 16} textAnchor="middle">
              {`${short(cut)}% threshold`}
            </text>
            {items.map((d, i) => (
              <g key={i}>
                <circle cx={X(d.mix)} cy={Y(d.margin)} r={5} style={{ fill: COLOR[d.kind] }}>
                  <title>{`${d.dish}: ${d.kind}, ${short(d.mix)}% of items sold, ${dollars(d.margin)} margin`}</title>
                </circle>
                {labels[i] && (
                  <text
                    x={labels[i]!.x}
                    y={labels[i]!.y}
                    textAnchor={labels[i]!.anchor}
                    style={{
                      fill: INK,
                      fontSize: 11,
                      stroke: '#fff',
                      strokeWidth: 3,
                      paintOrder: 'stroke',
                    }}
                  >
                    {labels[i]!.text}
                  </text>
                )}
              </g>
            ))}
          </svg>
          <figcaption>
            Horizontal: share of items sold. Vertical: margin per dish. Dashed lines mark the
            thresholds.
          </figcaption>
        </figure>
      </Section>
      <Section title={table.label}>
        <Table columns={table.columns!} rows={items} />
      </Section>
    </>
  );
}
