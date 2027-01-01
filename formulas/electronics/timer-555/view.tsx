import { formatValue } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';

export default function View({ outputs: o, spec }: ViewProps) {
  const show = (k: string) => formatValue(spec.outputs[k], o[k]);
  const head = o.frequency === null ? 'high' : 'frequency';
  const rest = ['duty', 'high', 'low', 'period'].filter((k) => k !== head && o[k] !== null);
  const [L, W, top, bot] = [10, 380, 12, 62];
  let d = `M${L} ${bot}`;
  if (o.period === null) d += `H80V${top}H300V${bot}H${L + W}`;
  else {
    const cycle = W / 3;
    const on = Math.min(cycle - 2, Math.max(2, (cycle * o.high) / o.period));
    for (let i = 0; i < 3; i++) {
      const x = L + i * cycle;
      d += `H${x}V${top}H${x + on}V${bot}H${x + cycle}`;
    }
  }
  return (
    <>
      <Headline
        label={o.frequency === null ? 'Pulse length' : spec.outputs[head].label}
        value={<span data-output={head}>{show(head)}</span>}
      />
      <svg viewBox="0 0 400 74" role="img" aria-label="Output waveform" style={{ width: '100%' }}>
        <path d={d} fill="none" stroke="#18181b" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <Figures
        items={rest.map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{show(k)}</span>,
        }))}
      />
    </>
  );
}
