import { formatNumber } from 'formulast';
import { Note, type ViewProps } from 'formulast/ui';
import { Lead, Rest, Swatches } from '../_shared/media-expansion-view';

type Row = { role: string; hex: string; l: number; a: number; b: number; clipped: boolean };
const n = (v: number) => formatNumber(v, { decimals: 1 });

export default function View({ outputs, spec }: ViewProps) {
  const rows: Row[] = outputs.colors;
  return (
    <>
      <Lead spec={spec} outputs={outputs} name="de2000" />
      <Swatches
        swatches={rows.map((r) => ({
          hex: r.hex,
          label: r.role,
          detail: `Lab ${n(r.l)}, ${n(r.a)}, ${n(r.b)}`,
        }))}
      />
      {rows.some((r) => r.clipped) && (
        <Note>
          At least one color lies outside sRGB, so its swatch is approximate. The differences use
          the exact values.
        </Note>
      )}
      <Rest spec={spec} outputs={outputs} skip={['de2000']} />
    </>
  );
}
