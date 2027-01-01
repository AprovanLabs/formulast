import { formatValue } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';

export default function View({ outputs: o, spec }: ViewProps) {
  const text = (k: string) => formatValue(spec.outputs[k], o[k]);
  const keys = Object.keys(spec.outputs).slice(1);
  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <Headline label="Distance" value={<span data-output="km">{text('km')}</span>} />
        {o.km > 0 && (
          <svg
            viewBox="-60 -60 120 120"
            width={120}
            height={120}
            role="img"
            aria-label={`Initial bearing ${text('initialBearing')}`}
          >
            <circle r={56} fill="none" stroke="#d0d0d5" />
            {['N', 'E', 'S', 'W'].map((c, i) => {
              const t = (i * Math.PI) / 2;
              return (
                <text
                  key={c}
                  x={Math.sin(t) * 45}
                  y={-Math.cos(t) * 45 + 4}
                  textAnchor="middle"
                  fontSize={11}
                  fill="#6b6b74"
                >
                  {c}
                </text>
              );
            })}
            <g transform={`rotate(${o.initialBearing})`}>
              <line y1={24} y2={-26} stroke="#18181b" strokeWidth={2.5} />
              <path d="M0 -36 L7 -22 L-7 -22 Z" fill="#18181b" />
            </g>
          </svg>
        )}
      </div>
      <Figures
        items={keys.map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{text(k)}</span>,
        }))}
      />
    </>
  );
}
