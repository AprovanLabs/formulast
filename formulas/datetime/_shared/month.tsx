import { daysInMonth, MONTHS, weekday, writeDay } from 'formulast';

/** A small month grid with some days marked. */
export function MonthGrid({
  year,
  month,
  marked,
}: {
  year: number;
  month: number;
  marked: number[];
}) {
  const lead = weekday(writeDay({ year, month, day: 1 }));
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1),
  ];
  const title = `${MONTHS[month - 1]} ${year}`;
  return (
    <div
      role="img"
      aria-label={`${title}, marked: ${marked.join(', ')}`}
      style={{ width: '100%', maxWidth: 280 }}
    >
      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{title}</div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          textAlign: 'center',
          fontSize: 13,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
          <span key={d} style={{ color: '#6b6b74', fontSize: 12, padding: '2px 0' }}>
            {d}
          </span>
        ))}
        {cells.map((d, i) => {
          const on = d !== null && marked.includes(d);
          return (
            <span
              key={i}
              style={{
                padding: '4px 0',
                background: on ? '#18181b' : undefined,
                color: on ? '#fff' : i % 7 >= 5 ? '#6b6b74' : undefined,
                fontWeight: on ? 600 : undefined,
              }}
            >
              {d}
            </span>
          );
        })}
      </div>
    </div>
  );
}
