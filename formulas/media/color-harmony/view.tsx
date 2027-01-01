import { formatNumber } from 'formulast';
import { Note, type ViewProps } from 'formulast/ui';
import { Swatches } from '../_shared/media-expansion-view';

type Row = { role: string; hex: string; rgb: string; hue: number; reduced: boolean };

export default function View({ inputs, outputs, spec }: ViewProps) {
  const rows: Row[] = outputs.colors;
  const name = spec.inputs.scheme.options?.[inputs.scheme] ?? 'Palette';
  return (
    <>
      <Swatches
        title={`${name.replace(/ \(.*\)/, '')} palette`}
        swatches={rows.map((r) => ({
          hex: r.hex,
          label: r.role,
          detail: `Hue ${formatNumber(Math.round(r.hue) % 360, { decimals: 0 })}°`,
        }))}
      />
      {rows.some((r) => r.reduced) && (
        <Note>
          Chroma was reduced for{' '}
          {rows
            .filter((r) => r.reduced)
            .map((r) => r.hex)
            .join(', ')}{' '}
          to fit sRGB screens.
        </Note>
      )}
    </>
  );
}
