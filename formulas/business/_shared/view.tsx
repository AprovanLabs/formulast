import { formatValue, isScalar } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const INK = '#18181b';
export const MUTED = '#6b6b74';
export const WASH = '#ececee';
export const BLUE = '#2563a8';
export const RUST = '#b4532a';

export const show = ({ spec, outputs }: ViewProps, k: string) =>
  formatValue(spec.outputs[k], outputs[k]);

/** The standard headline and figures, leaving out empty values, with room between them. */
export function Summary({
  view,
  head,
  note,
  hide = [],
  children,
}: {
  view: ViewProps;
  head?: string;
  note?: ReactNode;
  hide?: string[];
  children?: ReactNode;
}) {
  const { spec, outputs } = view;
  const keys = Object.keys(spec.outputs).filter((k) => isScalar(spec.outputs[k]));
  const top = head ?? keys[0];
  const text = show(view, top);
  return (
    <>
      <Headline
        label={spec.outputs[top].label}
        value={
          <span data-output={top} data-long={text.length > 18 || undefined}>
            {text}
          </span>
        }
        note={note}
      />
      {children}
      <Figures
        items={keys
          .filter((k) => k !== top && !hide.includes(k) && outputs[k] !== null)
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: (
              <span
                data-output={k}
                style={spec.outputs[k].kind === 'number' ? { whiteSpace: 'nowrap' } : undefined}
              >
                {show(view, k)}
              </span>
            ),
          }))}
      />
    </>
  );
}

/** One labelled horizontal bar. */
export function Bar({
  label,
  value,
  share,
  color = INK,
}: {
  label: string;
  value: ReactNode;
  share: number;
  color?: string;
}) {
  return (
    <div style={{ fontSize: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ overflowWrap: 'anywhere' }}>{label}</span>
        <span style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{value}</span>
      </div>
      <div style={{ background: WASH, height: 8, marginTop: 4 }} aria-hidden="true">
        <div
          style={{
            width: `${Math.max(0, Math.min(100, share * 100))}%`,
            height: '100%',
            background: color,
          }}
        />
      </div>
    </div>
  );
}

export const Stack = ({ children }: { children: ReactNode }) => (
  <div style={{ display: 'grid', gap: 12 }}>{children}</div>
);
