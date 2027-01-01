import { type Grid, prepare, type Spec } from 'formulast';
import { Canvas, PaintGrid, Results, type ViewProps } from 'formulast/ui';
import { type ReactNode, useState } from 'react';
import {
  CATALOG,
  type Crop,
  type Custom,
  catalog,
  MOST_COLS,
  MOST_ROWS,
  spots,
  squaresFor,
  tally,
} from './bed';

type Rows = (string | null)[][];
const STARTERS = ['tomato', 'lettuce', 'carrot', 'bush bean', 'pepper', 'basil'];
const SIZES = [
  [4, 4],
  [8, 4],
  [12, 4],
];
const pick = { width: 'auto', minHeight: 0, padding: '2px 6px', fontSize: 13, borderRadius: 6 };

const Btn = ({
  children,
  onClick,
  off,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  off?: boolean;
  label?: string;
}) => (
  <button
    type="button"
    className="fx-act"
    disabled={off}
    onClick={onClick}
    aria-label={label}
    style={off ? { opacity: 0.45 } : undefined}
  >
    {children}
  </button>
);
const Bar = ({ children, label }: { children: ReactNode; label: string }) => (
  // biome-ignore lint/a11y/useSemanticElements: a row of buttons
  <div className="fx-brushes" role="group" aria-label={label} style={{ alignItems: 'center' }}>
    {children}
  </div>
);
const rateText = (r: number) =>
  r >= 1 ? `${r} per square` : `1 per ${+(1 / r).toFixed(1)} squares`;

export default function View({ live, inputs, outputs, spec, update }: ViewProps) {
  const got = prepare(spec.inputs, live);
  const i: Record<string, any> = got.ok ? got.inputs : inputs;
  const grid: Grid<string | null> = i.bed;
  const us = i.units === 'us';
  const book = catalog(
    (i.crops as Custom[]).map((c) => ({
      ...c,
      spacing: c.spacing === null ? null : us ? c.spacing : c.spacing / 2.54,
    })),
  );
  const [w, h] = [grid.columns.length, grid.rows.length];
  const cells = grid.rows.map((r) => r.map((v) => (v ? (book.find(v) ?? null) : null)));
  const { tallies, by, dots, wide } = tally(cells);

  // Crops stay on offer after their last square is erased.
  const [kept, keep] = useState<string[]>([]);
  const [lead, setLead] = useState<string | null>(null);
  const [past, setPast] = useState<Rows[]>([]);
  const [filler, setFiller] = useState('');

  const offered = new Map<string, Crop>();
  const offer = (k: string) => {
    const c = book.find(k);
    if (c && !offered.has(c.key)) offered.set(c.key, c);
  };
  if (lead) offer(lead);
  kept.forEach(offer);
  for (const t of tallies) offer(t.crop.key);
  for (const c of book.list) offer(c.key);
  if (offered.size === 0) STARTERS.forEach(offer);
  const brushes = [...offered.values()];
  const others = CATALOG.filter((c) => !offered.has(c.key));

  const save = (rows: Rows, remember = true) => {
    keep(brushes.map((c) => c.name));
    if (remember) setPast([...past.slice(-19), grid.rows]);
    const n = rows[0].length;
    update({
      bed: {
        columns: Array.from({ length: n }, (_, j) => grid.columns[j] ?? String(j + 1)),
        rows,
      } as any,
    });
  };
  const resize = (nw: number, nh: number) =>
    save(
      Array.from({ length: nh }, (_, r) =>
        Array.from({ length: nw }, (_, c) => grid.rows[r]?.[c] ?? null),
      ),
    );
  const fill = offered.get(filler) ?? brushes[0];
  const empty = w * h - tallies.reduce((t, x) => t + x.squares, 0);
  const total = tallies.reduce((t, x) => t + x.plants, 0);
  const listed = [
    ...tallies,
    ...book.list
      .filter((c) => c.target !== null && !by.has(c.key))
      .map((crop) => ({ crop, squares: 0, plants: 0, idle: 0 })),
  ];

  const stepper = (name: string, v: number, most: number, to: (v: number) => void) => (
    <span
      style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13, marginRight: 6 }}
    >
      {name}
      <Btn label={`Less ${name.toLowerCase()}`} off={v <= 1} onClick={() => to(v - 1)}>
        −
      </Btn>
      <Btn label={`More ${name.toLowerCase()}`} off={v >= most} onClick={() => to(v + 1)}>
        +
      </Btn>
    </span>
  );
  const { svg, density: _, ...rest } = spec.outputs as Record<string, Spec>;
  const head = { margin: '0 0 8px', fontSize: 14, fontWeight: 600 };

  return (
    <>
      <div>
        <Bar label="Bed size">
          <span style={{ fontSize: 14, fontWeight: 600, marginRight: 4 }}>
            {w} × {h} {us ? 'ft' : 'squares'}
          </span>
          {stepper('Length', w, MOST_COLS, (v) => resize(v, h))}
          {stepper('Depth', h, MOST_ROWS, (v) => resize(w, v))}
          {SIZES.map(([a, b]) => (
            <Btn key={a} onClick={() => resize(a, b)} off={a === w && b === h}>
              {a} × {b}
            </Btn>
          ))}
        </Bar>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, margin: '4px 0 20px' }}>
          <div style={{ flex: `1 1 ${Math.max(420, Math.min(w * 56, 900))}px`, minWidth: 0 }}>
            <PaintGrid
              key={lead ?? ''}
              label="Garden bed"
              columns={w}
              cells={cells.flat().map((c) => c?.key ?? null)}
              brushes={brushes.map((c) => ({
                value: c.key,
                label: `${c.name} (${c.rate >= 1 ? c.rate : `1/${+(1 / c.rate).toFixed(1)}`})`,
                color: c.color,
                mark: c.mark,
              }))}
              onChange={(next) =>
                save(
                  Array.from({ length: h }, (_, r) =>
                    next
                      .slice(r * w, r * w + w)
                      .map((k) => (k ? (offered.get(k)?.name ?? null) : null)),
                  ),
                )
              }
            />
            <div style={{ marginTop: 12 }}>
              <Bar label="Bed tools">
                {others.length > 0 && (
                  <select
                    className="fx-input"
                    style={pick}
                    aria-label="Add a crop to paint with"
                    value=""
                    onChange={(e) => {
                      keep(brushes.map((c) => c.name));
                      setLead(e.target.value);
                    }}
                  >
                    <option value="">Add a crop…</option>
                    {others.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.name}, {rateText(c.rate)}
                      </option>
                    ))}
                  </select>
                )}
                <Btn
                  off={!empty}
                  onClick={() =>
                    save(grid.rows.map((r) => r.map((v) => (v?.trim() ? v : fill.name))))
                  }
                >
                  Fill empty with
                </Btn>
                <select
                  className="fx-input"
                  style={pick}
                  aria-label="Crop to fill with"
                  value={fill.key}
                  onChange={(e) => setFiller(e.target.value)}
                >
                  {brushes.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Btn
                  off={empty === w * h}
                  onClick={() => save(grid.rows.map((r) => r.map(() => null)))}
                >
                  Clear
                </Btn>
                <Btn
                  off={!past.length}
                  onClick={() => {
                    save(past[past.length - 1], false);
                    setPast(past.slice(0, -1));
                  }}
                >
                  Undo
                </Btn>
              </Bar>
            </div>
          </div>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <p style={head} role="status">
              {total} {total === 1 ? 'plant' : 'plants'} in {w * h - empty} of {w * h} squares
            </p>
            <Canvas
              label="Planting positions"
              x={[0, w]}
              y={[0, h]}
              equal
              down
              pad={6}
              height={Math.min(260, Math.max(120, 48 * h + 12))}
            >
              {(c) => {
                const [L, T, R, B] = c.box;
                return (
                  <>
                    <rect x={L} y={T} width={R - L} height={B - T} fill="var(--paper)" />
                    {cells.map((r, y) =>
                      r.map((crop, x) => {
                        if (!crop) return null;
                        const n = Math.min(dots[y][x], 36);
                        const rad = (c.sx / Math.ceil(Math.sqrt(n || 1))) * 0.36;
                        return (
                          <g key={`${x},${y}`}>
                            <rect
                              x={c.x(x)}
                              y={c.y(y)}
                              width={c.sx}
                              height={c.sy}
                              fill={crop.color}
                              fillOpacity={0.25}
                              stroke="#fff"
                            />
                            {spots(n).map(([a, b], q) => (
                              <circle
                                key={q}
                                cx={c.x(x + a)}
                                cy={c.y(y + b)}
                                r={rad}
                                fill={crop.color}
                              />
                            ))}
                          </g>
                        );
                      }),
                    )}
                    {wide.map((q, n) => (
                      <circle
                        key={n}
                        cx={c.x(q.x)}
                        cy={c.y(q.y)}
                        r={c.sx * 0.5}
                        fill={q.crop.color}
                      />
                    ))}
                    <rect
                      x={L}
                      y={T}
                      width={R - L}
                      height={B - T}
                      fill="none"
                      stroke="#7d5a4f"
                      strokeWidth={5}
                    />
                  </>
                );
              }}
            </Canvas>
            <ul
              style={{
                listStyle: 'none',
                margin: '10px 0 0',
                padding: 0,
                fontSize: 14,
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                columnGap: 16,
              }}
            >
              {listed.map((t) => {
                const want = t.crop.target;
                const short =
                  want !== null && t.plants < want ? squaresFor(want - t.plants, t.crop.rate) : 0;
                return (
                  <li
                    key={t.crop.key}
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'center',
                      padding: '3px 0',
                      borderBottom: '1px solid var(--line)',
                    }}
                  >
                    <i
                      style={{
                        width: 12,
                        height: 12,
                        flex: 'none',
                        background: t.crop.color,
                        border: '1px solid rgb(20 26 51 / 25%)',
                      }}
                    />
                    <span style={{ flex: 1 }}>
                      {t.crop.name}{' '}
                      {t.idle > 0 && (
                        <span style={{ color: 'var(--bad)', fontSize: 12.5 }}>
                          {' '}
                          · join more squares
                        </span>
                      )}
                      {short > 0 && (
                        <span style={{ color: 'var(--bad)', fontSize: 12.5 }}>
                          {' '}
                          · add {short} more
                        </span>
                      )}
                    </span>
                    <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {t.plants}
                      {want !== null && ` / ${want}`}
                    </strong>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
      <Results
        spec={{ ...spec, outputs: rest, layout: undefined }}
        inputs={inputs}
        outputs={outputs}
      />
      <details className="fx-more">
        <summary>Drawing to download</summary>
        <Results
          spec={{
            ...spec,
            outputs: { svg },
            headline: false,
          }}
          inputs={inputs}
          outputs={outputs}
        />
      </details>
    </>
  );
}
