import type { ViewProps } from 'formulast/ui';
import { TextResult } from '../_shared/result';

/** The secondary output that repeats the chosen style. */
const SAME: Record<string, string> = {
  camel: 'camelCase',
  pascal: 'pascalCase',
  snake: 'snakeCase',
  constant: 'constantCase',
  kebab: 'kebabCase',
  title: 'titleCase',
  sentence: 'sentenceCase',
};

export default function View(props: ViewProps) {
  return <TextResult props={props} name="result" hide={[SAME[props.inputs.style] ?? '']} />;
}
