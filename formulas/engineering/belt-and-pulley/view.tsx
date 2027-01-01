import type { ViewProps } from 'formulast/ui';

export default function View({ inputs: i, standard }: ViewProps) {
  const r1 = i.driver / 2;
  const r2 = i.driven / 2;
  const c = i.centers;
  const R = Math.max(r1, r2);
  const k = Math.min(360 / (c + r1 + r2), 160 / (2 * R));
  const [a, b, y] = [r1 * k, r2 * k, 95];
  const x1 = 200 - ((c + r1 + r2) * k) / 2 + a;
  const x2 = x1 + c * k;
  const crossed = i.layout === 'crossed';
  const beta = Math.asin((crossed ? r1 + r2 : r2 - r1) / c);
  const [s, co] = [Math.sin(beta), Math.cos(beta)];
  // Tangent points on the upper side of the driving pulley.
  const p1 = crossed ? [x1 + a * s, y - a * co] : [x1 - a * s, y - a * co];
  const p2 = crossed ? [x2 - b * s, y + b * co] : [x2 - b * s, y - b * co];
  const m = (p: number[]) => [p[0], 2 * y - p[1]];
  const [q1, q2] = [m(p1), m(p2)];
  const big1 = crossed || beta < 0 ? 1 : 0;
  const big2 = crossed || beta > 0 ? 1 : 0;
  const d = crossed
    ? `M${p1}L${p2}A${b} ${b} 0 1 0 ${q2}L${q1}A${a} ${a} 0 1 1 ${p1}Z`
    : `M${p1}L${p2}A${b} ${b} 0 ${big2} 1 ${q2}L${q1}A${a} ${a} 0 ${big1} 1 ${p1}Z`;
  return (
    <>
      {standard}
      <svg
        viewBox="0 0 400 190"
        role="img"
        aria-label="Pulleys and belt to scale"
        style={{ width: '100%' }}
      >
        <circle cx={x1} cy={y} r={a} fill="#e4e4e7" />
        <circle cx={x2} cy={y} r={b} fill="#e4e4e7" />
        <path d={d} fill="none" stroke="#18181b" strokeWidth="2.5" />
        <circle cx={x1} cy={y} r="3" fill="#18181b" />
        <circle cx={x2} cy={y} r="3" fill="#18181b" />
      </svg>
    </>
  );
}
