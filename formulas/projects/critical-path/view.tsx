import { dayNumber, formatValue, fromDayNumber, isBlock, MONTHS, readDay } from 'formulast';
import { weekdayOf } from 'formulast/lib/clock';
import { Results, Section, type ViewProps } from 'formulast/ui';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { worksOn } from './network';

const CRITICAL = 'var(--brand)';
const OTHER = '#8fa2ee';
const OFF = 'var(--wash)';
const ROW = 26;
const TOP = 26;

type Row = {
  task: string;
  days: number;
  earlyStart: string;
  earlyFinish: string;
  lateStart: string;
  lateFinish: string;
  totalFloat: number;
  freeFloat: number;
  critical: boolean;
};

const cut = (s: string, px: number) => {
  const n = Math.max(3, Math.floor(px / 6.6));
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};
const show = (d: string) => formatValue({ kind: 'date', label: '' }, d);
const short = (d: number, yearly: boolean) => {
  const { year, month, day } = readDay(fromDayNumber(d))!;
  return `${MONTHS[month - 1].slice(0, 3)} ${yearly ? year : day}`;
};
const days = (n: number) => `${n} working ${n === 1 ? 'day' : 'days'}`;

function Diamond({ x, y, fill }: { x: number; y: number; fill: string }) {
  return <path d={`M${x} ${y - 7}l7 7l-7 7l-7 -7Z`} fill={fill} stroke="#fff" strokeWidth={1} />;
}

function Gantt({ inputs, outputs }: Pick<ViewProps, 'inputs' | 'outputs'>) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => el.clientWidth && setWidth(Math.max(260, el.clientWidth));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const rows: Row[] = outputs.schedule;
  const first = dayNumber(outputs.firstDay);
  const last = dayNumber(outputs.finish);
  const due = inputs.deadline ? dayNumber(inputs.deadline) : null;
  // A deadline far from the project would squeeze the bars, so only a nearby one is drawn.
  const span = last - first + 1;
  const drawn = due !== null && due >= first && due <= last + Math.max(7, span * 0.5) ? due : null;
  const end = Math.max(last, drawn ?? last);
  const total = end - first + 1;

  const narrow = width < 480;
  const gutter = Math.min(
    narrow ? 112 : 190,
    20 + 6.8 * Math.max(...rows.map((r) => r.task.length)),
  );
  const left = gutter + 8;
  const right = width - 10;
  const per = (right - left) / total;
  const x = (d: number) => left + (d - first) * per;
  const height = TOP + rows.length * ROW + 4;

  const off = useMemo(() => {
    const works = worksOn(inputs.week, inputs.holidays ?? []);
    const runs: [number, number][] = [];
    if (per < 1.5) return runs;
    for (let d = first; d <= end; d++) {
      if (works(d)) continue;
      const prev = runs[runs.length - 1];
      if (prev && prev[1] === d) prev[1] = d + 1;
      else runs.push([d, d + 1]);
    }
    return runs;
  }, [inputs.week, inputs.holidays, first, end, per]);

  const room = Math.max(2, Math.floor((right - left) / (total > 365 ? 80 : narrow ? 52 : 64)));
  const step =
    [1, 2, 7, 14, 28, 56, 91, 182, 364, 728, 1820, 3640].find((s) => total / s <= room) ?? 7280;
  const ticks: number[] = [];
  let t = first;
  if (step >= 7 && step <= 56) while (weekdayOf(t) !== 0) t++;
  if (step >= 7 && (t - first) * per > (total > 365 ? 72 : 56)) ticks.push(first);
  for (; t <= end; t += step) ticks.push(t);
  const yearly = step >= 91 || total > 365;

  const kinds = new Set<string>();
  const bars = rows.map((r, i) => {
    const y = TOP + i * ROW;
    const mid = y + ROW / 2;
    const fill = r.critical ? CRITICAL : OTHER;
    const milestone = r.days === 0;
    kinds.add(r.critical ? 'critical' : 'other');
    if (milestone) kinds.add('milestone');
    const a = x(dayNumber(r.earlyStart));
    const b = x(dayNumber(r.earlyFinish) + 1);
    const late = x(dayNumber(r.lateFinish) + 1);
    const tip = milestone
      ? `${r.task}: milestone on ${show(r.earlyStart)}`
      : `${r.task}: ${show(r.earlyStart)} to ${show(r.earlyFinish)}`;
    const slack = r.critical
      ? 'critical'
      : `${days(r.totalFloat)} of float, ${r.freeFloat} free. Latest finish ${show(r.lateFinish)}`;
    return (
      <g key={i}>
        <title>{`${tip} (${slack})`}</title>
        <rect x={0} y={y} width={width} height={ROW} fill="transparent" />
        <text x={0} y={mid + 4} style={{ fill: r.critical ? 'var(--ink)' : 'var(--soft)' }}>
          {cut(r.task, gutter - 6)}
        </text>
        {!r.critical && late > b && (
          <line
            x1={b}
            x2={late}
            y1={mid}
            y2={mid}
            stroke="var(--muted)"
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />
        )}
        {!r.critical && late > b && (
          <line
            x1={late}
            x2={late}
            y1={mid - 5}
            y2={mid + 5}
            stroke="var(--muted)"
            strokeWidth={1.5}
          />
        )}
        {milestone ? (
          <Diamond x={b} y={mid} fill={fill} />
        ) : (
          <rect x={a} y={mid - 7} width={Math.max(2, b - a)} height={14} rx={2} fill={fill} />
        )}
      </g>
    );
  });

  return (
    <Section title="Timeline">
      <div ref={ref}>
        <figure className="fx-chart">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Gantt chart of the tasks">
            {off.map(([a, b]) => (
              <rect
                key={a}
                x={x(a)}
                y={TOP}
                width={(b - a) * per}
                height={height - TOP}
                fill={OFF}
              />
            ))}
            {ticks.map((d) => (
              <g key={d}>
                <line x1={x(d)} x2={x(d)} y1={TOP - 4} y2={height} stroke="var(--line)" />
                {x(d) < width - (yearly ? 56 : 40) && (
                  <text x={x(d) + 3} y={TOP - 10}>
                    {short(d, yearly)}
                  </text>
                )}
              </g>
            ))}
            {bars}
            {drawn !== null && (
              <line
                x1={x(drawn + 1)}
                x2={x(drawn + 1)}
                y1={TOP - 4}
                y2={height}
                stroke="var(--bad)"
                strokeWidth={1.5}
                strokeDasharray="5 3"
              />
            )}
          </svg>
          <figcaption>
            <span>
              <i style={{ background: CRITICAL }} />
              Critical
            </span>
            {kinds.has('other') && (
              <>
                <span>
                  <i style={{ background: OTHER }} />
                  Has float
                </span>
                <span>
                  <svg width="22" height="12" style={{ width: 22 }} aria-hidden="true">
                    <path
                      d="M0 6h21M21 1v10"
                      stroke="var(--muted)"
                      strokeWidth={1.5}
                      strokeDasharray="3 3"
                    />
                  </svg>
                  Room to slip
                </span>
              </>
            )}
            {kinds.has('milestone') && (
              <span>
                <svg width="14" height="14" style={{ width: 14 }} aria-hidden="true">
                  <Diamond x={7} y={7} fill="var(--soft)" />
                </svg>
                Milestone
              </span>
            )}
            {off.length > 0 && (
              <span>
                <i style={{ background: OFF, outline: '1px solid var(--line)' }} />
                Days off
              </span>
            )}
            {drawn !== null && (
              <span>
                <i style={{ background: 'var(--bad)', width: 3 }} />
                Deadline
              </span>
            )}
          </figcaption>
        </figure>
      </div>
    </Section>
  );
}

export default function View({ inputs, outputs, spec }: ViewProps) {
  const entries = Object.entries(spec.outputs);
  const lead = Object.fromEntries(entries.filter(([, s]) => !isBlock(s)));
  const rest = Object.fromEntries(entries.filter(([, s]) => isBlock(s)));
  return (
    <>
      <Results spec={{ ...spec, outputs: lead }} inputs={inputs} outputs={outputs} />
      <Gantt inputs={inputs} outputs={outputs} />
      <Results spec={{ ...spec, outputs: rest }} inputs={inputs} outputs={outputs} />
    </>
  );
}
