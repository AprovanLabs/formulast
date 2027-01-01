import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

const LABEL: Record<string, string> = {
  size: 'Print size',
  pixels: 'Pixels needed',
  ppi: 'Print resolution',
};

export default function View({ outputs: o, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  delete shown.mode;
  if (!o.rotated) delete shown.rotated;
  if (o.mode === 'ppi') delete shown.resolution;
  if (o.mode !== 'pixels') {
    delete shown.widthPx;
    delete shown.heightPx;
  }
  if (o.mode === 'pixels') {
    delete shown.widthPx;
    delete shown.heightPx;
  }
  return (
    <Shown
      spec={{ ...spec, outputs: shown }}
      outputs={o}
      patch={{ answer: { label: LABEL[o.mode] } }}
    />
  );
}
