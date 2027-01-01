import { formatNumber } from 'formulast';
import { Note, Results, Section, type ViewProps } from 'formulast/ui';
import type { CSSProperties, ReactNode } from 'react';

type Row = {
  speaker: number;
  group: number | null;
  impedance: number;
  share: number;
  watts: number | null;
};

/** Most speakers drawn side by side, so the diagram fits a phone. */
const WIDE = 4;
const WIRE = '1.5px solid var(--ink)';
const num = (v: number, decimals = 2) => formatNumber(Number(v.toFixed(decimals)));

function Speaker({ row }: { row: Row }) {
  return (
    <div
      style={{
        flex: 'none',
        minWidth: 50,
        padding: '3px 5px',
        border: '1px solid var(--edge)',
        background: 'var(--wash)',
        textAlign: 'center',
        fontSize: 12,
        lineHeight: 1.35,
        color: 'var(--ink)',
        whiteSpace: 'nowrap',
      }}
    >
      <div>
        <span style={{ color: 'var(--muted)' }}>{row.speaker}: </span>
        {num(row.impedance)} Ω
      </div>
      <div style={{ color: 'var(--muted)' }}>
        {row.watts === null ? `${num(row.share, 1)}%` : `${num(row.watts, 1)} W`}
      </div>
    </div>
  );
}

const across: CSSProperties = { flex: '1 0 6px', borderTop: WIRE };
const down: CSSProperties = { flex: 'none', height: 10, borderLeft: WIRE, alignSelf: 'center' };
const column: CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center' };

function Terminal({ sign }: { sign: string }) {
  return (
    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', lineHeight: 1.2 }}>
      {sign}
    </div>
  );
}

/** The piece of rail beside one rung. */
function Rail({ side, up, below }: { side: 'left' | 'right'; up: boolean; below: boolean }) {
  return (
    <span
      style={{
        position: 'absolute',
        [side]: 0,
        top: up ? 0 : '50%',
        bottom: below ? 0 : '50%',
        borderLeft: WIRE,
      }}
    />
  );
}

/** Rungs between a rail on the left and a rail on the right. */
function Rungs({ rungs, feed }: { rungs: Row[][]; feed: 'top' | 'through' }) {
  const last = rungs.length - 1;
  return (
    <div style={{ width: '100%' }}>
      {rungs.map((rung, i) => (
        <div
          key={rung[0].speaker}
          style={{ position: 'relative', display: 'flex', alignItems: 'center', padding: '5px 0' }}
        >
          <Rail side="left" up below={i < last} />
          <Rail side="right" up={feed === 'top' || i > 0} below={feed === 'through' || i < last} />
          <span style={across} />
          {rung.map((r) => (
            <div key={r.speaker} style={{ display: 'contents' }}>
              <Speaker row={r} />
              <span style={across} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Ladder({ rungs }: { rungs: Row[][] }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
        <Terminal sign="+ amp" />
        <Terminal sign="amp −" />
      </div>
      <Rungs rungs={rungs} feed="top" />
    </div>
  );
}

/** Speakers in series, top to bottom. */
function Run({ rows }: { rows: Row[] }) {
  return (
    <>
      {rows.map((r, i) => (
        <div key={r.speaker} style={{ display: 'contents' }}>
          {i > 0 && <span style={down} />}
          <Speaker row={r} />
        </div>
      ))}
    </>
  );
}

/** Branches side by side between a bus above and a bus below. */
function Branches({ branches }: { branches: Row[][] }) {
  if (branches.length === 1) return <Run rows={branches[0]} />;
  const last = branches.length - 1;
  const bus = (i: number, edge: 'top' | 'bottom'): CSSProperties => ({
    position: 'absolute',
    [edge]: 0,
    left: i === 0 ? '50%' : 0,
    right: i === last ? '50%' : 0,
    borderTop: WIRE,
  });
  return (
    <div style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: '1fr' }}>
      {branches.map((b, i) => (
        <div key={b[0].speaker} style={{ ...column, position: 'relative', padding: '0 3px' }}>
          <span style={bus(i, 'top')} />
          <span style={down} />
          <Run rows={b} />
          <span style={down} />
          <span style={bus(i, 'bottom')} />
        </div>
      ))}
    </div>
  );
}

/** A wide parallel group stacked as rungs, entered at the top left and left at the bottom right. */
function Stack({ rows }: { rows: Row[] }) {
  return (
    <div style={{ width: '100%', maxWidth: 280 }}>
      <div style={{ width: 'calc(50% + 1px)', borderTop: WIRE }} />
      <Rungs rungs={rows.map((r) => [r])} feed="through" />
      <div style={{ width: 'calc(50% + 1px)', marginLeft: 'auto', borderTop: WIRE }} />
    </div>
  );
}

/** Stages one after another from + at the top to − at the bottom. */
function Chain({ stages }: { stages: ReactNode[] }) {
  return (
    <div style={column}>
      <Terminal sign="+ amp" />
      <span style={down} />
      {stages.map((stage, i) => (
        <div key={i} style={{ display: 'contents' }}>
          {stage}
          <span style={down} />
        </div>
      ))}
      <Terminal sign="− amp" />
    </div>
  );
}

function diagram(wiring: string, rows: Row[], groups: Row[][]) {
  const each = (rs: Row[]) => rs.map((r) => [r]);
  if (wiring === 'parallel') return <Ladder rungs={each(rows)} />;
  if (wiring === 'series') return <Chain stages={[<Run key="all" rows={rows} />]} />;
  const wide = groups[0].length > WIDE;
  if (wiring === 'seriesParallel')
    return wide ? (
      <Chain stages={[<Branches key="all" branches={groups} />]} />
    ) : (
      <Ladder rungs={groups} />
    );
  return (
    <Chain
      stages={groups.map((g) =>
        wide ? (
          <Stack key={g[0].speaker} rows={g} />
        ) : (
          <Branches key={g[0].speaker} branches={each(g)} />
        ),
      )}
    />
  );
}

export default function View({ inputs, outputs, spec }: ViewProps) {
  const rows = outputs.split as Row[];
  const groups: Row[][] = [];
  for (const r of rows) {
    const g = (r.group ?? 1) - 1;
    groups[g] = [...(groups[g] ?? []), r];
  }
  const { split, options, ...top } = spec.outputs;
  // The diagram already shows the groups.
  const columns = Object.fromEntries(Object.entries(split.columns!).filter(([k]) => k !== 'group'));
  const label = `${rows.length} speakers wired for a total of ${num(outputs.total)} ohms`;
  return (
    <>
      <Results spec={{ ...spec, outputs: top }} outputs={outputs} />
      <Section title="Wiring diagram">
        <div role="img" aria-label={label} style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 'min-content' }}>
            {diagram(inputs.wiring as string, rows, groups)}
          </div>
        </div>
        {inputs.coils !== 'single' && (
          <Note>Each box is one speaker with its two coils joined in {inputs.coils}.</Note>
        )}
      </Section>
      <Results
        spec={{ ...spec, outputs: { split: { ...split, columns }, options } }}
        outputs={outputs}
      />
    </>
  );
}
