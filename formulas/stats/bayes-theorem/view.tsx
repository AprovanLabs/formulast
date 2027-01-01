import { formatNumber } from 'formulast';
import { Section, Shares, type ViewProps } from 'formulast/ui';
import { precise } from '../_shared/common';
import { Layout } from '../_shared/view';

export default function View({ spec, outputs: o }: ViewProps) {
  return (
    <Layout {...precise(spec, o)} hide={['truePositives', 'falsePositives']}>
      <Section title="Positive results per 10,000 cases">
        <Shares
          format={(v) => formatNumber(v, { decimals: v < 1 ? 3 : 1 })}
          parts={[
            { label: 'True positives', value: o.truePositives },
            { label: 'False positives', value: o.falsePositives },
          ]}
        />
      </Section>
    </Layout>
  );
}
