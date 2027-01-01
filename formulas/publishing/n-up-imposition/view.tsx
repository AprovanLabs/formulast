import { formatValue } from 'formulast';
import { Headline, Note, Results, type ViewProps } from 'formulast/ui';
import { bestLayout, extent } from './layout';

export default function View({ inputs: i, outputs, spec }: ViewProps) {
  const W = i.sheetWidth - 2 * i.margin;
  const H = i.sheetHeight - 2 * i.margin - i.gripper;
  const l = bestLayout(
    W,
    H,
    i.pieceWidth + 2 * i.bleed,
    i.pieceHeight + 2 * i.bleed,
    i.gutter,
    i.orientation,
  );
  const e = extent(l, i.gutter);
  const k = Math.min(400 / i.sheetWidth, 320 / i.sheetHeight);
  const x0 = i.margin + (W - e.w) / 2;
  const y0 = i.margin + i.gripper + (H - e.h) / 2;
  // An empty list first keeps Results from promoting another output to a headline.
  const { perSheet, ...rest } = spec.outputs;
  const cells = [];
  if (l.count <= 600)
    for (const [n, b] of l.blocks.entries())
      for (let r = 0; r < b.rows; r++)
        for (let c = 0; c < b.cols; c++) {
          const x = x0 + b.x + c * (b.w + i.gutter);
          const y = y0 + b.y + r * (b.h + i.gutter);
          cells.push(
            <g key={`${n}-${r}-${c}`}>
              {i.bleed > 0 && (
                <rect
                  x={x * k}
                  y={y * k}
                  width={b.w * k}
                  height={b.h * k}
                  fill="var(--line)"
                  stroke="var(--edge)"
                  strokeWidth={0.5}
                />
              )}
              <rect
                x={(x + i.bleed) * k}
                y={(y + i.bleed) * k}
                width={(b.w - 2 * i.bleed) * k}
                height={(b.h - 2 * i.bleed) * k}
                fill={b.turned && l.blocks.length > 1 ? 'var(--edge)' : 'var(--wash)'}
                stroke="var(--ink)"
                strokeWidth={0.8}
              />
            </g>,
          );
        }
  return (
    <>
      <Headline
        label={perSheet.label}
        value={<span data-output="perSheet">{formatValue(perSheet, outputs.perSheet)}</span>}
      />
      {cells.length ? (
        <figure className="fx-chart">
          <svg
            viewBox={`-1 -1 ${i.sheetWidth * k + 2} ${i.sheetHeight * k + 2}`}
            role="img"
            aria-label={`Sheet layout: ${outputs.arrangement}`}
            style={{ maxWidth: i.sheetWidth * k + 2, margin: '0 auto' }}
          >
            <rect
              width={i.sheetWidth * k}
              height={i.sheetHeight * k}
              fill="none"
              stroke="var(--ink)"
            />
            <rect
              x={i.margin * k}
              y={(i.margin + i.gripper) * k}
              width={W * k}
              height={H * k}
              fill="none"
              stroke="var(--muted)"
              strokeDasharray="3 3"
              strokeWidth={0.6}
            />
            {cells}
          </svg>
          <figcaption style={{ justifyContent: 'center' }}>
            <span>
              {formatValue(spec.inputs.sheetWidth, i.sheetWidth)} ×{' '}
              {formatValue(spec.inputs.sheetHeight, i.sheetHeight)} sheet
              {i.bleed > 0 ? ', bleed shaded' : ''}
            </span>
          </figcaption>
        </figure>
      ) : (
        <Note>Too many pieces to draw.</Note>
      )}
      <Results
        spec={{ ...spec, outputs: { none: { kind: 'list', label: '', of: perSheet }, ...rest } }}
        outputs={{ ...outputs, none: [] }}
        inputs={i}
      />
    </>
  );
}
