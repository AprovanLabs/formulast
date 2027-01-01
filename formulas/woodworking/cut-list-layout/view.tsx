import { formatValue } from 'formulast';
import { Figures, Headline, Note, Results, Section, type ViewProps } from 'formulast/ui';
import { useLayoutEffect, useRef, useState } from 'react';
import { num, panels } from './draw';

const SHOWN = 6;
const SIZES = ['at', 'remainder', 'x', 'y', 'length', 'width'];

/** Fewest decimal places that show every size in a column, so 47.9375 in stays exact. */
function placesFor(values: unknown[], loose: number): number {
  let most = 0;
  for (const v of values) {
    if (typeof v !== 'number') continue;
    let d = 0;
    while (d <= 6 && Math.abs(v - Number(v.toFixed(d))) > 1e-7) d++;
    most = Math.max(most, d > 6 ? loose : d);
  }
  return most;
}

export default function View({ inputs: i, outputs: o, spec }: ViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(460);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => el.clientWidth && setWidth(Math.max(240, el.clientWidth));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const flat = i.stock === 'sheets';
  const L = flat ? i.sheetLength : i.boardLength;
  const W = flat ? i.sheetWidth : null;
  // Two sheets side by side when there is room.
  const cols = flat && o.needed > 1 && width >= 760 ? 2 : 1;
  const each = Math.min(720, Math.floor((width - 20 * (cols - 1)) / cols) - 2);
  const all = panels(o.placements, L, W, i.units, each);
  const flow = { display: 'flex', flexWrap: 'wrap' as const, columnGap: 20 };
  const sized = (k: string) => {
    const t = spec.outputs[k];
    if (!t.columns) return t;
    const columns = { ...t.columns };
    for (const c of SIZES)
      if (columns[c])
        columns[c] = {
          ...columns[c],
          decimals: placesFor(
            o[k].map((r: Record<string, unknown>) => r[c]),
            i.units === 'in' ? 4 : 2,
          ),
        };
    return { ...t, columns };
  };
  const only = (keys: string[]) => ({
    ...spec,
    outputs: Object.fromEntries(keys.map((k) => [k, sized(k)])),
  });
  const draw = (p: (typeof all)[number], n: number) => (
    <figure key={n} style={{ margin: '0 0 18px', maxWidth: '100%' }}>
      <figcaption style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', marginBottom: 6 }}>
        {p.title}
      </figcaption>
      <svg
        viewBox={`-1 -1 ${p.w + 2} ${p.h + 2}`}
        width={p.w + 2}
        height={p.h + 2}
        role="img"
        aria-label={p.title}
        style={{ display: 'block', maxWidth: '100%', height: 'auto', fontFamily: 'inherit' }}
      >
        {p.shapes.map((s, k) =>
          s.t === 'rect' ? (
            <rect key={k} x={s.x} y={s.y} width={s.w} height={s.h} fill={s.fill} stroke={s.stroke}>
              {s.tip && <title>{s.tip}</title>}
            </rect>
          ) : (
            <text
              key={k}
              x={s.x}
              y={s.y}
              fontSize={s.size}
              fill={s.fill}
              textAnchor="middle"
              fontWeight={s.bold ? 600 : 400}
              transform={s.turn ? `rotate(-90 ${s.x} ${s.y})` : undefined}
              pointerEvents="none"
            >
              {s.text}
            </text>
          ),
        )}
      </svg>
      <div
        style={{ fontSize: 13, color: 'var(--soft)', marginTop: 6, maxWidth: Math.max(p.w, 240) }}
      >
        {o.plan[p.stock - 1].contents}
        {o.plan[p.stock - 1].left !== 'None' && (
          <div style={{ color: 'var(--muted)' }}>Largest offcut {o.plan[p.stock - 1].left}</div>
        )}
      </div>
    </figure>
  );
  const fold = (k: string, label: string, note?: string) =>
    o[k].length ? (
      <details className="fx-more" style={{ marginTop: 4 }}>
        <summary>{label}</summary>
        {note && <Note>{note}</Note>}
        <Results spec={only([k])} outputs={o} />
      </details>
    ) : null;

  return (
    <>
      <Headline
        label={spec.outputs.needed.label}
        value={<span data-output="needed">{formatValue(spec.outputs.needed, o.needed)}</span>}
        note={<span data-output="verdict">{o.verdict}</span>}
      />
      <Section title="Layout">
        <div ref={box}>
          <div style={flow}>{all.slice(0, SHOWN).map(draw)}</div>
          {all.length > SHOWN && (
            <details className="fx-more" style={{ marginBottom: 12 }}>
              <summary>Show {all.length - SHOWN} more</summary>
              <div style={flow}>{all.slice(SHOWN).map(draw)}</div>
            </details>
          )}
        </div>
        <Note>
          {flat
            ? `Each sheet is ${num(L)} × ${num(W)} ${i.units}, with the grain running left to right.`
            : `Each board is ${num(L)} ${i.units} long.`}{' '}
          Blank areas are offcuts.
        </Note>
      </Section>
      <Figures
        items={['waste', 'optimal', 'lowerBound', 'cutCount', 'offcut'].map((k) => ({
          label: spec.outputs[k].label,
          help: spec.outputs[k].help,
          value: <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>,
        }))}
      />
      {fold(
        'cuts',
        o.cutCount === 1 ? 'Show the cut' : `Show all ${o.cutCount} cuts`,
        (flat
          ? 'A rip runs along the length of the sheet and a crosscut across it. Cut at is measured from the top edge of the piece for a rip, or its left edge for a crosscut, to the near side of the blade.'
          : 'Cut at is measured from the left end of the piece to the near side of the blade.') +
          (i.trim > 0 ? ' Trim the edges first.' : ''),
      )}
      {fold('plan', 'Show plan as a table')}
      {fold('placements', 'Show placements')}
      {fold('diagram', 'Download the diagram')}
    </>
  );
}
