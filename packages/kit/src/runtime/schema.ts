import { isRequired, maxItems, maxText, type Spec } from '../core/fields';

export type Schema = Record<string, any>;

/** What a field means, with its unit, for callers that only read the schema. */
export function describe(s: Spec): string {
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
  return note ? `${/[.!?]$/.test(text) ? text : `${text}.`} ${note}` : text;
}

/** JSON Schema for one field. Bounds apply to inputs. */
export function schemaOf(s: Spec, input = true): Schema {
  const out: Schema = { title: s.label, description: describe(s) };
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
      out.items =
        s.kind === 'list' ? schemaOf(s.of!, input) : objectSchema(s.columns!, input, true);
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

export function objectSchema(specs: Record<string, Spec>, input = true, row = false): Schema {
  const properties: Record<string, Schema> = {};
  for (const k of Object.keys(specs)) properties[k] = schemaOf(specs[k], input);
  return {
    type: 'object',
    properties,
    required: Object.keys(specs).filter((k) =>
      !input ? true : row ? !specs[k].optional : isRequired(specs[k]),
    ),
    additionalProperties: false,
  };
}
