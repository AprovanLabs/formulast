import type { ViewProps } from 'formulast/ui';
import { EDGE, INK, Layout, MUTED, PAPER } from '../_shared/view';

type Row = { voice: string; hits: string };

function Ring({ hits }: { hits: string }) {
  const n = hits.length;
  const R = 100;
  const dot = Math.max(3, Math.min(11, (Math.PI * R) / n - 1.5));
  const pts = [...hits].map((h, i) => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2;
    return { on: h === 'x', x: 130 + R * Math.cos(a), y: 130 + R * Math.sin(a) };
  });
  const on = pts.filter((p) => p.on);
  return (
    <svg
      viewBox="0 0 260 260"
      role="img"
      aria-label={`Rhythm circle: ${hits}`}
      style={{ maxWidth: 280, margin: '0 auto' }}
    >
      <circle cx={130} cy={130} r={R} style={{ fill: 'none', stroke: EDGE }} />
      {on.length > 1 && (
        <polygon
          points={on.map((p) => `${p.x},${p.y}`).join(' ')}
          style={{ fill: 'none', stroke: MUTED, strokeWidth: 1.25 }}
        />
      )}
      {pts.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={dot}
          style={{ fill: p.on ? INK : PAPER, stroke: p.on ? INK : MUTED }}
        />
      ))}
      <text x={130} y={130 - R - dot - 4} textAnchor="middle">
        1
      </text>
    </svg>
  );
}

function Grid({ rows }: { rows: Row[] }) {
  const n = rows[0].hits.length;
  const W = 480;
  const left = 28;
  const cell = (W - left) / n;
  const h = Math.min(28, Math.max(14, cell));
  const gap = cell > 6 ? 2 : 0;
  return (
    <svg
      viewBox={`0 0 ${W} ${rows.length * (h + 8)}`}
      role="img"
      aria-label={rows.map((r) => `${r.voice}: ${r.hits}`).join('; ')}
    >
      {rows.map((r, j) => (
        <g key={j} transform={`translate(0 ${j * (h + 8)})`}>
          <text x={0} y={h / 2 + 4} style={{ fill: INK }}>
            {r.voice}
          </text>
          {[...r.hits].map((c, i) => (
            <rect
              key={i}
              x={left + i * cell}
              y={0}
              width={Math.max(0.5, cell - gap)}
              height={h}
              style={{ fill: c === 'x' ? INK : EDGE }}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

export default function View(props: ViewProps) {
  const rows: Row[] = props.outputs.rows;
  const poly = props.inputs.mode === 'poly';
  return (
    <Layout view={props} title={poly ? 'Shared grid' : 'Rhythm circle'} hide={poly ? [] : ['rows']}>
      <figure className="fx-chart">
        {poly ? <Grid rows={rows} /> : <Ring hits={rows[0].hits} />}
      </figure>
    </Layout>
  );
}
