import type { ViewProps } from 'formulast/ui';

export default function View({ outputs: o, standard }: ViewProps) {
  const slope = o.per12 / 12;
  const run = Math.min(260, 150 / Math.max(slope, 1e-9));
  const rise = run * slope;
  const [x, y] = [200 - run / 2, 170];
  const a = Math.atan(slope);
  const arc = Math.min(50, run * 0.6);
  return (
    <>
      {standard}
      <svg
        viewBox="0 0 400 200"
        role="img"
        aria-label={`Roof slope of ${o.angle.toFixed(1)} degrees`}
        style={{ width: '100%', maxWidth: 440 }}
      >
        <path
          d={`M${x} ${y}H${x + run}V${y - rise}Z`}
          fill="#f1f1f3"
          stroke="#18181b"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {slope > 0.02 && (
          <path
            d={`M${x + arc} ${y}A${arc} ${arc} 0 0 0 ${x + arc * Math.cos(a)} ${y - arc * Math.sin(a)}`}
            fill="none"
            stroke="#2563a8"
            strokeWidth="2"
          />
        )}
        <text x={x + run / 2} y={y + 20} textAnchor="middle" fontSize="13" fill="#6b6b74">
          Run 12
        </text>
        <text x={x + run + 8} y={y - rise / 2 + 4} fontSize="13" fill="#6b6b74">
          {Number(o.per12.toFixed(1))}
        </text>
      </svg>
    </>
  );
}
