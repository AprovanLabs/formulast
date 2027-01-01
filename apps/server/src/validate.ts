import {
  fromJsonSchema,
  type JsonSchemaType,
  type jsonSchemaValidator,
} from '@modelcontextprotocol/server';
import {
  Ajv,
  AjvJsonSchemaValidator,
  addFormats,
} from '@modelcontextprotocol/server/validators/ajv';
import { BUDGET } from './config';

/** An error message cut to a bounded length. */
export const brief = (s: string) =>
  s.length > BUDGET.errorChars ? `${s.slice(0, BUDGET.errorChars - 1)}…` : s;

// Stops at the first problem, so the cost and the message don't grow with the input.
// Unknown keywords fail at startup, since this engine would otherwise skip them.
const ajv = new Ajv({
  strictSchema: true,
  strictTypes: false,
  strictTuples: false,
  strictRequired: false,
  validateFormats: true,
  validateSchema: false,
  allErrors: false,
});
addFormats(ajv);
const engine = new AjvJsonSchemaValidator(ajv);

/** The one validator for every JSON Schema the server checks. */
export const validator: jsonSchemaValidator = {
  getValidator<T>(schema: JsonSchemaType) {
    const check = engine.getValidator<T>(schema);
    return (input) => {
      const r = check(input);
      return r.valid ? r : { ...r, errorMessage: brief(r.errorMessage) };
    };
  },
};

export const compile = (schema: object) =>
  fromJsonSchema<Record<string, unknown>>(schema as JsonSchemaType, validator);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Whether the part of a message outside a tool's arguments is small enough to read.
 * The protocol checks that part itself, and tool arguments go through `validator`.
 */
export function fits(message: unknown): boolean {
  const params = isRecord(message) && message.method === 'tools/call' ? message.params : null;
  const args = isRecord(params) && isRecord(params.arguments) ? params.arguments : null;
  let left = BUDGET.envelopeChars;
  const walk = (v: unknown, depth: number): boolean => {
    if (v === args) return true;
    left -= 2;
    if (typeof v === 'string') left -= v.length;
    if (left < 0) return false;
    if (typeof v !== 'object' || v === null) return true;
    if (depth >= BUDGET.envelopeDepth) return false;
    if (Array.isArray(v)) {
      if (v.length * 2 > left) return false;
      return v.every((x) => walk(x, depth + 1));
    }
    for (const k in v) {
      left -= k.length;
      if (!walk((v as Record<string, unknown>)[k], depth + 1)) return false;
    }
    return true;
  };
  return walk(message, 0);
}
