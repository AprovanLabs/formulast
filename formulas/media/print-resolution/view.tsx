import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs, spec }: ViewProps) {
  return (
    <Shown
      spec={spec}
      outputs={outputs}
      hide={[
        'mode',
        'widthPx',
        'heightPx',
        ...(outputs.rotated ? [] : ['rotated']),
        ...(outputs.mode === 'ppi' ? ['resolution'] : []),
      ]}
      labels={{
        answer: (
          { size: 'Print size', pixels: 'Pixels needed', ppi: 'Print resolution' } as Record<
            string,
            string
          >
        )[outputs.mode],
      }}
    />
  );
}
