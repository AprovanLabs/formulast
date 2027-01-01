import { formatValue } from 'formulast';
import { Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const INK = 'var(--ink)';
export const MUTED = 'var(--muted)';
export const EDGE = 'var(--edge)';
export const WASH = 'var(--wash)';

export const W = 400;

export const points = (pts: [number, number][]) =>
  pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

/** The headline, a drawing, then the remaining results. */
export function ShopView({
  spec,
  outputs,
  height,
  label,
  caption,
  children,
}: Pick<ViewProps, 'spec' | 'outputs'> & {
  height: number;
  label: string;
  caption: string;
  children: ReactNode;
}) {
  const [head, ...rest] = Object.keys(spec.outputs);
  const shown = rest.filter((k) => outputs[k] !== null && outputs[k] !== undefined);
  const isTable = (k: string) => spec.outputs[k].kind === 'table';
  const value = (k: string) => (
    <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>
  );
  return (
    <>
      <Headline
        label={spec.outputs[head].label}
        value={value(head)}
        note={spec.outputs[head].help}
      />
      <figure className="fx-chart">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          role="img"
          aria-label={label}
          style={{ maxWidth: 440, margin: '0 auto' }}
        >
          {children}
        </svg>
        <figcaption style={{ justifyContent: 'center', textAlign: 'center' }}>{caption}</figcaption>
      </figure>
      <Figures
        items={shown
          .filter((k) => !isTable(k))
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: value(k),
          }))}
      />
      {shown.filter(isTable).map((k) => (
        <Section key={k} title={spec.outputs[k].label}>
          <Table columns={spec.outputs[k].columns!} rows={outputs[k]} />
        </Section>
      ))}
    </>
  );
}
