import type { ViewProps } from 'formulast/ui';
import { Lead } from '../_shared/view';

const HEAD: Record<string, string> = {
  c: 'fanCelsius',
  gas: 'fanCelsius',
  f: 'fanFahrenheit',
  fanC: 'celsius',
  fanF: 'fahrenheit',
};

export default function View({ inputs, outputs, spec }: ViewProps) {
  const head = HEAD[inputs.scale] ?? 'fanCelsius';
  return <Lead spec={spec} outputs={outputs} head={head} />;
}
