import { formatValue } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';
import { TEXTURES, type Texture } from './texture';

type Pt = [number, number];
/** Outlines as [sand, clay] and where each label sits. */
const SHAPES: Record<Texture, { at: Pt; pts: Pt[] }> = {
  C: {
    at: [28, 60],
    pts: [
      [45, 40],
      [45, 55],
      [0, 100],
      [0, 60],
      [20, 40],
    ],
  },
  SiC: {
    at: [6, 47],
    pts: [
      [20, 40],
      [0, 60],
      [0, 40],
    ],
  },
  SC: {
    at: [51, 41],
    pts: [
      [65, 35],
      [45, 55],
      [45, 35],
    ],
  },
  CL: {
    at: [32, 33.5],
    pts: [
      [45, 27],
      [45, 40],
      [20, 40],
      [20, 27],
    ],
  },
  SiCL: {
    at: [10, 33.5],
    pts: [
      [20, 27],
      [20, 40],
      [0, 40],
      [0, 27],
    ],
  },
  SCL: {
    at: [60, 27],
    pts: [
      [80, 20],
      [65, 35],
      [45, 35],
      [45, 27],
      [52, 20],
    ],
  },
  L: {
    at: [41, 17],
    pts: [
      [52, 7],
      [52, 20],
      [45, 27],
      [23, 27],
      [43, 7],
    ],
  },
  SL: {
    at: [64, 10],
    pts: [
      [70, 0],
      [85, 15],
      [80, 20],
      [52, 20],
      [52, 7],
      [43, 7],
      [50, 0],
    ],
  },
  LS: {
    at: [81.5, 5],
    pts: [
      [85, 0],
      [90, 10],
      [85, 15],
      [70, 0],
    ],
  },
  S: {
    at: [92, 3],
    pts: [
      [100, 0],
      [90, 10],
      [85, 0],
    ],
  },
  SiL: {
    at: [22, 14],
    pts: [
      [50, 0],
      [23, 27],
      [0, 27],
      [0, 12],
      [8, 12],
      [20, 0],
    ],
  },
  Si: {
    at: [8, 5],
    pts: [
      [20, 0],
      [8, 12],
      [0, 12],
      [0, 0],
    ],
  },
};

const W = 400;
const H = (W * Math.sqrt(3)) / 2;
const X0 = 50;
const Y0 = 20;
const xy = ([sand, clay]: Pt): Pt => [
  X0 + ((100 - sand - clay / 2) / 100) * W,
  Y0 + H - (clay / 100) * H,
];
const path = (pts: Pt[]) =>
  pts
    .map((p) =>
      xy(p)
        .map((v) => v.toFixed(1))
        .join(','),
    )
    .join(' ');
const TICKS = [20, 40, 60, 80];
const accent = 'var(--brand, var(--ink))';

export default function View({ outputs: o, spec }: ViewProps) {
  const code = o.code as Texture;
  const [px, py] = xy([o.sandShare, o.clayShare]);
  const tick = { fontSize: 11, fill: 'var(--muted)' };
  const axis = { fontSize: 13, fill: 'var(--ink)', fontWeight: 600 };
  const [lx, ly] = xy([50, 50]);
  const [rx, ry] = xy([0, 50]);
  return (
    <>
      <Headline
        label="Texture class"
        value={<span data-output="texture">{o.texture}</span>}
        note={o.behavior}
      />
      <svg
        viewBox={`0 0 ${W + 100} ${H + 80}`}
        role="img"
        aria-label={`Soil texture triangle with the sample in ${o.texture}`}
        style={{ width: '100%', maxWidth: 520, display: 'block', margin: '0 auto' }}
      >
        {(Object.keys(SHAPES) as Texture[]).map((k) => (
          <polygon
            key={k}
            points={path(SHAPES[k].pts)}
            fill={k === code ? 'var(--brand-wash, var(--edge))' : 'var(--card, #fff)'}
            stroke="var(--muted)"
            strokeWidth={0.8}
            strokeLinejoin="round"
          >
            <title>{TEXTURES[k][0]}</title>
          </polygon>
        ))}
        <polygon
          points={path([
            [100, 0],
            [0, 100],
            [0, 0],
          ])}
          fill="none"
          stroke="var(--ink)"
          strokeWidth={1.2}
        />
        <polygon
          points={path(SHAPES[code].pts)}
          fill="none"
          stroke={accent}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {(Object.keys(SHAPES) as Texture[]).map((k) => {
          const [x, y] = xy(SHAPES[k].at);
          return (
            <text
              key={k}
              x={x}
              y={y + 4}
              textAnchor="middle"
              fontSize={k === 'S' || k === 'LS' ? 9 : 12}
              fontWeight={k === code ? 700 : 400}
              fill={k === code ? 'var(--ink)' : 'var(--muted)'}
            >
              {k}
            </text>
          );
        })}
        {TICKS.map((t) => {
          const [a, b] = xy([100 - t, t]);
          const [c, d] = xy([0, 100 - t]);
          const [e, g] = xy([t, 0]);
          return (
            <g key={t}>
              <text x={a - 6} y={b + 4} textAnchor="end" {...tick}>
                {t}
              </text>
              <text x={c + 6} y={d + 4} {...tick}>
                {t}
              </text>
              <text x={e} y={g + 16} textAnchor="middle" {...tick}>
                {t}
              </text>
            </g>
          );
        })}
        <text
          {...axis}
          textAnchor="middle"
          transform={`translate(${lx - 32} ${ly - 14}) rotate(-60)`}
        >
          Clay %
        </text>
        <text
          {...axis}
          textAnchor="middle"
          transform={`translate(${rx + 32} ${ry - 14}) rotate(60)`}
        >
          Silt %
        </text>
        <text {...axis} x={X0 + W / 2} y={Y0 + H + 40} textAnchor="middle">
          Sand %
        </text>
        <circle cx={px} cy={py} r={6} fill={accent} stroke="#fff" strokeWidth={2} />
      </svg>
      <Figures
        items={['group', 'sandShare', 'siltShare', 'clayShare', 'code'].map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>,
        }))}
      />
    </>
  );
}
