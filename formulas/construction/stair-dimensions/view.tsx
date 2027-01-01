import type { ViewProps } from 'formulast/ui';

export default function View({ outputs: o, standard }: ViewProps) {
  const n: number = o.risers;
  const r: number = o.riserMm;
  const g: number = o.treadMm;
  const W = o.runMm + g;
  const H = n * r;
  const k = Math.min(340 / W, 200 / H);
  const x0 = 200 - (W * k) / 2;
  const y0 = 215;
  let d = `M${x0 - 15} ${y0}H${x0}`;
  for (let i = 0; i < n; i++) d += `v${-r * k}h${g * k}`;
  return (
    <>
      {standard}
      <svg
        viewBox="0 0 400 230"
        role="img"
        aria-label={`Side view of ${n} risers`}
        style={{ width: '100%' }}
      >
        <path d={`${d}V${y0}Z`} fill="#f1f1f3" />
        <path d={d} fill="none" stroke="#18181b" strokeWidth="2" strokeLinejoin="round" />
        <line
          x1={x0}
          y1={y0}
          x2={x0 + o.runMm * k}
          y2={y0 - o.treads * r * k}
          stroke="#2563a8"
          strokeDasharray="4 3"
        />
      </svg>
    </>
  );
}
