// Tries unit conversions on a formula's examples before the form is trusted with them.
import { prepare, resolved, withDefaults } from '../core/evaluate';
import {
  applies,
  changesOf,
  followed,
  type Grid,
  inOrder,
  known,
  LIMITS,
  type Row,
  resolve,
  type Spec,
  type Value,
  type Values,
} from '../core/fields';
import type { Specs } from '../core/formula';
import { between, converts, followers, type Move, moved, mover } from '../runtime/convert';

type Run = (inputs: Values) => Promise<Values | null>;

/** Share by which a result may drift, for formulas that round their factors or results. */
const DRIFT = 0.05;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Applies `f` to every number held by one part of an input. */
function mapPart(v: Value, part: string | undefined, f: (x: number) => number): Value {
  const one = (x: any) => (isNum(x) ? f(x) : x);
  if (part === undefined) return one(v);
  if (v === null || typeof v !== 'object') return v;
  if (part === '') {
    if (Array.isArray(v)) return (v as any[]).map(one);
    const g = v as Grid;
    return { ...g, rows: g.rows.map((r) => r.map(one)) };
  }
  return (v as Row[]).map((r) => ({ ...r, [part]: one(r[part]) }));
}

/** The numbers in one part of an input. */
function numbersIn(v: Value, part?: string): number[] {
  const out: number[] = [];
  mapPart(v, part, (x) => {
    out.push(x);
    return x;
  });
  return out;
}

/** A middling value for a blank optional input, so that its effect shows. */
function filler(s: Spec): number {
  const [lo, hi] = [s.min ?? 0, s.max ?? 100];
  const x = lo > 0 && hi / lo > 100 ? Math.sqrt(lo * hi) : lo <= 0 && hi > 10 ? 7.3 : (lo + hi) / 2;
  return s.integer ? Math.round(x) : Number(x.toPrecision(3));
}

interface Tally {
  compared: number;
  off?: string;
}

function compare(name: string, was: Spec, is: Spec, x: unknown, y: unknown, t: Tally) {
  if (!isNum(x) || !isNum(y) || t.off) return;
  if ((was.format ?? 'plain') !== (is.format ?? 'plain')) return;
  let move: Move | null = (v) => v;
  if (was.unit !== is.unit) move = was.unit && is.unit ? between(was, is) : null;
  else if (was.label !== is.label) move = null;
  if (!move) return;
  const want = move(x);
  if (!Number.isFinite(want)) return;
  t.compared++;
  const grain = (s: Spec) => (s.integer ? 1 : s.decimals !== undefined ? 10 ** -s.decimals : 0);
  const scale = Math.abs(move(x + 1) - want) || 1;
  const slack =
    DRIFT * Math.max(Math.abs(want), Math.abs(y)) +
    Math.max(grain(is), grain(was) * scale) * 1.5 +
    1e-9;
  if (Math.abs(want - y) > slack) t.off = `${name} is ${y}, expected about ${want}`;
}

function compareAll(spec: Specs, a: Values, ra: Values, b: Values, rb: Values, t: Tally) {
  const [oa, ob] = [resolved(spec, a, ra).outputs, resolved(spec, b, rb).outputs];
  for (const k of Object.keys(oa)) {
    const [w, n, x, y] = [oa[k], ob[k], ra[k], rb[k]];
    if (w.kind === 'number') compare(k, w, n, x, y, t);
    else if (!Array.isArray(x) || !Array.isArray(y) || x.length !== y.length) continue;
    else if (w.kind === 'list' && w.of?.kind === 'number')
      for (let i = 0; i < Math.min(x.length, 8); i++) compare(k, w.of, n.of!, x[i], y[i], t);
    else if (w.kind === 'table')
      for (const c of Object.keys(w.columns!)) {
        if (w.columns![c].kind !== 'number') continue;
        for (let i = 0; i < Math.min(x.length, 8); i++)
          compare(
            `${k}.${c}`,
            w.columns![c],
            n.columns![c],
            (x as Row[])[i][c],
            (y as Row[])[i][c],
            t,
          );
      }
  }
}

/** Why converting the fields that follow `c` can't be trusted, or null when it can. */
async function trial(spec: Specs, c: string, run: Run): Promise<string | null> {
  const { inputs } = spec;
  const open = known(inputs);
  const all = followers(inputs);
  const mine = all.filter((f) => followed(f.spec).includes(c));
  const ctl = inputs[c];
  const cases: Value[] = ctl.kind === 'boolean' ? [true, false] : Object.keys(ctl.options ?? {});
  const on = (k: string, v: Values) => applies(inputs[k], { ...open, ...v });

  let left = LIMITS.trials;
  let compared = 0;
  let tried = false;
  const go = (v: Values) => {
    left--;
    return run(v);
  };
  const seen = new Set<string>();
  for (const e of spec.examples) {
    if (left < 2) break;
    const a = withDefaults(inputs, e.inputs);
    if (!on(c, a)) continue;
    // Blank optional inputs get a value, since one of them may hide a dependence on `c`.
    const full = { ...a };
    for (const k of Object.keys(inputs)) {
      const s = resolve(inputs[k], a);
      if (s.kind === 'number' && s.optional && a[k] === null && on(k, a)) {
        if (!spec.solve?.inputs.includes(k)) full[k] = filler(s);
      }
    }
    let from = a;
    let ra: Values | null = null;
    let here = 0;
    for (const v of cases) {
      // A few cases of each example, so that later examples get a turn.
      if (left < 1 || here >= 4) break;
      if (v === a[c]) continue;
      const b0: Values = { ...a, [c]: v };
      // Choices whose default follows this one move along, as they do in the form.
      for (const k of inOrder(inputs)) {
        const s = inputs[k];
        if (k === c || !s.follows || (s.kind !== 'choice' && s.kind !== 'boolean')) continue;
        const [was, is] = [resolve(s, a).default, resolve(s, b0).default];
        if (is !== undefined && was !== is && a[k] === was) b0[k] = is;
      }
      const moves = mine.flatMap((f) => {
        const [was, is] = [resolve(f.spec, a), resolve(f.spec, b0)];
        const m = mover(f.spec, was, is, a, b0);
        return m && on(f.key, a) && on(f.key, b0) ? [{ ...f, m, is }] : [];
      });
      if (!moves.length || !converts(inputs, a, b0)) continue;
      tried = true;
      const key = JSON.stringify([
        v,
        Object.keys(a).map((k) => (!on(k, a) ? '-' : isNum(a[k]) ? 0 : a[k])),
      ]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (!ra) {
        if (JSON.stringify(full) !== JSON.stringify(a)) {
          ra = await go(full);
          if (ra) from = full;
        }
        ra ??= await go(a);
        if (!ra) break;
      }
      const after = (start: Values) => {
        const b: Values = { ...b0 };
        for (const k of Object.keys(start)) if (start[k] !== a[k]) b[k] = start[k];
        for (const f of moves) b[f.key] = mapPart(b[f.key], f.part, (x) => moved(x, f.m, f.is));
        return b;
      };
      if (!moves.some((f) => numbersIn(from[f.key], f.part).some((x) => x !== 0))) continue;
      let b = after(from);
      let rb = prepare(inputs, b).ok ? await go(b) : null;
      if (!rb && from !== a && left > 1) {
        // The made-up values may not suit the other case.
        from = a;
        ra = await go(a);
        if (!ra) break;
        b = after(a);
        rb = prepare(inputs, b).ok ? await go(b) : null;
      }
      if (!rb) continue;
      here++;
      const t: Tally = { compared: 0 };
      compareAll(spec, from, ra, b, rb, t);
      if (t.off) return `${c} ${a[c]} to ${v}: ${t.off}`;
      compared += t.compared;
    }
  }
  return tried && !compared ? `${c}: no result to compare` : null;
}

/**
 * The inputs with `convert: false` on each one whose unit conversions change the results
 * of the examples. Such a formula has an input that depends on the unit without saying so.
 */
export async function trusted(spec: Specs, run: Run): Promise<Record<string, Spec>> {
  const { inputs } = spec;
  const all = followers(inputs);
  const out = { ...inputs };
  const ctls = [...new Set(all.flatMap((f) => followed(f.spec)))];
  for (const c of ctls) {
    const ctl = Object.hasOwn(inputs, c) ? inputs[c] : undefined;
    if (!ctl || ctl.convert !== undefined || (ctl.kind !== 'choice' && ctl.kind !== 'boolean'))
      continue;
    const changes = all
      .filter((f) => followed(f.spec).includes(c))
      .flatMap((f) => changesOf(f.spec));
    if (!changes.some(([, , ch]) => ch.unit !== undefined)) continue;
    // Declared factors say the author has taken charge of this input.
    if (changes.some(([, , ch]) => typeof ch.convert === 'number' || Array.isArray(ch.convert)))
      continue;
    if (await trial(spec, c, run)) out[c] = { ...ctl, convert: false };
  }
  return out;
}
