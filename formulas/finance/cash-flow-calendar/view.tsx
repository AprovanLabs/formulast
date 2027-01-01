import {
  daysInMonth,
  formatNumber,
  formatValue,
  MONTHS,
  WEEKDAYS,
  weekday,
  writeDay,
} from 'formulast';
import { Chart, Note, Results, Section, type ViewProps } from 'formulast/ui';
import { useState } from 'react';

type Day = { day: string; moneyIn: number; moneyOut: number; end: number; below: boolean };
type Event = { day: string; name: string; change: number };

const brief = (v: number) => {
  const a = Math.abs(v);
  const t =
    a >= 1e9
      ? `${formatNumber(a / 1e9, { decimals: 1 })}B`
      : a >= 1e6
        ? `${formatNumber(a / 1e6, { decimals: 1 })}M`
        : a >= 1e4
          ? `${formatNumber(a / 1e3, { decimals: 0 })}k`
          : a >= 1000
            ? `${formatNumber(a / 1e3, { decimals: 1 })}k`
            : formatNumber(a, { decimals: 0 });
  return v < 0 ? `−${t}` : t;
};

const monthOf = (d: string) => +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1;

const on = { background: 'var(--ink)', borderColor: 'var(--ink)', color: 'var(--card)' };

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const daily: Day[] = o.daily;
  const events: Event[] = o.events;
  const [mode, setMode] = useState<'calendar' | 'line'>('calendar');
  const [picked, setPicked] = useState<string | null>(null);
  const [month, setMonth] = useState<number | null>(null);

  const byDay = new Map(daily.map((d) => [d.day, d]));
  const first = monthOf(daily[0].day);
  const last = monthOf(daily[daily.length - 1].day);
  const m = month !== null && month >= first && month <= last ? month : monthOf(o.lowestOn);
  const year = Math.floor(m / 12);
  const mon = m - year * 12 + 1;
  const sel = picked && byDay.has(picked) && monthOf(picked) === m ? picked : null;
  const shown = sel ?? (monthOf(o.lowestOn) === m ? o.lowestOn : null);

  const cash = (v: number) => formatValue(spec.outputs.lowest, v);
  const when = (d: string) => formatValue(spec.outputs.lowestOn, d);

  const keep = (pred: (k: string) => boolean, chart = false) => ({
    ...spec,
    chart: chart ? spec.chart : undefined,
    outputs: Object.fromEntries(Object.entries(spec.outputs).filter(([k]) => pred(k))),
  });
  const blocks = ['daily', 'events'];
  const top = keep(
    (k) =>
      !blocks.includes(k) &&
      !(k === 'daysOverdrawn' && !o.daysOverdrawn) &&
      !(k === 'topUp' && !o.topUp),
  );

  const go = (n: number) => {
    setMonth(n);
    setPicked(null);
  };
  const lead = weekday(writeDay({ year, month: mon, day: 1 }));
  const prefix = `${String(year).padStart(4, '0')}-${String(mon).padStart(2, '0')}`;
  const list = events.filter((x) => (sel ? x.day === sel : x.day.startsWith(prefix)));
  const focus = shown ? byDay.get(shown) : undefined;

  const swatch = (bg: string, label: string, border = 'transparent') => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <i
        style={{
          width: 12,
          height: 12,
          borderRadius: 3,
          background: bg,
          border: `2px solid ${border}`,
          boxSizing: 'border-box',
        }}
      />
      {label}
    </span>
  );

  return (
    <>
      <Results spec={top} outputs={o} inputs={inputs} />
      <Section>
        <div className="fx-head" style={{ marginBottom: 12 }}>
          <h3>Balance by day</h3>
          <div className="fx-acts">
            {(['calendar', 'line'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className="fx-act"
                aria-pressed={mode === k}
                style={mode === k ? on : undefined}
                onClick={() => setMode(k)}
              >
                {k === 'calendar' ? 'Calendar' : 'Line chart'}
              </button>
            ))}
          </div>
        </div>
        {mode === 'line' ? (
          <Chart
            chart={spec.chart!}
            columns={spec.outputs.daily.columns!}
            rows={daily}
            values={{ ...inputs, ...o }}
          />
        ) : (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <button
                type="button"
                className="fx-act"
                disabled={m <= first}
                style={{ opacity: m <= first ? 0.4 : 1 }}
                onClick={() => go(m - 1)}
              >
                ‹ Earlier
              </button>
              <strong aria-live="polite">
                {MONTHS[mon - 1]} {year}
              </strong>
              <button
                type="button"
                className="fx-act"
                disabled={m >= last}
                style={{ opacity: m >= last ? 0.4 : 1 }}
                onClick={() => go(m + 1)}
              >
                Later ›
              </button>
            </div>
            <div
              style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}
            >
              {WEEKDAYS.map((w) => (
                <span key={w} className="fx-wd" aria-hidden="true">
                  {w.slice(0, 3)}
                </span>
              ))}
              {Array.from({ length: lead }, (_, i) => (
                <span key={`_${i}`} />
              ))}
              {Array.from({ length: daysInMonth(year, mon) }, (_, i) => {
                const key = writeDay({ year, month: mon, day: i + 1 });
                const d = byDay.get(key);
                if (!d)
                  return (
                    <span
                      key={key}
                      style={{
                        padding: '4px 3px',
                        fontSize: 12,
                        color: 'var(--muted)',
                        opacity: 0.6,
                      }}
                    >
                      {i + 1}
                    </span>
                  );
                const low = key === o.lowestOn;
                const bg =
                  d.end < 0
                    ? 'color-mix(in srgb, var(--bad) 16%, var(--card))'
                    : d.below
                      ? 'var(--sun-wash)'
                      : 'var(--wash)';
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={sel === key}
                    aria-label={`${when(key)}: ${cash(d.end)}${d.below ? ', below buffer' : ''}${low ? ', lowest' : ''}`}
                    title={`${when(key)}: ${cash(d.end)}`}
                    onClick={() => setPicked(sel === key ? null : key)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 1,
                      minWidth: 0,
                      minHeight: 54,
                      padding: '3px 1px',
                      font: 'inherit',
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderRadius: 5,
                      background: bg,
                      color: 'var(--ink)',
                      border: `2px solid ${low ? 'var(--bad)' : 'transparent'}`,
                      outline: sel === key ? '2.5px solid var(--brand)' : undefined,
                      outlineOffset: 1,
                      overflow: 'hidden',
                    }}
                  >
                    <span
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        width: '100%',
                        fontSize: 11,
                        color: 'var(--soft)',
                      }}
                    >
                      {i + 1}
                      <span aria-hidden="true" style={{ fontWeight: 700, letterSpacing: 0 }}>
                        {d.moneyIn > 0 && <span style={{ color: 'var(--brand)' }}>+</span>}
                        {d.moneyOut > 0 && <span style={{ color: 'var(--bad)' }}>−</span>}
                      </span>
                    </span>
                    <span
                      style={{
                        fontSize: 11.5,
                        letterSpacing: -0.2,
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                        color: d.end < 0 ? 'var(--bad)' : 'var(--ink)',
                      }}
                    >
                      {brief(d.end)}
                    </span>
                  </button>
                );
              })}
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '4px 14px',
                margin: '10px 0 12px',
                fontSize: 13,
                color: 'var(--soft)',
              }}
            >
              {swatch('var(--wash)', 'Lowest', 'var(--bad)')}
              {inputs.buffer > 0 && swatch('var(--sun-wash)', 'Below buffer')}
              {o.daysOverdrawn > 0 &&
                swatch('color-mix(in srgb, var(--bad) 16%, var(--card))', 'Overdrawn')}
              <span>
                <b style={{ color: 'var(--brand)' }}>+</b> money in
              </span>
              <span>
                <b style={{ color: 'var(--bad)' }}>−</b> money out
              </span>
            </div>
            <p style={{ margin: '0 0 8px', fontSize: 14 }} aria-live="polite">
              {focus ? (
                <>
                  <strong>{when(focus.day)}</strong>: ends at {cash(focus.end)}
                  {focus.day === o.lowestOn ? ', the lowest point.' : '.'}{' '}
                </>
              ) : null}
              {sel ? (
                <button type="button" className="fx-link" onClick={() => setPicked(null)}>
                  Show whole month
                </button>
              ) : (
                <span className="fx-muted">Pick a day to see its payments.</span>
              )}
            </p>
            {list.length ? (
              <ul
                style={{
                  listStyle: 'none',
                  margin: 0,
                  padding: 0,
                  maxHeight: 260,
                  overflowY: 'auto',
                  fontSize: 14,
                }}
              >
                {list.map((x, i) => (
                  <li
                    key={i}
                    style={{
                      display: 'flex',
                      gap: 10,
                      padding: '5px 0',
                      borderTop: '1px solid var(--line)',
                    }}
                  >
                    <span className="fx-muted" style={{ width: 48, flex: 'none' }}>
                      {MONTHS[mon - 1].slice(0, 3)} {+x.day.slice(8)}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{x.name}</span>
                    <span
                      style={{
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                        color: x.change > 0 ? 'var(--brand)' : 'var(--ink)',
                      }}
                    >
                      {x.change > 0 ? '+' : ''}
                      {cash(x.change)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <Note>No payments {sel ? 'on this day' : 'this month'}.</Note>
            )}
          </div>
        )}
      </Section>
      <details className="fx-more">
        <summary>Show daily balances</summary>
        <Results spec={keep((k) => k === 'daily')} outputs={o} inputs={inputs} />
      </details>
      {events.length > 0 && (
        <details className="fx-more">
          <summary>Show all scheduled payments</summary>
          <Results spec={keep((k) => k === 'events')} outputs={o} inputs={inputs} />
        </details>
      )}
    </>
  );
}
