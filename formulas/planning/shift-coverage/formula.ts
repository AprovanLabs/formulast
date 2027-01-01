import { check, defineFormula, f, refuse, round } from 'formulast';
import { solve } from './solve';

const MAX_PEOPLE = 30;
const MAX_SHIFTS = 21;
const MAX_SLOTS = 300;

const YES = new Set(['x', 'y', 'yes', 'true', '1', '✓', '✔', 'ok', 'free', 'available', 'a']);
const NO = new Set(['', 'n', 'no', 'false', '0', '-', '–', '—', 'off', 'busy', 'unavailable']);

function isFree(c: unknown, who: string, when: string): boolean {
  if (c === null || c === false || c === 0) return false;
  if (c === true || c === 1) return true;
  const t = String(c).trim().toLowerCase();
  if (YES.has(t)) return true;
  if (NO.has(t)) return false;
  return refuse(
    `"${String(c).slice(0, 20)}" for ${who} on ${when} is unclear. Use x for available or leave it blank.`,
    'availability',
  );
}

const key = (s: string) => s.trim().toLowerCase();
function names(list: string[], what: string) {
  const at = new Map<string, number>();
  list.forEach((n, i) => {
    check(n.trim(), `Name every ${what}.`, 'availability');
    check(
      !at.has(key(n)),
      `Two ${what === 'person' ? 'people' : 'shifts'} are named "${n.trim()}".`,
      'availability',
    );
    at.set(key(n), i);
  });
  return at;
}
const mins = (h: number) => Math.round(h * 60);
const hrs = (m: number) => m / 60;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const grid = (columns: string[], rows: Record<string, string>) => ({
  columns,
  labels: Object.keys(rows),
  rows: Object.values(rows).map((r) => [...r].map((c) => (c === 'x' ? 'x' : null))),
});

const cafe = grid(['Mon AM', 'Mon PM', 'Tue AM', 'Tue PM', 'Wed AM', 'Wed PM'], {
  Priya: 'x.xxx.',
  Marcus: 'xx.x.x',
  Elena: '.xx.xx',
  Tom: 'x..xx.',
  Aisha: '.x.x.x',
  Jonas: 'xxx...',
});

export default defineFormula({
  title: 'Shift coverage',
  summary:
    'Assigns people to shifts within their availability and hour limits and shows which shifts stay short.',
  about:
    'Mark who can work each shift. The schedule fills as many slots as possible, then spreads any shortfall so shifts are covered in similar proportion, then evens out the hours each person works. Nobody is booked twice on one shift or beyond their hour limit. Shifts are treated as separate blocks that do not overlap, and rest rules and skills are not considered. "Proven optimal" means no schedule can fill more slots. When every shift has the same length the whole schedule is solved exactly by augmenting paths in cost order; with mixed lengths a bounded search is used and may stop short of proof. Up to 30 people and 21 shifts.',
  tags: [
    'shift scheduling',
    'staff rota',
    'roster',
    'employee schedule',
    'volunteer shifts',
    'who works which shift',
    'staffing coverage',
    'how to schedule shifts',
  ],
  equation: 'maximize filled slots\nthen minimize Σ filledₛ² ÷ neededₛ\nthen minimize Σ hoursₚ²',
  sources: [
    {
      title:
        'Ahuja, Magnanti, and Orlin, Network Flows: Theory, Algorithms, and Applications (1993)',
    },
    {
      title: 'Ernst et al., Staff scheduling and rostering: A review (2004)',
      url: 'https://doi.org/10.1016/S0377-2217(03)00095-X',
    },
  ],
  inputs: {
    availability: f.grid({
      label: 'Availability',
      labels: true,
      min: 1,
      max: MAX_PEOPLE,
      minColumns: 1,
      maxColumns: MAX_SHIFTS,
      help: 'One row per person and one column per shift. Mark x when available and leave blank otherwise.',
    }),
    needed: f.integer({ label: 'People per shift', min: 0, max: 30, default: 1 }),
    shiftHours: f.number({ label: 'Hours per shift', unit: 'h', min: 0.25, max: 24, default: 8 }),
    maxHours: f.number({
      label: 'Most hours per person',
      unit: 'h',
      min: 0,
      max: 500,
      default: 40,
    }),
    shifts: f.table({
      label: 'Shifts that differ',
      max: MAX_SHIFTS,
      default: [],
      help: 'Optional. Name a shift from the grid to give it its own staffing or length.',
      columns: {
        shift: f.text({ label: 'Shift', maxLength: 80 }),
        staff: f.optional(f.integer({ label: 'People', min: 0, max: 30 })),
        hours: f.optional(f.number({ label: 'Hours', unit: 'h', min: 0.25, max: 24 })),
      },
    }),
    limits: f.table({
      label: 'Personal hour limits',
      max: MAX_PEOPLE,
      default: [],
      advanced: true,
      help: 'Optional. Overrides the limit for named people.',
      columns: {
        person: f.text({ label: 'Person', maxLength: 80 }),
        hours: f.number({ label: 'Most hours', unit: 'h', min: 0, max: 500 }),
      },
    }),
  },
  outputs: {
    coverage: f.percent({ label: 'Slots covered', decimals: 1 }),
    filled: f.integer({ label: 'Slots filled' }),
    open: f.integer({ label: 'Slots open' }),
    optimal: f.boolean({
      label: 'Proven optimal',
      help: 'Whether it is proven that no schedule fills more slots.',
    }),
    verdict: f.text({ label: 'How sure' }),
    gaps: f.table({
      label: 'Uncovered shifts',
      max: MAX_SHIFTS,
      columns: {
        shift: f.text({ label: 'Shift' }),
        short: f.integer({ label: 'Short by' }),
        reason: f.text({ label: 'Why' }),
      },
    }),
    schedule: f.table({
      label: 'Schedule',
      max: MAX_SHIFTS,
      columns: {
        shift: f.text({ label: 'Shift' }),
        staff: f.text({ label: 'Assigned' }),
        covered: f.integer({ label: 'Filled' }),
        required: f.integer({ label: 'Needed' }),
        hours: f.number({ label: 'Length', unit: 'h' }),
      },
    }),
    workload: f.table({
      label: 'Hours per person',
      max: MAX_PEOPLE,
      columns: {
        person: f.text({ label: 'Person' }),
        count: f.integer({ label: 'Shifts' }),
        hours: f.number({ label: 'Hours', unit: 'h' }),
        limit: f.number({ label: 'Limit', unit: 'h' }),
      },
    }),
    roster: f.grid({ label: 'Roster', labels: true, max: MAX_PEOPLE, maxColumns: MAX_SHIFTS }),
    assignments: f.hidden(
      f.table({
        label: 'Assignments',
        max: MAX_PEOPLE * MAX_SHIFTS,
        columns: {
          person: f.text({ label: 'Person' }),
          shift: f.text({ label: 'Shift' }),
          hours: f.number({ label: 'Hours', unit: 'h' }),
        },
      }),
    ),
  },
  compute: (i) => {
    const g = i.availability;
    const who = g.labels!.map((s) => s.trim());
    const what = g.columns.map((s) => s.trim());
    const pAt = names(who, 'person');
    const sAt = names(what, 'shift');
    const need = what.map(() => i.needed);
    const len = what.map(() => mins(i.shiftHours));
    const cap = who.map(() => mins(i.maxHours));
    const find = (
      at: Map<string, number>,
      n: string,
      field: string,
      kind: string,
      seen: Set<number>,
    ) => {
      const k = at.get(key(n));
      check(
        k !== undefined,
        `No ${kind} named "${clip(n.trim(), 40)}" in the availability grid.`,
        field,
      );
      check(!seen.has(k), `"${clip(n.trim(), 40)}" is listed twice.`, field);
      seen.add(k);
      return k;
    };
    const seenS = new Set<number>();
    for (const r of i.shifts) {
      if (!r.shift.trim() && r.staff === null && r.hours === null) continue;
      const s = find(sAt, r.shift, 'shifts', 'shift', seenS);
      if (r.staff !== null) need[s] = r.staff;
      if (r.hours !== null) len[s] = mins(r.hours);
    }
    const seenP = new Set<number>();
    for (const r of i.limits) cap[find(pAt, r.person, 'limits', 'person', seenP)] = mins(r.hours);
    const total = need.reduce((a, b) => a + b, 0);
    check(total > 0, 'No shift needs anyone. Ask for at least one person.', 'needed');

    check(
      total <= MAX_SLOTS,
      `That is ${total} slots. Plan at most ${MAX_SLOTS} at a time.`,
      'needed',
    );

    const free = g.rows.map((r, p) => r.map((c, s) => isFree(c, who[p], what[s])));
    const avail = free.map((r, p) => r.map((a, s) => a && need[s] > 0 && len[s] <= cap[p]));
    const sol = solve({ avail, need, len, cap });
    const on = sol.on;

    const used = who.map((_, p) => what.reduce((t, __, s) => t + (on[p][s] ? len[s] : 0), 0));
    const crew = what.map((_, s) => who.filter((__, p) => on[p][s]));
    const gaps = what.flatMap((_, s) => {
      const short = need[s] - crew[s].length;
      if (short <= 0) return [];
      const able = who.map((__, p) => p).filter((p) => free[p][s]);
      const idle = able.filter((p) => !on[p][s]);
      const parts: string[] = [];
      if (!able.length) parts.push('Nobody is available.');
      else {
        if (able.length < need[s]) parts.push(`Only ${able.length} available.`);
        if (idle.length) {
          const list = idle
            .slice(0, 4)
            .map((p) => clip(who[p], 30))
            .join(', ');
          const more = idle.length > 4 ? ` and ${idle.length - 4} more` : '';
          const blocked = idle.every((p) => used[p] + len[s] > cap[p]);
          parts.push(
            blocked
              ? `${list}${more} ${idle.length === 1 ? 'is' : 'are'} available but at the hour limit.`
              : `${list}${more} could not be placed.`,
          );
        }
      }
      return [{ shift: what[s], short, reason: parts.join(' ') }];
    });

    const verdict = sol.exact
      ? 'Exact: the most slots filled, with gaps and hours spread as evenly as possible.'
      : sol.proven
        ? 'No schedule fills more slots. The spread of gaps and hours is a good one but not proven best.'
        : `Best found within the search limit. At most ${sol.bound} slots could be filled.`;

    return {
      coverage: (100 * sol.filled) / total,
      filled: sol.filled,
      open: total - sol.filled,
      optimal: sol.proven,
      verdict,
      schedule: what.map((shift, s) => ({
        shift,
        staff: clip(crew[s].join(', '), 2000) || '—',
        covered: crew[s].length,
        required: need[s],
        hours: hrs(len[s]),
      })),
      gaps,
      workload: who.map((person, p) => ({
        person,
        count: on[p].filter(Boolean).length,
        hours: round(hrs(used[p]), 4),
        limit: round(hrs(cap[p]), 4),
      })),
      roster: {
        columns: what,
        labels: who,
        rows: on.map((r) => r.map((x) => (x ? 'On' : null))),
      },
      assignments: what.flatMap((shift, s) =>
        who.flatMap((person, p) => (on[p][s] ? [{ person, shift, hours: hrs(len[s]) }] : [])),
      ),
    };
  },
  checks: {
    'Only available people are assigned': (o, i) => {
      const g = i.availability;
      const pAt = new Map(g.labels!.map((n, k) => [n.trim(), k]));
      const sAt = new Map(g.columns.map((n, k) => [n.trim(), k]));
      return o.assignments.every((a) =>
        isFree(g.rows[pAt.get(a.person)!][sAt.get(a.shift)!], '', ''),
      );
    },
    'Hour limits hold': (o) => o.workload.every((w) => w.hours <= w.limit + 1e-6),
    'Counts agree': (o) =>
      o.assignments.length === o.filled &&
      o.schedule.every((s) => s.covered <= s.required) &&
      o.schedule.reduce((t, s) => t + s.covered, 0) === o.filled &&
      o.gaps.reduce((t, s) => t + s.short, 0) === o.open,
    'No open slot has an idle person with room': (o) =>
      o.gaps.every((gap) => !gap.reason.includes('could not be placed')),
  },
  probes: [0, 1, 2, 3].map((kind) => {
    const columns = Array.from({ length: MAX_SHIFTS }, (_, s) => `S${s + 1}`);
    const labels = Array.from({ length: MAX_PEOPLE }, (_, p) => `P${p + 1}`);
    return {
      availability: {
        columns,
        labels,
        rows: labels.map((_, p) =>
          columns.map((__, s) =>
            kind === 2 ||
            (kind === 3 ? ((p + 1) * (s + 7) * 2654435761) % 97 < 30 : (p * 7 + s * 3) % 5 < 3)
              ? 'x'
              : null,
          ),
        ),
      },
      needed: kind === 2 ? 14 : kind === 3 ? 10 : 12,
      shiftHours: 6,
      maxHours: kind >= 2 ? 100 : 40,
      shifts: kind === 1 ? columns.map((shift, s) => ({ shift, hours: 3 + ((s * 5) % 7) })) : [],
      limits: [],
    };
  }),
  examples: [
    {
      title: 'Café shifts over three days',
      inputs: {
        availability: cafe,
        needed: 2,
        shiftHours: 6,
        maxHours: 18,
        shifts: [{ shift: 'Wed PM', staff: 4 }],
        limits: [{ person: 'Tom', hours: 12 }],
      },
      outputs: {
        filled: 13,
        open: 1,
        optimal: true,
        gaps: [{ shift: 'Wed PM', short: 1, reason: 'Only 3 available.' }],
      },
    },
    {
      title: 'Everyone covered',
      inputs: {
        availability: grid(['Sat', 'Sun'], { Ana: 'xx', Ben: 'x.', Cy: '.x' }),
        needed: 2,
      },
      outputs: {
        coverage: 100,
        optimal: true,
        schedule: [
          { shift: 'Sat', staff: 'Ana, Ben' },
          { shift: 'Sun', staff: 'Ana, Cy' },
        ],
      },
    },
    {
      title: 'Short-staffed weekend',
      inputs: {
        availability: grid(['Fri', 'Sat', 'Sun', 'Mon'], { Dee: 'xxx.', Eli: 'xxx.', Fay: 'xxx.' }),
        needed: 3,
        maxHours: 16,
      },
      outputs: {
        filled: 6,
        open: 6,
        coverage: 50,
        optimal: true,
        schedule: [{ covered: 2 }, { covered: 2 }, { covered: 2 }, { covered: 0 }],
      },
    },
    {
      title: 'Mixed shift lengths',
      inputs: {
        availability: grid(['Open', 'Close', 'Inventory'], { Gus: 'xxx', Hana: 'x..', Ivo: '.x.' }),
        maxHours: 10,
        shifts: [
          { shift: 'Open', hours: 6 },
          { shift: 'Close', hours: 6 },
          { shift: 'Inventory', hours: 10 },
        ],
      },
      outputs: {
        filled: 3,
        optimal: true,
        schedule: [{ staff: 'Hana' }, { staff: 'Ivo' }, { staff: 'Gus' }],
      },
    },
  ],
  refusals: [
    {
      inputs: { availability: { columns: ['Mon'], labels: ['A'], rows: [['maybe']] } },
      message: 'unclear',
    },
    {
      inputs: { availability: cafe, shifts: [{ shift: 'Sun', staff: 2 }] },
      message: 'No shift named',
    },
  ],
});
