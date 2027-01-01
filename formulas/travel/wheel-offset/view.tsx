import { Section, type ViewProps } from 'formulast/ui';

type W = { wheel: string; backspace: number; frontspace: number };

export default function View({ outputs: o, standard }: ViewProps) {
  const rows = o.wheels as W[];
  const a = rows[0];
  const b = rows[rows.length - 1];
  const left = Math.max(a.backspace, b.backspace, 0);
  const right = Math.max(a.frontspace, b.frontspace, 0);
  const k = 340 / (left + right);
  const hub = 30 + left * k;
  const bar = (w: W, y: number, label: string, strong: boolean) => {
    const x = hub - w.backspace * k;
    const width = (w.backspace + w.frontspace) * k;
    const mid = Math.min(365, Math.max(35, x + width / 2));
    return (
      <g>
        <rect
          x={x}
          y={y}
          width={width}
          height={34}
          fill={strong ? 'var(--wash)' : 'none'}
          stroke={strong ? 'var(--ink)' : 'var(--muted)'}
          strokeWidth={strong ? 2 : 1}
          strokeDasharray={strong ? undefined : '5 3'}
        />
        <line
          x1={x + width / 2}
          x2={x + width / 2}
          y1={y}
          y2={y + 34}
          stroke="var(--muted)"
          strokeDasharray="2 3"
        />
        <text
          x={mid}
          y={y - 6}
          textAnchor="middle"
          fontSize={13}
          fill="var(--ink)"
          stroke="white"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {label}
        </text>
      </g>
    );
  };
  return (
    <>
      {standard}
      <Section title="Seen from the front">
        <svg
          viewBox="0 0 400 180"
          role="img"
          aria-label={`Current and new wheel drawn to scale. ${o.change}`}
          style={{ width: '100%', maxWidth: 520, display: 'block' }}
        >
          <text x={10} y={14} fontSize={12} fill="var(--muted)">
            ← Car side
          </text>
          <text x={390} y={14} textAnchor="end" fontSize={12} fill="var(--muted)">
            Fender side →
          </text>
          <line x1={hub} x2={hub} y1={24} y2={152} stroke="var(--ink)" />
          {bar(a, 44, 'Current', false)}
          {bar(b, 108, 'New', true)}
          <text
            x={Math.min(340, Math.max(60, hub))}
            y={170}
            textAnchor="middle"
            fontSize={13}
            fill="var(--ink)"
          >
            Mounting face
          </text>
        </svg>
      </Section>
    </>
  );
}
