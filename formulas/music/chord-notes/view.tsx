import type { ViewProps } from 'formulast/ui';
import { mod, pc, readNote } from '../_shared/theory';
import { EDGE, INK, Layout, MUTED, PAPER } from '../_shared/view';

const BLACK = [1, 3, 6, 8, 10];
const WHITE_BEFORE = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];

export default function View(props: ViewProps) {
  const o = props.outputs;
  const rows: { tone: string; semitones: number }[] = o.tones;
  const root = pc(readNote(rows[0].tone)!);
  const lit = new Map<number, string>();
  for (const r of rows) lit.set(root + r.semitones, r.tone);
  let low = 0;
  if (o.bassNote) {
    const b = pc(readNote(o.bassNote)!);
    if (![...lit.keys()].some((k) => mod(k) === b)) {
      const k = root - mod(root - b);
      lit.set(k, o.bassNote);
      if (k < 0) low = -12;
    }
  }
  const high = Math.max(23, Math.ceil((Math.max(...lit.keys()) + 1) / 12) * 12 - 1);
  const keys: number[] = [];
  for (let k = low; k <= high; k++) keys.push(k);
  const W = 24;
  const H = 110;
  const width = ((high - low + 1) / 12) * 7 * W;
  const x = (k: number) => (Math.floor((k - low) / 12) * 7 + WHITE_BEFORE[mod(k)]) * W;
  return (
    <Layout view={props} title="On the keyboard">
      <figure className="fx-chart">
        <svg
          viewBox={`-1 -1 ${width + 2} ${H + 2}`}
          role="img"
          aria-label={`Keyboard with ${[...lit.values()].join(', ')} marked`}
          style={{ maxWidth: 520 }}
        >
          {keys
            .filter((k) => !BLACK.includes(mod(k)))
            .map((k) => (
              <g key={k}>
                <rect
                  x={x(k)}
                  y={0}
                  width={W}
                  height={H}
                  style={{ fill: lit.has(k) ? INK : PAPER, stroke: MUTED, strokeWidth: 0.75 }}
                />
                {lit.has(k) && (
                  <text
                    x={x(k) + W / 2}
                    y={H - 10}
                    textAnchor="middle"
                    style={{ fill: PAPER, fontSize: 10 }}
                  >
                    {lit.get(k)}
                  </text>
                )}
              </g>
            ))}
          {keys
            .filter((k) => BLACK.includes(mod(k)))
            .map((k) => (
              <g key={k}>
                <rect
                  x={x(k) - 8}
                  y={0}
                  width={16}
                  height={66}
                  style={{ fill: lit.has(k) ? INK : EDGE, stroke: MUTED, strokeWidth: 0.75 }}
                />
                {lit.has(k) && (
                  <text x={x(k)} y={58} textAnchor="middle" style={{ fill: PAPER, fontSize: 8.5 }}>
                    {lit.get(k)}
                  </text>
                )}
              </g>
            ))}
        </svg>
      </figure>
    </Layout>
  );
}
