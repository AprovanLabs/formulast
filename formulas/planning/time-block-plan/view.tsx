import {
  DAY,
  dateTimeSeconds,
  dayNumber,
  fromDayNumber,
  isBlock,
  MONTHS,
  readDay,
  timeSeconds,
  WEEKDAYS,
  writeDuration,
  writeTime,
} from 'formulast';
import { weekdayOf } from 'formulast/lib/clock';
import { Results, Section, type ViewProps } from 'formulast/ui';

type Block = { task: string; begins: string; ends: string; length: number; status: string };
type Item = { start: number; end: number; block?: Block; gap?: string };

const clock = (t: number) => writeTime(((t % DAY) + DAY) % DAY);
const dayName = (d: number) => {
  const { month, day } = readDay(fromDayNumber(d))!;
  return `${WEEKDAYS[weekdayOf(d)]}, ${MONTHS[month - 1].slice(0, 3)} ${day}`;
};
const ink = (b: Block) => (b.status === 'late' ? 'var(--bad)' : 'var(--brand)');

function Days({ inputs, outputs }: Pick<ViewProps, 'inputs' | 'outputs'>) {
  const open = timeSeconds(inputs.dayStart);
  let close = timeSeconds(inputs.dayEnd);
  if (close <= open) close += DAY;
  const blocks: Block[] = outputs.blocks;
  // Group by the day each shift began, so overnight work stays together.
  const days = new Map<number, Item[]>();
  const busy = (inputs.busy ?? []).map((b: { date: string; from: string; to: string }) => {
    const base = dayNumber(b.date) * DAY;
    const s = timeSeconds(b.from);
    const e = timeSeconds(b.to);
    return { start: base + s, end: base + (e < s ? e + DAY : e) };
  });
  const pause = inputs.breakAt ? timeSeconds(inputs.breakAt) : null;
  const gapName = (d: number, start: number, end: number) => {
    const names = new Set<string>();
    for (const b of busy) if (b.start < end && b.end > start) names.add('Busy');
    if (pause !== null && inputs.breakLength > 0) {
      const p = d * DAY + (pause < open && close > DAY ? pause + DAY : pause);
      if (p < end && p + inputs.breakLength > start) names.add('Break');
    }
    return names.size ? [...names].join(' and ').replace(' and Break', ' and break') : 'Free';
  };
  for (const block of blocks) {
    const start = dateTimeSeconds(block.begins);
    const d = Math.floor((start - open) / DAY);
    const list = days.get(d) ?? [];
    const prev = list[list.length - 1];
    if (prev && prev.end < start)
      list.push({ start: prev.end, end: start, gap: gapName(d, prev.end, start) });
    list.push({ start, end: dateTimeSeconds(block.ends), block });
    days.set(d, list);
  }
  return (
    <Section title="Time blocks">
      <div style={{ display: 'grid', gap: 20 }}>
        {[...days].map(([d, list]) => {
          const base = d * DAY;
          const pct = (t: number) => `${((t - base - open) / (close - open)) * 100}%`;
          const total = list.reduce((s, i) => s + (i.block?.length ?? 0), 0);
          return (
            <div key={d}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <strong>{dayName(d)}</strong>
                <span style={{ color: 'var(--muted)', fontSize: 13 }}>
                  {writeDuration(total)} booked
                </span>
              </div>
              <div
                aria-hidden="true"
                style={{
                  position: 'relative',
                  height: 12,
                  marginTop: 6,
                  background: 'var(--wash)',
                }}
              >
                {list.map(
                  ({ start, end, block }) =>
                    block && (
                      <div
                        key={start}
                        title={`${clock(start)}–${clock(end)} ${block.task}`}
                        style={{
                          position: 'absolute',
                          top: 0,
                          bottom: 0,
                          left: pct(start),
                          width: `${((end - start) / (close - open)) * 100}%`,
                          background: ink(block),
                          borderRight: '1px solid var(--card)',
                        }}
                      />
                    ),
                )}
              </div>
              <div
                aria-hidden="true"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  color: 'var(--muted)',
                  marginBottom: 6,
                }}
              >
                <span>{clock(open)}</span>
                <span>{clock(close)}</span>
              </div>
              <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {list.map(({ start, end, block, gap }) => (
                  <li
                    key={start}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '6px 92px minmax(0, 1fr) auto',
                      gap: 10,
                      alignItems: 'stretch',
                      borderTop: '1px solid var(--line)',
                      fontSize: block ? 14 : 13,
                      color: block ? 'var(--ink)' : 'var(--muted)',
                    }}
                  >
                    <span
                      style={{
                        background: block ? ink(block) : 'var(--wash)',
                      }}
                    />
                    <span
                      style={{
                        padding: '4px 0',
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {clock(start)}–{clock(end)}
                    </span>
                    <span style={{ padding: '4px 0', overflowWrap: 'anywhere' }}>
                      {block ? block.task : gap}
                      {block?.status === 'late' && (
                        <span style={{ color: 'var(--bad)', fontWeight: 600 }}> · Late</span>
                      )}
                    </span>
                    <span style={{ padding: '4px 0', color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                      {writeDuration(end - start)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export default function View({ inputs, outputs, spec }: ViewProps) {
  const part = (keep: (k: string) => boolean) => ({
    ...spec,
    outputs: Object.fromEntries(Object.entries(spec.outputs).filter(([k]) => keep(k))),
  });
  const has = outputs.blocks.length > 0;
  return (
    <>
      <Results
        spec={part((k) => !isBlock(spec.outputs[k]) || k === 'problems')}
        inputs={inputs}
        outputs={outputs}
      />
      {has && <Days inputs={inputs} outputs={outputs} />}
      {has && <Results spec={part((k) => k === 'calendar')} inputs={inputs} outputs={outputs} />}
    </>
  );
}
