import type { ViewProps } from 'formulast/ui';

export default function View({ inputs: i, standard }: ViewProps) {
  const round = i.shape === 'circle' || i.shape === 'tube';
  const b = i.width;
  const h = round ? b : i.height;
  const k = 150 / Math.max(b, h);
  const [w, H, t] = [b * k, h * k, Math.max(1.5, (i.wall ?? 0) * k)];
  const [x, y] = [120 - w / 2, 95 - H / 2];
  const rect = (X: number, Y: number, W: number, D: number) => `M${X} ${Y}h${W}v${D}h${-W}Z`;
  const circ = (r: number) =>
    `M${120 - r} 95a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  let d = rect(x, y, w, H);
  if (i.shape === 'circle') d = circ(w / 2);
  if (i.shape === 'tube') d = circ(w / 2) + circ(Math.max(0, w / 2 - t));
  if (i.shape === 'box') d += rect(x + t, y + t, Math.max(0, w - 2 * t), Math.max(0, H - 2 * t));
  if (i.shape === 'ibeam') {
    const s = Math.max(1.5, i.web * k) / 2;
    d = `M${x} ${y}H${x + w}V${y + t}H${120 + s}V${y + H - t}H${x + w}V${y + H}H${x}V${y + H - t}H${120 - s}V${y + t}H${x}Z`;
  }
  return (
    <>
      {standard}
      <svg
        viewBox="0 0 240 190"
        role="img"
        aria-label="Cross-section to scale"
        style={{ width: '100%', maxWidth: 280 }}
      >
        <path d={d} fill="#d4d4d8" fillRule="evenodd" stroke="#18181b" strokeWidth="1.5" />
        <g stroke="#2563a8" strokeDasharray="4 3">
          <line x1="25" x2="215" y1="95" y2="95" />
          <line x1="120" x2="120" y1="8" y2="182" />
        </g>
        <text x="220" y="99" fontSize="12" fill="#2563a8">
          x
        </text>
        <text x="126" y="14" fontSize="12" fill="#2563a8">
          y
        </text>
      </svg>
    </>
  );
}
