import { Figures, Headline, Section, type ViewProps } from 'formulast/ui';

type Row = { observed: string; weekday: string; name: string; actual: string | null };

const short = (iso: string, year = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
  });

// Two columns with wrapping names, so the list fits a phone without scrolling.
export default function View({ outputs: o }: ViewProps) {
  const rows = o.holidays as Row[];
  return (
    <>
      <Headline
        label="Holidays on weekdays"
        value={
          <span data-output="weekdays">
            {o.weekdays} {o.weekdays === 1 ? 'day' : 'days'}
          </span>
        }
      />
      <Figures items={[{ label: 'Holidays listed', value: o.count }]} />
      <Section title="Holidays">
        <table className="fx-table">
          <thead>
            <tr>
              <th scope="col">Observed</th>
              <th scope="col">Holiday</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.observed + r.name}>
                <td style={{ verticalAlign: 'top', width: '1%' }}>
                  <time dateTime={r.observed}>
                    {r.weekday.slice(0, 3)}, {short(r.observed)}
                  </time>
                </td>
                <td style={{ whiteSpace: 'normal' }}>
                  {r.name}
                  {r.actual && (
                    <div style={{ color: 'var(--muted)' }}>
                      Moved from {short(r.actual, r.actual.slice(0, 4) !== r.observed.slice(0, 4))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  );
}
