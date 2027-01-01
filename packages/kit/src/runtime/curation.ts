// Hand-picked formulas for browsing. Ids missing from a catalog are skipped, and gaps fill
// themselves, so a catalog of any size still has something to show.

import { initialInputs, leadOf, resolved } from '../core/evaluate';
import { formatValue } from '../core/format';
import type { Outcome, Specs } from '../core/formula';
import { type Entry, words } from './catalog';
import { CATEGORIES, SUBJECTS } from './categories';

/** A question people ask, and the formula that answers it. */
export interface Pick {
  id: string;
  ask: string;
}

const p = (id: string, ask: string): Pick => ({ id, ask });

/** Short formulas worth trying on the home page, with a tab label for each. */
const TRIALS: Pick[] = [
  p('compound-interest', 'Savings'),
  p('tip-and-split', 'Split bill'),
  p('projectile-motion', 'Ball throw'),
  p('birthday-problem', 'Birthdays'),
  p('percent-change', 'Percent change'),
  p('loan-payment', 'Loan'),
];

/** Questions shown on the home page, in order. */
const QUESTIONS: Pick[] = [
  p('mortgage-payment', 'What will my mortgage cost each month?'),
  p('date-difference', 'How many days until then?'),
  p('hiking-time', 'How long will this hike take?'),
  p('transfer-time', 'How long will that download take?'),
  p('credit-card-payoff', 'When will my credit card be paid off?'),
  p('running-pace', 'What pace do I need for a 5K?'),
  p('sunrise-sunset', 'When does the sun rise and set?'),
  p('dice-probability', 'What are the odds of this roll?'),
  p('hourly-to-salary', 'What’s my hourly pay as a salary?'),
  p('final-grade-needed', 'What do I need on the final?'),
  p('paint-needed', 'How much paint should I buy?'),
  p('escape-velocity', 'How fast to escape Earth’s gravity?'),
  p('dog-age', 'How old is my dog in human years?'),
  p('electricity-cost', 'What does this appliance cost to run?'),
  p('savings-goal', 'How much should I save each month?'),
  p('time-zone-offset', 'What time is it over there?'),
  p('sleep-cycles', 'When should I go to bed?'),
  p('road-trip-cost', 'What will this road trip cost?'),
  p('ev-charging', 'How long will my car take to charge?'),
  p('sample-size', 'How many people should I survey?'),
  p('pizza-dough', 'How much flour for pizza night?'),
  p('stacked-discounts', 'What do I pay after two discounts?'),
  p('break-even-point', 'How many sales cover my costs?'),
  p('roman-numerals', 'How do I write that in Roman numerals?'),
  p('loan-payment', 'What will this loan cost each month?'),
  p('business-days', 'How many workdays are left?'),
  p('recipe-scaling', 'How do I scale this recipe?'),
  p('return-on-investment', 'What return did I make?'),
  p('current-ratio', 'Can this business cover its bills?'),
  p('descriptive-statistics', 'What’s the average of these numbers?'),
];

/** Well-known formulas, best first. They lead their category. */
const POPULAR = (
  'tip-and-split percent-change grade-point-average stacked-discounts unit-price-comparison ' +
  'length-conversion temperature-conversion mass-conversion volume-conversion data-size-conversion ' +
  'date-difference business-days time-zone-offset age-in-years add-to-date ' +
  'road-trip-cost ev-charging commute-cost car-lease-payment ' +
  'compound-interest loan-payment savings-goal credit-card-payoff debt-payoff budget-split ' +
  'mortgage-payment home-affordability rent-vs-buy rent-split cap-rate ' +
  'take-home-pay hourly-to-salary sales-tax progressive-tax pay-raise ' +
  'compound-annual-growth dollar-cost-averaging net-present-value black-scholes ' +
  'return-on-investment break-even-point markup-and-margin startup-runway current-ratio ' +
  'running-pace body-mass-index daily-energy-expenditure heart-rate-zones one-rep-max ' +
  'recipe-scaling coffee-ratio cooking-volume-to-weight pizza-dough bakers-percentage ' +
  'paint-needed concrete-volume flooring-needed tile-needed gravel-and-mulch ' +
  'dog-age hiking-time raised-bed-soil aquarium-volume ' +
  'dice-probability tournament-bracket poker-outs print-3d-cost ' +
  'fraction-arithmetic quadratic-equation prime-factorization logarithm ' +
  'plane-shape-area solid-volume pythagorean-theorem triangle-solver circle-properties ' +
  'descriptive-statistics sample-size confidence-interval ab-test-significance ' +
  'projectile-motion free-fall kinematics kinetic-and-potential-energy ' +
  'molar-mass dilution ph-and-poh ideal-gas-law ' +
  'sunrise-sunset moon-phase wind-chill heat-index ' +
  'ohms-law led-resistor resistor-color-code battery-life voltage-divider ' +
  'gear-ratio beam-deflection torque-power-speed belt-and-pulley ' +
  'transfer-time ipv4-subnet number-base-converter uptime-sla chmod-permissions ' +
  'llm-token-cost llm-memory confusion-matrix-metrics softmax ' +
  'word-count reading-time case-conversion roman-numerals base64 ' +
  'aspect-ratio depth-of-field color-contrast video-file-size'
).split(' ');
const RANK = new Map(POPULAR.map((id, i) => [id, i]));

/** Searches offered as a starting point. */
export const SUGGESTIONS = ['mortgage', 'split a bill', 'days between dates', 'paint', 'BMI'];

/** Former addresses of formulas, each with the formula that replaced it. */
export const MOVED: Readonly<Record<string, string>> = {
  'hexadecimal-and-binary-converter': 'number-base-converter',
};

/** The first example of a formula and its leading result, as text. */
export interface Preview {
  example: string;
  label: string;
  value: string;
}

/** A preview when the leading result is short enough to show in a list. */
export function previewOf(spec: Specs, initial: Outcome): Preview | undefined {
  if (!initial.ok || !spec.examples[0]) return undefined;
  const inputs = initialInputs(spec);
  const k = leadOf(spec, inputs, initial.outputs);
  if (!k) return undefined;
  const v = initial.outputs[k];
  if (v === null || v === undefined || v === '') return undefined;
  const s = resolved(spec, inputs, initial.outputs).outputs[k];
  const value = formatValue(s, v);
  if (value.length > 22 || value.includes('\n')) return undefined;
  return { example: spec.examples[0].title, label: s.label, value };
}

const byTitle = (a: Entry, b: Entry) => a.title.localeCompare(b.title, 'en', { numeric: true });

/** Entries with the well-known ones first, then the rest by title. */
export function popularFirst(entries: Entry[]): Entry[] {
  const rank = (e: Entry) => RANK.get(e.id) ?? Infinity;
  return [...entries].sort((a, b) => rank(a) - rank(b) || byTitle(a, b));
}

export const byName = (entries: Entry[]) => [...entries].sort(byTitle);

/** One entry from each category in turn, so a fallback mix stays varied. */
function spread(entries: Entry[]): Entry[] {
  const order = SUBJECTS.flatMap((s) => s.categories);
  const at = (c: string) => (order.includes(c) ? order.indexOf(c) : order.length);
  const seen = new Map<string, number>();
  return popularFirst(entries)
    .map((e) => {
      const n = seen.get(e.category) ?? 0;
      seen.set(e.category, n + 1);
      return { e, n };
    })
    .sort((a, b) => a.n - b.n || at(a.e.category) - at(b.e.category))
    .map((x) => x.e);
}

export type Picked = { entry: Entry; ask: string };

function choose(list: Pick[], entries: Entry[], count: number, skip: string[] = []): Picked[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out: Picked[] = [];
  const taken = new Set(skip);
  for (const { id, ask } of list) {
    const entry = byId.get(id);
    if (!entry || taken.has(id) || out.length >= count) continue;
    taken.add(id);
    out.push({ entry, ask });
  }
  if (out.length < count)
    for (const entry of spread(entries)) {
      if (out.length >= count) break;
      if (!taken.has(entry.id)) out.push({ entry, ask: entry.title });
    }
  return out;
}

/** Formulas to try on the home page. `ask` is a short label. */
export const trialsOf = (entries: Entry[], count = 4) => choose(TRIALS, entries, count);

/** Questions for the home page, leaving out those already on show. */
export function questionsOf(entries: Entry[], count = 8, skip: string[] = []) {
  const shown = entries.filter((e) => e.preview);
  return choose(QUESTIONS, shown.length >= count ? shown : entries, count, skip);
}

/** A topic shared by several formulas of one category. */
export interface Topic {
  id: string;
  title: string;
  ids: Set<string>;
}

const UPPER = new Set(
  'ai apr apy bmi bmr cidr cnn diy ev gpa ip irr iso led llm noi ph rf roi rpm saas sla sre url usb utc vat'.split(
    ' ',
  ),
);
const titled = (t: string) =>
  t
    .split(' ')
    .map((w, i) =>
      w === 'ph'
        ? 'pH'
        : w === 'saas'
          ? 'SaaS'
          : UPPER.has(w)
            ? w.toUpperCase()
            : i
              ? w
              : w[0].toUpperCase() + w.slice(1),
    )
    .join(' ');

const ASKING = /^(how|what|when|why|which|where|is|can|do|does|should|will|my|i)\b/;

/**
 * A handful of topics drawn from the tags formulas share. Each covers several formulas and
 * overlaps little with those already chosen.
 */
export function topicsOf(entries: Entry[], most = 7): Topic[] {
  if (entries.length < 8) return [];
  const own = new Set(
    CATEGORIES.filter((c) => entries.some((e) => e.category === c.id)).flatMap((c) =>
      words(`${c.id} ${c.title}`),
    ),
  );
  const found = new Map<string, { name: string; ids: Set<string> }>();
  for (const e of entries)
    for (const raw of e.tags) {
      const name = raw.trim().toLowerCase();
      if (!name || name.length > 22 || name.split(/\s+/).length > 2 || ASKING.test(name)) continue;
      if (/\d/.test(name) || !/^[a-z]/.test(name)) continue;
      const w = words(name);
      if (!w.length || w.every((x) => own.has(x))) continue;
      const key = w.join(' ');
      const t = found.get(key) ?? { name, ids: new Set<string>() };
      t.ids.add(e.id);
      found.set(key, t);
    }
  const least = Math.max(2, Math.ceil(entries.length / 20));
  const pool = [...found.entries()].filter(
    ([, t]) => t.ids.size >= least && t.ids.size <= entries.length * 0.6,
  );
  const out: Topic[] = [];
  const covered = new Set<string>();
  while (out.length < most) {
    let best: (typeof pool)[number] | undefined;
    let score = 0;
    for (const c of pool) {
      const ids = [...c[1].ids];
      const fresh = ids.filter((id) => !covered.has(id)).length;
      if (fresh < Math.max(1, ids.length / 2)) continue;
      const s = fresh + ids.length * 0.25;
      if (s > score || (s === score && best && c[0] < best[0])) [best, score] = [c, s];
    }
    if (!best) break;
    for (const id of best[1].ids) covered.add(id);
    out.push({
      id: best[1].name.replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''),
      title: titled(best[1].name),
      ids: best[1].ids,
    });
  }
  return out.length >= 2 ? out : [];
}
