import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const bySize = inputs.bitrate === null || inputs.bitrate === undefined;
  const { gigabytes: _g, ...shown } = spec.outputs;
  delete shown.videoBitrate;
  return (
    <Shown
      spec={{ ...spec, outputs: shown }}
      outputs={outputs}
      patch={{ answer: { label: bySize ? 'Video bitrate that fits' : 'File size' } }}
    />
  );
}
