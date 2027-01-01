import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  return (
    <Shown
      spec={spec}
      outputs={outputs}
      hide={['gigabytes', 'videoBitrate']}
      labels={{
        answer:
          inputs.bitrate === null || inputs.bitrate === undefined
            ? 'Video bitrate that fits'
            : 'File size',
      }}
    />
  );
}
