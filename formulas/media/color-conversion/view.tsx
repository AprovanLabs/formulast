import { Note, type ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs: o, spec }: ViewProps) {
  const { lightness: _l, chroma: _c, hueAngle: _h, gamutMapped: _g, ...shown } = spec.outputs;
  return (
    <>
      <div
        role="img"
        aria-label={`Swatch of ${o.hex}`}
        style={{ background: o.hex, height: 96, border: '1px solid #e4e4e7' }}
      />
      {o.gamutMapped && <Note>This color is outside sRGB, so its chroma was reduced to fit.</Note>}
      <Shown spec={{ ...spec, outputs: shown }} outputs={o} />
    </>
  );
}
