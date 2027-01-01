import {
  type Change,
  type Conditions,
  changesOf,
  isRequired,
  isSometimes,
  LIMITS,
  maxColumns,
  maxItems,
  maxText,
  type Spec,
  setsOf,
  type Test,
  type When,
  widest,
} from '../core/fields';

export type Schema = Record<string, any>;

const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
const said = (v: unknown) => (v === null ? 'left out' : String(v));

function change(s: Spec, c: Change, input: boolean) {
  const parts: string[] = [];
  if (c.label) parts.push(`"${c.label}"`);
  if (c.format === 'percent') parts.push('in percent');
  if (c.format === 'money' && !c.currency) parts.push('an amount of money');
  if (c.format === 'plain' && !c.unit) parts.push('a plain number');
  if (c.unit) parts.push(`in ${c.unit}`);
  else if (c.unit === '' && !c.format) parts.push('without a unit');
  if (c.currency) parts.push(`in ${c.currency}`);
  if (c.syntax) parts.push(`as ${c.syntax}`);
  if (input && (c.min !== undefined || c.max !== undefined))
    parts.push(`from ${c.min ?? s.min} to ${c.max ?? s.max}`);
  if (input && c.default !== undefined) parts.push(`default ${JSON.stringify(c.default)}`);
  if (c.help) parts.push(c.help.replace(/\.$/, ''));
  return parts.join(', ');
}

const anyOf = (v: unknown) => [v].flat().map(said).join(' or ');

function test(k: string, v: When[string]): string {
  if (v === null) return `${k} is left out`;
  if (typeof v !== 'object' || Array.isArray(v)) return `${k} is ${anyOf(v)}`;
  const t = v as Test;
  const parts = [
    t.not !== undefined && (t.not === null ? 'is given' : `is not ${anyOf(t.not)}`),
    t.above !== undefined && `is above ${t.above}`,
    t.atLeast !== undefined && `is at least ${t.atLeast}`,
    t.below !== undefined && `is below ${t.below}`,
    t.atMost !== undefined && `is at most ${t.atMost}`,
  ].filter(Boolean);
  return `${k} ${parts.join(' and ')}`;
}

/** Conditions in words. */
export function conditionText(w: Conditions): string {
  const sets = setsOf(w).map((set) =>
    Object.entries(set)
      .map(([k, v]) => test(k, v))
      .join(' and '),
  );
  return sets.length > 1
    ? sets.map((t) => (t.includes(' and ') ? `(${t})` : t)).join(' or ')
    : sets[0];
}

/** How a field depends on other inputs, in words. */
function conditions(s: Spec, input: boolean): string[] {
  const out: string[] = [];
  if (s.when)
    out.push(
      `${isSometimes(s) ? 'Required' : 'Used only'} when ${conditionText(s.when)}; ignored otherwise.`,
    );
  const cases = changesOf(s)
    .map(([k, v, c]) => [
      Array.isArray(s.follows) ? conditionText(s.follows[Number(v)].when) : `${k} is ${v}`,
      change(s, c, input),
    ])
    .filter((c) => c[1]);
  if (cases.length) {
    if (input && s.default !== undefined && widest(s).default === undefined)
      out.push(`Default ${JSON.stringify(s.default)}.`);
    for (const [w, c] of cases) out.push(`When ${w}: ${c}.`);
  }
  return out;
}

function noteOf(s: Spec): string {
  if (s.format === 'percent') return 'In percent: 6 means 6%.';
  if (s.format === 'money') {
    const per = s.unit ? ` ${s.unit[0] === '/' ? `per ${s.unit.slice(1).trim()}` : s.unit}` : '';
    return `${s.currency ? `An amount in ${s.currency}` : 'An amount of money'}${per}.`;
  }
  if (s.format === 'duration') return 'A duration in seconds.';
  if (s.format === 'seed') return 'The same seed always gives the same result.';
  if (s.unit) return `In ${s.unit}.`;
  switch (s.kind) {
    case 'date':
      return 'A date written YYYY-MM-DD.';
    case 'time':
      return 'A time of day written HH:MM or HH:MM:SS.';
    case 'datetime':
      return 'A local date and time written YYYY-MM-DDTHH:MM, without an offset.';
    case 'zone':
      return 'An IANA time zone, such as Europe/Paris.';
    case 'grid':
      return `A grid: column names and rows of cells${s.labels ? ', with one label per row' : ''}${s.square ? ', with as many rows as columns' : ''}.`;
    case 'json':
      return s.shape ? `Any JSON ${s.shape}.` : 'Any JSON value except null.';
    default:
      return s.syntax && s.syntax !== 'text' ? `Written as ${s.syntax.toUpperCase()}.` : '';
  }
}

const TIME = '^([01]\\d|2[0-3]):[0-5]\\d(:[0-5]\\d)?$';

/** What a field means, with its unit, for callers that only read the schema. */
export function describe(s: Spec, input = true): string {
  const text = s.help ?? s.label;
  const note = noteOf(s);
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
    case 'time':
      out.type = 'string';
      out.pattern = TIME;
      break;
    case 'datetime':
      out.type = 'string';
      out.pattern = `^\\d{4}-\\d{2}-\\d{2}T${TIME.slice(1)}`;
      break;
    case 'zone':
      out.type = 'string';
      break;
    case 'grid': {
      const names = { type: 'array', items: { type: 'string', maxLength: LIMITS.gridName } };
      out.type = 'object';
      out.properties = {
        columns: input ? { ...names, minItems: s.minColumns ?? 1, maxItems: maxColumns(s) } : names,
        rows: {
          type: 'array',
          items: {
            type: 'array',
            items: s.of ? schemaOf(s.of, input) : { type: ['number', 'string', 'boolean', 'null'] },
          },
          ...(input && s.min !== undefined ? { minItems: s.min } : {}),
          ...(input ? { maxItems: maxItems(s) } : {}),
        },
        ...(s.labels ? { labels: names } : {}),
      };
      out.required = Object.keys(out.properties);
      out.additionalProperties = false;
      break;
    }
    case 'json':
      out.type = s.shape ?? ['object', 'array', 'string', 'number', 'boolean'];
      if (s.shape === 'object') out.additionalProperties = true;
      if (s.shape === 'array') out.items = {};
      break;
    case 'list':
    case 'table':
      out.type = 'array';
      out.items = s.kind === 'list' ? schemaOf(s.of!, input) : objectSchema(s.columns!, input);
      if (input && s.min !== undefined) out.minItems = s.min;
      if (input) out.maxItems = maxItems(s);
      break;
  }
  if (s.optional || (input && isSometimes(s) && s.kind !== 'list' && s.kind !== 'table')) {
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
    required: Object.keys(specs).filter(
      (k) => !input || (isRequired(specs[k]) && !isSometimes(specs[k])),
    ),
    additionalProperties: false,
  };
}
