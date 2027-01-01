import { formatNumber } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { Lead, Rest, Swatches } from '../_shared/media-expansion-view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  return (
    <>
      <Lead spec={spec} outputs={outputs} name="result" />
      <Swatches
        swatches={[
          {
            hex: outputs.layerHex,
            label: 'Layer',
            detail: `${formatNumber(inputs.opacity)}% opacity`,
          },
          { hex: outputs.backgroundHex, label: 'Background', detail: 'Opaque' },
          { hex: outputs.result, label: 'Result', detail: spec.inputs.mode.options?.[inputs.mode] },
        ]}
      />
      <Rest spec={spec} outputs={outputs} skip={['result', 'layerHex', 'backgroundHex']} />
    </>
  );
}
