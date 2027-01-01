import { Figures, Results, Section, type ViewProps } from 'formulast/ui';
import { useState } from 'react';
import { only } from '../_shared/w3-design-css';
import { grade, ratioText } from './color';

const small = { fontSize: 12.5, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' };

export default function View({ inputs, outputs, spec }: ViewProps) {
  const rows: any[] = outputs.scale;
  const [chosen, setChosen] = useState<string | null>(null);
  const find = (s: string | null) => rows.findIndex((r) => r.step === s);
  const k = [chosen, outputs.pickStep, outputs.nearest].map(find).find((j) => j >= 0) ?? 0;
  const s = rows[k];
  const pairs: number[] = outputs.pairs.rows[k];
  const partners = rows
    .map((r, j) => ({ r, c: pairs[j] }))
    .filter((p) => p.c >= outputs.goal)
    .sort((a, b) => a.c - b.c);
  const per = Math.ceil(rows.length / Math.ceil(rows.length / 8));
  const show = (keys: string[], chart = false) => (
    <Results spec={only(spec, keys, chart)} outputs={outputs} inputs={inputs} />
  );
  const table = spec.outputs.scale;
  const { oklch: _o, passes: _p, ink: _i, ...columns } = table.columns!;
  if (outputs.ground === '#ffffff') delete columns.onWhite;
  if (!inputs.shift) delete columns.hue;
  if (outputs.ground === '#000000') delete columns.onBlack;

  const sample = (bg: string, fg: string, c: number, label: string) => (
    <div style={{ flex: '1 1 200px', minWidth: 0 }}>
      <div
        style={{
          background: bg,
          color: fg,
          border: '1px solid var(--line)',
          padding: '12px 14px',
          fontSize: 15,
        }}
      >
        <b style={{ fontSize: 20, marginRight: 10 }}>Aa</b>
        Quick brown fox
      </div>
      <div style={{ ...small, marginTop: 4 }}>
        {label}: <b style={{ color: 'var(--ink)' }}>{ratioText(c)}</b> · {grade(c)}
      </div>
    </div>
  );

  return (
    <>
      {show(['pick', 'pickContrast', 'passing', 'nearest', 'gap'])}
      <Section title="Swatches">
        {/* biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons */}
        <div
          role="group"
          aria-label="Swatches"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fill, minmax(max(64px, calc((100% - ${(per - 1) * 8 + 1}px) / ${per})), 1fr))`,
            gap: '12px 8px',
          }}
        >
          {rows.map((r, j) => (
            <button
              key={r.step}
              type="button"
              aria-pressed={j === k}
              aria-label={`${r.step}, ${r.hex}, contrast ${ratioText(r.onBackground)}, ${r.passes ? 'passes' : 'fails'}`}
              onClick={() => setChosen(r.step)}
              style={{
                appearance: 'none',
                border: 0,
                margin: 0,
                padding: 0,
                background: 'none',
                color: 'inherit',
                font: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'block',
                minWidth: 0,
              }}
            >
              <span
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxSizing: 'border-box',
                  height: 64,
                  padding: '6px 8px',
                  background: r.hex,
                  color: r.ink,
                  fontSize: 13,
                  boxShadow:
                    j === k
                      ? '0 0 0 2px var(--card), 0 0 0 4px var(--ink)'
                      : 'inset 0 0 0 1px rgba(0,0,0,0.08)',
                }}
              >
                <b>{r.step}</b>
                {r.step === outputs.nearest && (
                  <span style={{ fontSize: 11 }}>
                    {inputs.spacing === 'keep' ? 'Yours' : 'Closest'}
                  </span>
                )}
              </span>
              <span
                style={{
                  display: 'block',
                  fontFamily: 'var(--mono)',
                  fontSize: 12,
                  marginTop: 8,
                  padding: '0 2px',
                }}
              >
                {r.hex}
              </span>
              <span
                style={{
                  ...small,
                  display: 'block',
                  padding: '0 2px 2px',
                  color: r.passes ? 'var(--ink)' : 'var(--muted)',
                }}
              >
                {r.passes ? '✓ ' : ''}
                {ratioText(r.onBackground)}
              </span>
            </button>
          ))}
        </div>
        <p className="fx-muted" style={{ margin: '12px 0 0', fontSize: 13 }}>
          ✓ marks shades with at least {outputs.goal}:1 contrast against {outputs.ground}. Pick a
          swatch to inspect it.
          {outputs.limited > 0 &&
            ` ${outputs.limited} ${outputs.limited === 1 ? 'shade was' : 'shades were'} softened to fit sRGB.`}
        </p>
      </Section>
      <Section title={`Shade ${s.step}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {sample(outputs.ground, s.hex, s.onBackground, 'As text on the background')}
            {sample(
              s.hex,
              s.ink,
              Math.max(s.onWhite, s.onBlack),
              `${s.ink === '#ffffff' ? 'White' : 'Black'} text on it`,
            )}
            {partners[0] &&
              sample(s.hex, partners[0].r.hex, partners[0].c, `Shade ${partners[0].r.step} on it`)}
          </div>
          <Figures
            items={[
              { label: 'Hex', value: s.hex },
              { label: 'OKLCH', value: s.oklch },
              {
                label: `Shades that pair at ${outputs.goal}:1`,
                value: partners.length
                  ? rows
                      .filter((_, j) => pairs[j] >= outputs.goal)
                      .map((r) => r.step)
                      .join(', ')
                  : 'None',
              },
            ]}
          />
        </div>
      </Section>
      {show(['css'])}
      <Results
        spec={{ ...only(spec, ['scale'], true), outputs: { scale: { ...table, columns } } }}
        outputs={outputs}
        inputs={inputs}
      />
      {show(['pairs'], true)}
      {show(['svg'])}
    </>
  );
}
