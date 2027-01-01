import { Section, Table, type ViewProps } from 'formulast/ui';
import { ACCENT, FILL, Figure, INK, Layout, MUTED, short, W, WARM } from '../_shared/view';

export default function View({ spec, outputs: o, inputs }: ViewProps) {
  const xs: number[] = inputs.values;
  const flagged = new Set(o.outliers.map((r: { position: number }) => r.position - 1));
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  // Keep far-off fences from squeezing the data.
  const pad = (hi - lo) * 0.25;
  const a = Math.max(Math.min(lo, o.lower), lo - pad);
  const b = Math.min(Math.max(hi, o.upper), hi + pad);
  const X = (v: number) => 24 + ((Math.max(a, Math.min(b, v)) - a) / (b - a)) * (W - 48);
  return (
    <Layout
      spec={spec}
      outputs={o}
      after={
        o.outliers.length > 0 && (
          <Section title="Outliers">
            <Table columns={spec.outputs.outliers.columns!} rows={o.outliers} />
          </Section>
        )
      }
    >
      <Figure label={`${xs.length} values on a number line, ${o.count} flagged`} height={110}>
        <rect
          x={X(o.lower)}
          y={10}
          width={X(o.upper) - X(o.lower)}
          height={70}
          fill={FILL}
          fillOpacity={0.6}
        />
        {[o.lower, o.upper].map(
          (v, i) =>
            v >= a &&
            v <= b && (
              <line
                key={i}
                x1={X(v)}
                x2={X(v)}
                y1={10}
                y2={80}
                stroke={ACCENT}
                strokeDasharray="4 3"
              />
            ),
        )}
        <line x1={24} x2={W - 24} y1={80} y2={80} stroke={MUTED} />
        {xs.map((v, i) => (
          <circle
            key={i}
            cx={X(v)}
            cy={22 + ((i * 7) % 11) * 4.6}
            r={flagged.has(i) ? 5 : 3.5}
            fill={flagged.has(i) ? WARM : INK}
            fillOpacity={flagged.has(i) ? 1 : 0.6}
          >
            <title>{v}</title>
          </circle>
        ))}
        <text x={X(lo)} y={100} textAnchor="middle">
          {short(lo)}
        </text>
        <text x={X(hi)} y={100} textAnchor="middle">
          {short(hi)}
        </text>
      </Figure>
    </Layout>
  );
}
