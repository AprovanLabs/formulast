import { formatValue } from 'formulast';
import { Figures, Headline, Section, type ViewProps } from 'formulast/ui';

const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const working = (t: string) => mins(t) >= 9 * 60 && mins(t) < 17 * 60;
const MARKS: Record<string, string> = {
  'Next day': '+1',
  'Previous day': '−1',
  '2 days later': '+2',
  '2 days earlier': '−2',
};

export default function View({ inputs, outputs: o, spec, set }: ViewProps) {
  const rows = o.hours as { source: string; target: string; day: string }[];
  const src = (((mins(o.converted) - Math.round(o.difference * 60)) % 1440) + 1440) % 1440;
  const current = Math.floor(src / 60);
  const overlap = rows.filter((r) => working(r.source) && working(r.target)).length;
  return (
    <>
      <Headline
        label={`Time at ${inputs.to}`}
        value={<span data-output="converted">{o.converted}</span>}
        note={`${o.weekday}, ${formatValue(spec.outputs.convertedDate, o.convertedDate)}`}
      />
      <Figures
        items={['converted12', 'dayShift', 'difference', 'utc'].map((k) => ({
          label: spec.outputs[k].label,
          help: spec.outputs[k].help,
          value: <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>,
        }))}
      />
      <Section title="Hour by hour">
        <p className="fx-help" style={{ margin: '0 0 8px' }}>
          Each cell shows the source hour above the target hour. Shaded hours fall between 9:00 and
          17:00. {overlap ? `${overlap} of them overlap.` : 'None of them overlap.'} Pick an hour to
          try it.
        </p>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))',
            gap: 4,
          }}
        >
          {rows.map((r, h) => {
            const both = working(r.source) && working(r.target);
            const cell = (t: string, extra = '') => (
              <span
                style={{
                  display: 'block',
                  padding: '2px 6px',
                  background: working(t) ? (both ? '#dbe7f5' : '#f0f0f2') : undefined,
                  color: working(t) ? '#18181b' : '#6b6b74',
                }}
              >
                {t}
                {extra && <sup style={{ marginLeft: 2 }}>{extra}</sup>}
              </span>
            );
            return (
              <button
                key={r.source}
                type="button"
                aria-label={`${r.source} is ${r.target}, ${r.day}`}
                aria-pressed={h === current}
                onClick={() => set('time', r.source)}
                style={{
                  padding: 0,
                  font: 'inherit',
                  fontSize: 13,
                  fontVariantNumeric: 'tabular-nums',
                  textAlign: 'left',
                  background: '#fff',
                  cursor: 'pointer',
                  border: h === current ? '2px solid #18181b' : '1px solid #e4e4e7',
                  margin: h === current ? 0 : 1,
                  fontWeight: both ? 600 : 400,
                }}
              >
                {cell(r.source)}
                {cell(r.target, MARKS[r.day])}
              </button>
            );
          })}
        </div>
      </Section>
    </>
  );
}
