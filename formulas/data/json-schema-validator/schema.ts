// A bounded validator for a subset of JSON Schema draft 2020-12.
import { type Json, refuse } from 'formulast';
import {
  canon,
  child,
  clip,
  codePoints,
  Dict,
  equal,
  has,
  isObj,
  meter,
  parsePointer,
  preview,
  typeOf,
  unfragment,
} from '../_shared/w1-json-core';
import { BadPattern, compileRegex, type Matcher } from '../_shared/w1-json-regex';

export type Problem = { path: string; keyword: string; schemaPath: string; message: string };
type Loc = { up: Loc | null; k: string | number };
type Check = (v: Json, at: Loc | null, out: boolean) => boolean;
type Sub = { check: Check };

const MAX_ERRORS = 200;
const MAX_DEPTH = 120;
const DRAFT = /^https?:\/\/json-schema\.org\/draft\/2020-12\/schema#?$/;

const set = (s: string) => {
  const d = new Dict<true>();
  for (const k of s.split(' ')) d.set(k, true);
  return d;
};
const NOTES = set(
  'title description default examples deprecated readOnly writeOnly $comment contentEncoding contentMediaType contentSchema',
);
const UNSUPPORTED = set(
  'unevaluatedItems unevaluatedProperties $dynamicRef $dynamicAnchor $anchor $vocabulary $recursiveRef $recursiveAnchor additionalItems dependencies disallow extends divisibleBy requires id nullable discriminator',
);
const TYPES = set('null boolean object array number string integer');

const where = (at: Loc | null) => {
  const parts: string[] = [];
  for (let p = at; p; p = p.up) parts.push(child('', p.k));
  return parts.reverse().join('');
};

/** Mantissa and power of ten of a number's shortest decimal form. */
function dec(x: number): [bigint, number] {
  let [m, e] = String(Math.abs(x)).split('e');
  let exp = e ? Number(e) : 0;
  const dot = m.indexOf('.');
  if (dot >= 0) {
    exp -= m.length - dot - 1;
    m = m.slice(0, dot) + m.slice(dot + 1);
  }
  return [BigInt(m), exp];
}
const ten = (n: number) => BigInt(`1${'0'.repeat(n)}`);

export function isMultiple(x: number, d: number): boolean {
  if (Number.isSafeInteger(x) && Number.isSafeInteger(d)) return x % d === 0;
  const [a, ea] = dec(x);
  const [b, eb] = dec(d);
  const e = Math.min(ea, eb);
  return (a * ten(ea - e)) % (b * ten(eb - e)) === 0n;
}

export function validate(schema: Json, data: Json) {
  const errors: Problem[] = [];
  let total = 0;
  let depth = 0;
  const ignored = new Dict<true>();
  let formats = false;
  const spend = meter(
    30000,
    'Validating this document against this schema takes more than 30,000 work steps. Simplify the schema or its patterns, or use a smaller document.',
  );
  const bad = (at: string, m: string): never =>
    refuse(`Schema${at ? ` at ${clip(at, 80)}` : ''}: ${m}`, 'schema');
  const err = (out: boolean, at: Loc | null, sp: string, keyword: string, msg: () => string) => {
    if (out) {
      total++;
      if (errors.length < MAX_ERRORS) spend(10);
      if (errors.length < MAX_ERRORS)
        errors.push({ path: where(at), keyword, schemaPath: sp, message: msg() });
    }
    return false;
  };

  const subs = new Dict<Sub>();
  const refs: { ref: string; at: string; to: Sub }[] = [];

  const regex = (p: Json, at: string): Matcher => {
    if (typeof p !== 'string') return bad(at, 'a pattern must be a string.');
    spend(10 + p.length * 2);
    try {
      return compileRegex(p, 'ecma', spend);
    } catch (e) {
      if (e instanceof BadPattern) return bad(at, `pattern "${clip(p, 60)}": ${e.message}`);
      throw e;
    }
  };
  const num = (v: Json, at: string): number =>
    typeof v === 'number' ? v : bad(at, 'expected a number.');
  const size = (v: Json, at: string): number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 0
      ? v
      : bad(at, 'expected a whole number of 0 or more.');
  const names = (v: Json, at: string): string[] => {
    if (!Array.isArray(v) || v.some((s) => typeof s !== 'string'))
      return bad(at, 'expected a list of property names.');
    if (new Set(v).size !== v.length) bad(at, 'property names must be unique.');
    return v as string[];
  };
  const map = (v: Json, at: string): [string, Check][] => {
    if (!isObj(v)) return bad(at, 'expected an object of schemas.');
    return Object.keys(v).map((k) => [k, compile(v[k], child(at, k))]);
  };
  const list = (v: Json, at: string): Check[] => {
    if (!Array.isArray(v) || !v.length) return bad(at, 'expected a non-empty list of schemas.');
    return v.map((s, i) => compile(s, child(at, i)));
  };
  const same = (a: Json, b: Json) => {
    if (typeof a === 'string' && typeof b === 'string') spend(a.length >> 5);
    return equal(a, b, spend);
  };

  const compile = (s: Json, sp: string): Check => {
    const c = build(s, sp);
    subs.set(sp, { check: c });
    return c;
  };

  const build = (s: Json, sp: string): Check => {
    if (s === true) return () => true;
    if (s === false)
      return (_v, at, out) => err(out, at, sp, 'false', () => 'No value is allowed here.');
    if (!isObj(s)) return bad(sp, 'a schema must be an object or a boolean.');
    const checks: Check[] = [];
    const get = (k: string): Json | undefined => (has(s, k) ? s[k] : undefined);
    const P = (k: string) => child(sp, k);

    for (const k of Object.keys(s)) {
      const v = s[k];
      const kp = P(k);
      const add = (c: Check) => checks.push(c);
      const fail = (out: boolean, at: Loc | null, msg: () => string) => err(out, at, kp, k, msg);
      const bound = (kind: 'number' | 'string' | 'array' | 'object', min: boolean) => {
        const lim = kind === 'number' ? num(v, kp) : size(v, kp);
        const excl = k.startsWith('exclusive');
        add((x, at, out) => {
          let n: number;
          if (kind === 'number') {
            if (typeof x !== 'number') return true;
            n = x;
          } else if (kind === 'string') {
            if (typeof x !== 'string') return true;
            spend(x.length >> 2);
            n = codePoints(x);
          } else if (kind === 'array') {
            if (!Array.isArray(x)) return true;
            n = x.length;
          } else {
            if (!isObj(x)) return true;
            n = Object.keys(x).length;
            spend(n >> 2);
          }
          const ok = min ? (excl ? n > lim : n >= lim) : excl ? n < lim : n <= lim;
          if (ok) return true;
          return fail(out, at, () => {
            const rel = excl ? (min ? 'more than' : 'less than') : min ? 'at least' : 'at most';
            if (kind === 'number') return `${n} must be ${rel} ${lim}.`;
            const unit =
              kind === 'string' ? 'characters' : kind === 'array' ? 'items' : 'properties';
            return `Has ${n} ${unit}; needs ${rel} ${lim}.`;
          });
        });
      };

      switch (k) {
        case '$schema':
          if (typeof v !== 'string') bad(kp, 'expected a string.');
          else if (!DRAFT.test(v))
            bad(kp, `only draft 2020-12 is supported, not "${clip(v, 80)}".`);
          break;
        case '$id':
          if (typeof v !== 'string') bad(kp, 'expected a string.');
          if (sp !== '') bad(kp, '$id below the root is not supported.');
          break;
        case '$defs':
        case 'definitions':
          map(v, kp);
          break;
        case '$ref': {
          if (typeof v !== 'string') return bad(kp, 'expected a string.');
          const to: Sub = { check: () => true };
          refs.push({ ref: v, at: kp, to });
          add((x, at, out) => to.check(x, at, out));
          break;
        }
        case 'format':
          if (typeof v !== 'string') bad(kp, 'expected a string.');
          formats = true;
          break;
        case 'type': {
          const ts = Array.isArray(v) ? v : [v];
          if (!ts.length || new Set(ts).size !== ts.length)
            bad(kp, 'expected distinct type names.');
          for (const t of ts)
            if (typeof t !== 'string' || !TYPES.has(t)) bad(kp, `unknown type ${preview(t, 40)}.`);
          const allowed = new Set(ts as string[]);
          const label = ts.join(' or ');
          add((x, at, out) => {
            const t = typeOf(x);
            if (allowed.has(t) || (t === 'number' && allowed.has('integer') && Number.isInteger(x)))
              return true;
            return fail(
              out,
              at,
              () =>
                `Expected ${label} but got ${t === 'number' && !Number.isInteger(x) && allowed.has('integer') ? 'a fractional number' : t}.`,
            );
          });
          break;
        }
        case 'enum': {
          if (!Array.isArray(v)) return bad(kp, 'expected a list of values.');
          const keys = new Dict<true>();
          for (const e of v) keys.set(canon(e), true);
          add((x, at, out) => {
            const c = canon(x);
            spend(c.length >> 3);
            return (
              keys.has(c) ||
              fail(out, at, () => `${preview(x, 60)} is not one of ${preview(v, 100)}.`)
            );
          });
          break;
        }
        case 'const':
          add(
            (x, at, out) =>
              same(x, v) ||
              fail(out, at, () => `Expected ${preview(v, 80)} but got ${preview(x, 60)}.`),
          );
          break;
        case 'minimum':
          bound('number', true);
          break;
        case 'maximum':
          bound('number', false);
          break;
        case 'exclusiveMinimum':
        case 'exclusiveMaximum':
          if (typeof v === 'boolean')
            bad(kp, 'a boolean here is draft-04 syntax; draft 2020-12 uses a number.');
          bound('number', k === 'exclusiveMinimum');
          break;
        case 'minLength':
          bound('string', true);
          break;
        case 'maxLength':
          bound('string', false);
          break;
        case 'minItems':
          bound('array', true);
          break;
        case 'maxItems':
          bound('array', false);
          break;
        case 'minProperties':
          bound('object', true);
          break;
        case 'maxProperties':
          bound('object', false);
          break;
        case 'multipleOf': {
          const d = num(v, kp);
          if (d <= 0) bad(kp, 'must be greater than 0.');
          add((x, at, out) => {
            if (typeof x !== 'number') return true;
            if (x === 0) return true;
            spend(
              Number.isSafeInteger(x) && Number.isSafeInteger(d)
                ? 1
                : 20 + Math.abs(Math.log10(Math.abs(x)) - Math.log10(d)),
            );
            return isMultiple(x, d) || fail(out, at, () => `${x} is not a multiple of ${d}.`);
          });
          break;
        }
        case 'pattern': {
          const re = regex(v, kp);
          add(
            (x, at, out) =>
              typeof x !== 'string' ||
              re(x, false, spend) ||
              fail(
                out,
                at,
                () => `${preview(x, 60)} does not match the pattern ${clip(v as string, 80)}.`,
              ),
          );
          break;
        }
        case 'uniqueItems':
          if (typeof v !== 'boolean') bad(kp, 'expected true or false.');
          if (v)
            add((x, at, out) => {
              if (!Array.isArray(x)) return true;
              const seen = new Dict<number>();
              for (let i = 0; i < x.length; i++) {
                const c = canon(x[i]);
                spend(1 + (c.length >> 3));
                const j = seen.get(c);
                if (j !== undefined) return fail(out, at, () => `Items ${j} and ${i} are equal.`);
                seen.set(c, i);
              }
              return true;
            });
          break;
        case 'required': {
          const req = names(v, kp);
          add((x, at, out) => {
            if (!isObj(x)) return true;
            spend(req.length);
            let ok = true;
            for (const r of req)
              if (!has(x, r)) {
                ok = fail(out, at, () => `Missing required property "${clip(r, 80)}".`);
                if (!out) return false;
              }
            return ok;
          });
          break;
        }
        case 'dependentRequired': {
          if (!isObj(v)) return bad(kp, 'expected an object.');
          const deps = Object.keys(v).map((d) => [d, names(v[d], child(kp, d))] as const);
          add((x, at, out) => {
            if (!isObj(x)) return true;
            let ok = true;
            for (const [d, req] of deps) {
              spend(1);
              if (!has(x, d)) continue;
              spend(req.length);
              for (const r of req)
                if (!has(x, r)) {
                  ok = fail(out, at, () => `"${clip(d, 60)}" requires "${clip(r, 60)}".`);
                  if (!out) return false;
                }
            }
            return ok;
          });
          break;
        }
        case 'dependentSchemas': {
          const deps = map(v, kp);
          add((x, at, out) => {
            if (!isObj(x)) return true;
            let ok = true;
            for (const [d, c] of deps) {
              spend(1);
              if (has(x, d) && !c(x, at, out)) {
                ok = false;
                if (!out) return false;
              }
            }
            return ok;
          });
          break;
        }
        case 'propertyNames': {
          const c = compile(v, kp);
          add((x, at, out) => {
            if (!isObj(x)) return true;
            let ok = true;
            for (const n of Object.keys(x)) {
              spend(1);
              if (!c(n, at, false)) {
                ok = fail(
                  out,
                  { up: at, k: n },
                  () => `Property name "${clip(n, 80)}" is not allowed.`,
                );
                if (!out) return false;
              }
            }
            return ok;
          });
          break;
        }
        case 'allOf': {
          const cs = list(v, kp);
          add((x, at, out) => {
            let ok = true;
            for (const c of cs)
              if (!c(x, at, out)) {
                ok = false;
                if (!out) return false;
              }
            return ok;
          });
          break;
        }
        case 'anyOf': {
          const cs = list(v, kp);
          add((x, at, out) => {
            for (const c of cs) if (c(x, at, false)) return true;
            return fail(out, at, () => `Matches none of the ${cs.length} allowed schemas.`);
          });
          break;
        }
        case 'oneOf': {
          const cs = list(v, kp);
          add((x, at, out) => {
            let n = 0;
            for (const c of cs) if (c(x, at, false) && ++n > 1 && !out) return false;
            return (
              n === 1 ||
              fail(
                out,
                at,
                () => `Matches ${n} of the ${cs.length} schemas; exactly one must match.`,
              )
            );
          });
          break;
        }
        case 'not': {
          const c = compile(v, kp);
          add(
            (x, at, out) =>
              !c(x, at, false) || fail(out, at, () => 'Matches a schema that is forbidden.'),
          );
          break;
        }
        case 'properties':
        case 'patternProperties':
        case 'additionalProperties':
        case 'items':
        case 'prefixItems':
        case 'contains':
        case 'minContains':
        case 'maxContains':
        case 'if':
        case 'then':
        case 'else':
          break;
        default:
          if (UNSUPPORTED.has(k)) bad(kp, `the keyword "${k}" is not supported.`);
          if (!NOTES.has(k) && ignored.size < 10) ignored.set(clip(k, 40), true);
      }
    }

    // Object members.
    const props = get('properties');
    const pats = get('patternProperties');
    const extra = get('additionalProperties');
    if (props !== undefined || pats !== undefined || extra !== undefined) {
      const named = props === undefined ? [] : map(props, P('properties'));
      const known = new Dict<true>();
      for (const [n] of named) known.set(n, true);
      const pp =
        pats === undefined
          ? []
          : map(pats, P('patternProperties')).map(
              ([r, c]) => [regex(r, child(P('patternProperties'), r)), c] as const,
            );
      const ap = P('additionalProperties');
      const rest = extra === undefined || extra === true ? null : compile(extra, ap);
      checks.push((x, at, out) => {
        if (!isObj(x)) return true;
        let ok = true;
        spend(named.length);
        for (const [n, c] of named)
          if (has(x, n) && !c(x[n], { up: at, k: n }, out)) {
            ok = false;
            if (!out) return false;
          }
        if (!pp.length && !rest) return ok;
        for (const n of Object.keys(x)) {
          spend(1);
          let hit = known.has(n);
          const here = { up: at, k: n };
          for (const [re, c] of pp)
            if (re(n, false, spend)) {
              hit = true;
              if (!c(x[n], here, out)) {
                ok = false;
                if (!out) return false;
              }
            }
          if (!hit && rest) {
            const good =
              extra === false
                ? err(
                    out,
                    here,
                    ap,
                    'additionalProperties',
                    () => `Property "${clip(n, 80)}" is not allowed.`,
                  )
                : rest(x[n], here, out);
            if (!good) {
              ok = false;
              if (!out) return false;
            }
          }
        }
        return ok;
      });
    }

    // Array items.
    const pre = get('prefixItems');
    const items = get('items');
    if (Array.isArray(items))
      bad(P('items'), 'a list here is older-draft syntax; draft 2020-12 uses prefixItems.');
    if (pre !== undefined || items !== undefined) {
      const head = pre === undefined ? [] : list(pre, P('prefixItems'));
      const ip = P('items');
      const tail = items === undefined || items === true ? null : compile(items, ip);
      checks.push((x, at, out) => {
        if (!Array.isArray(x)) return true;
        let ok = true;
        const n = Math.min(head.length, x.length);
        for (let i = 0; i < n; i++)
          if (!head[i](x[i], { up: at, k: i }, out)) {
            ok = false;
            if (!out) return false;
          }
        if (!tail || x.length <= head.length) return ok;
        if (items === false)
          return err(
            out,
            at,
            ip,
            'items',
            () => `Has ${x.length} items; at most ${head.length} allowed.`,
          );
        for (let i = head.length; i < x.length; i++)
          if (!tail(x[i], { up: at, k: i }, out)) {
            ok = false;
            if (!out) return false;
          }
        return ok;
      });
    }
    const cont = get('contains');
    const lo = get('minContains');
    const hi = get('maxContains');
    const least = lo === undefined ? 1 : size(lo, P('minContains'));
    const most = hi === undefined ? Number.POSITIVE_INFINITY : size(hi, P('maxContains'));
    if (cont !== undefined) {
      const cp = P('contains');
      const c = compile(cont, cp);
      checks.push((x, at, out) => {
        if (!Array.isArray(x)) return true;
        let n = 0;
        for (let i = 0; i < x.length; i++) {
          spend(1);
          if (c(x[i], null, false)) n++;
          if (n >= least && most === Number.POSITIVE_INFINITY) return true;
        }
        if (n < least)
          return err(
            out,
            at,
            lo === undefined ? cp : P('minContains'),
            lo === undefined ? 'contains' : 'minContains',
            () => `${n} items match "contains"; needs at least ${least}.`,
          );
        if (n > most)
          return err(
            out,
            at,
            P('maxContains'),
            'maxContains',
            () => `${n} items match "contains"; at most ${most} allowed.`,
          );
        return true;
      });
    }

    // Conditionals.
    const cond = get('if');
    const yes = get('then');
    const no = get('else');
    const tc = yes === undefined ? null : compile(yes, P('then'));
    const ec = no === undefined ? null : compile(no, P('else'));
    if (cond !== undefined) {
      const ic = compile(cond, P('if'));
      if (tc || ec)
        checks.push((x, at, out) => {
          const c = ic(x, at, false) ? tc : ec;
          return c ? c(x, at, out) : true;
        });
    }

    if (!checks.length)
      return () => {
        spend(1);
        return true;
      };
    return (x, at, out) => {
      spend(checks.length);
      if (++depth > MAX_DEPTH)
        refuse(
          'The schema recurses too deeply, possibly through a $ref loop that never descends into the data.',
          'schema',
        );
      let ok = true;
      for (const c of checks)
        if (!c(x, at, out)) {
          ok = false;
          if (!out) break;
        }
      depth--;
      return ok;
    };
  };

  const root = compile(schema, '');
  for (const r of refs) {
    if (r.ref[0] !== '#')
      bad(r.at, `only local references starting with "#" are supported, not "${clip(r.ref, 80)}".`);
    const frag = unfragment(r.ref.slice(1));
    if (frag === null) return bad(r.at, 'malformed percent-encoding in $ref.');
    if (frag !== '' && frag[0] !== '/')
      bad(r.at, `anchor references such as "${clip(r.ref, 60)}" are not supported.`);
    const ts = parsePointer(frag);
    if (typeof ts === 'string') return bad(r.at, ts);
    let p = '';
    for (const t of ts) p = child(p, t);
    const target = subs.get(p);
    if (!target)
      return bad(r.at, `"${clip(r.ref, 80)}" does not point to a schema in this document.`);
    r.to.check = target.check;
  }
  root(data, null, true);
  return { errors, total, ignored: ignored.keys(), formats };
}
