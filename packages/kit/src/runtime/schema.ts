import {
  type Change,
  changesOf,
  isRequired,
  maxItems,
  maxText,
  type Spec,
  widest,
} from '../core/fields';

export type Schema = Record<string, any>;

const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
const said = (v: unknown) => (v === null ? 'left out' : String(v));

function change(s: Spec, c: Change, input: boolean) {
  const parts: string[] = [];
  if (c.label) parts.push(`"${c.label}"`);
  if (c.unit) parts.push(`in ${c.unit}`);
  if (input && (c.min !== undefined || c.max !== undefined))
    parts.push(`from ${c.min ?? s.min} to ${c.max ?? s.max}`);
  if (input && c.default !== undefined) parts.push(`default ${JSON.stringify(c.default)}`);
  if (c.help) parts.push(c.help.replace(/\.$/, ''));
  return parts.join(', ');
}

/** How a field depends on other inputs, in words. */
function conditions(s: Spec, input: boolean): string[] {
  const out: string[] = [];
  if (s.when) {
    const all = Object.entries(s.when).map(([k, v]) =>
      v === null ? `${k} is left out` : `${k} is ${[v].flat().map(said).join(' or ')}`,
    );
    out.push(`Used only when ${all.join(' and ')}; ignored otherwise.`);
  }
  const cases = changesOf(s)
    .map(([k, v, c]) => [k, v, change(s, c, input)])
    .filter((c) => c[2]);
  if (cases.length) {
    if (input && s.default !== undefined && widest(s).default === undefined)
      out.push(`Default ${JSON.stringify(s.default)}.`);
    for (const [k, v, c] of cases) out.push(`When ${k} is ${v}: ${c}.`);
  }
  return out;
}

/** What a field means, with its unit, for callers that only read the schema. */
export function describe(s: Spec, input = true): string {
  const text = s.help ?? s.label;
  const note =
    s.format === 'percent'
      ? 'In percent: 6 means 6%.'
      : s.format === 'money'
        ? 'An amount of money.'
        : s.unit
          ? `In ${s.unit}.`
          : s.kind === 'date'
            ? 'A date written YYYY-MM-DD.'
            : '';
  const more = [note, ...conditions(s, input)].filter(Boolean);
  return more.length ? `${sentence(text)} ${more.join(' ')}` : text;
}

/** JSON Schema for one field. Bounds apply to inputs. */
export function schemaOf(given: Spec, input = true): Schema {
  const s = widest(given);
  const out: Schema = { title: s.label, description: describe(given, input) };
  switch (s.kind) {
    case 'number':
      out.type = s.integer ? 'integer' : 'number';
      if (input && s.min !== undefined) out.minimum = s.min;
      if (input && s.max !== undefined) out.maximum = s.max;
      break;
    case 'text':
      out.type = 'string';
      if (input) out.maxLength = maxText(s);
      break;
    case 'boolean':
      out.type = 'boolean';
      break;
    case 'choice':
      out.type = 'string';
      out.enum = Object.keys(s.options!);
      out.description += ` ${Object.entries(s.options!)
        .map(([k, v]) => `${k}: ${v}`)
        .join('; ')}.`;
      break;
    case 'date':
      out.type = 'string';
      out.format = 'date';
      break;
    case 'list':
    case 'table':
      out.type = 'array';
      out.items = s.kind === 'list' ? schemaOf(s.of!, input) : objectSchema(s.columns!, input);
      if (input && s.min !== undefined) out.minItems = s.min;
      if (input) out.maxItems = maxItems(s);
      break;
  }
  if (s.optional) {
    out.type = [out.type, 'null'];
    if (out.enum) out.enum = [...out.enum, null];
  }
  if (input && s.default !== undefined) out.default = s.default;
  return out;
}

export function objectSchema(specs: Record<string, Spec>, input = true): Schema {
  const properties: Record<string, Schema> = {};
  for (const k of Object.keys(specs)) properties[k] = schemaOf(specs[k], input);
  return {
    type: 'object',
    properties,
    required: Object.keys(specs).filter((k) => !input || isRequired(specs[k])),
    additionalProperties: false,
  };
}
