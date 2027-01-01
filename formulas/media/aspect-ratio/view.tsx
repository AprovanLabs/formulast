import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs: o, spec }: ViewProps) {
  const { newWidth: _w, newHeight: _h, ...shown } = spec.outputs;
  const k = Math.min(240 / o.newWidth, 140 / o.newHeight);
  const w = o.newWidth * k;
  const h = o.newHeight * k;
  return (
    <>
      <Shown spec={{ ...spec, outputs: shown }} outputs={o} />
      <svg
        viewBox="0 0 260 160"
        role="img"
        aria-label="Shape of the frame"
        style={{ width: '100%', maxWidth: 280 }}
      >
        <rect x={130 - w / 2} y={80 - h / 2} width={w} height={h} fill="#e4e4e7" stroke="#18181b" />
      </svg>
    </>
  );
}
