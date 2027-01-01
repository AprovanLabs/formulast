import { check, dayNumber, defineFormula, f, MONTHS, parseDate } from 'formulast';
import { type CalendarEvent, dateAt, ics } from 'formulast/lib/clock';
import { CROP_NAMES, CROPS, type Crop, type CropKey, GROUPS, type Method } from './crops';
import { fallPlan, latestPlanting, type Plan, type Span, springPlan, type Task } from './schedule';

const TASKS: Record<Task, string> = {
  indoors: 'Sow indoors',
  transplant: 'Transplant',
  direct: 'Direct sow',
  harvest: 'Harvest',
};

const date = (n: number) => dateAt(n, 'lastFrost');
const short = (n: number) => {
  const d = parseDate(date(n));
  return `${MONTHS[d.month - 1].slice(0, 3)} ${d.day}`;
};
const range = ([a, b]: Span) => {
  if (a === b) return short(a);
  const [x, y] = [parseDate(date(a)), parseDate(date(b))];
  return x.month === y.month && b - a < 31 ? `${short(a)}–${y.day}` : `${short(a)}–${short(b)}`;
};
const BAR: Record<Task, string> = {
  indoors: 'Indoors',
  transplant: 'Transplant',
  direct: 'Sow',
  harvest: 'Harvest',
};

const clean = (t: string) =>
  t
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters break calendar files
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const pick = (...keys: CropKey[]) => keys.map((crop) => ({ crop }));

export default defineFormula({
  title: 'Planting schedule',
  summary:
    'Works out when to sow, transplant, and harvest vegetables from your spring and fall frost dates.',
  about:
    'Spring planting follows each crop’s frost tolerance: hardy crops go out 2–4 weeks before the average last frost, semi-hardy ones 0–2 weeks before, tender ones in the 2 weeks after, and very tender ones 2–4 weeks after. Indoor sowing is timed so seedlings are ready when that window opens. Fall planting counts back from the first fall frost, adding time for slower growth and two more weeks for frost-tender crops. Days to maturity count from outdoor planting and default to the middle of a typical range; enter your seed packet’s figure if you have it. A harvest window spans the earliest possible picking to the end of the latest, and stops at frost for tender crops. Regional guides differ by a couple of weeks, and soil warmth matters too. When both seasons are planned, a fall planting must come after the spring one. Seasons that cross New Year work as well.',
  tags: [
    'planting calendar',
    'seed starting',
    'frost dates',
    'vegetable garden',
    'when to plant',
    'when to start seeds indoors',
    'fall garden',
    'last frost',
    'transplanting',
    'garden planner',
  ],
  equation:
    'spring planting = last frost + offset (hardy −4 to −2 wk, semi-hardy −2 to 0, tender 0 to +2, very tender +2 to +4)\nindoor sowing = first planting day − seedling age\nharvest = planting + days to maturity, lasting the harvest period\nlatest fall planting = first fall frost − (days to maturity + harvest time + fall factor + 14 days if tender)',
  sources: [
    {
      title: 'Colorado State University Extension, Vegetable Planting Guide (GardenNotes #720)',
      url: 'https://extension.colostate.edu/resource/vegetable-planting-guide/',
    },
    {
      title: 'Purdue Extension HO-186, Indiana Vegetable Planting Calendar',
      url: 'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
    },
    {
      title: 'Rutgers Cooperative Extension FS787, Starting Vegetable Seeds Indoors',
      url: 'https://extension.rutgers.edu/sites/default/files/pubs/fs787.pdf',
    },
    {
      title: 'Texas A&M AgriLife Extension, Texas Home Vegetable Gardening Guide, Table 9',
      url: 'https://agrilifeextension.tamu.edu/library/gardening/texas-home-vegetable-gardening-guide/',
    },
    {
      title: 'University of Nebraska–Lincoln Extension G1343, Fall Vegetable Gardening',
      url: 'https://extensionpubs.unl.edu/publication/g1343/2006/html/view',
    },
  ],
  chart: {
    type: 'timeline',
    title: 'Growing season',
    table: 'bars',
    label: 'bar',
    start: 'start',
    end: 'end',
    lane: 'crop',
    group: 'task',
    lines: [
      { x: 'springMark', label: 'Last frost' },
      { x: 'fallMark', label: 'First frost' },
    ],
  },
  inputs: {
    lastFrost: f.date({
      label: 'Last spring frost',
      help: 'The average date frost ends in spring where you garden.',
    }),
    firstFrost: f.date({
      label: 'First fall frost',
      help: 'When frost usually returns at the end of the same season.',
    }),
    season: f.choice({
      label: 'Planting season',
      options: { spring: 'Spring', fall: 'Fall harvest', both: 'Spring and fall' },
      default: 'spring',
    }),
    crops: f.table({
      label: 'Crops',
      min: 0,
      max: 20,
      columns: {
        crop: f.choice({ label: 'Crop', options: CROP_NAMES }),
        days: f.optional(
          f.integer({
            label: 'Days to maturity',
            min: 10,
            max: 300,
            help: 'From the seed packet. Leave blank for a typical figure.',
          }),
        ),
      },
    }),
    seedlings: f.choice({
      label: 'Transplanted crops',
      options: { indoors: 'Start seeds indoors', bought: 'Buy transplants' },
      default: 'indoors',
      help: 'Applies to crops such as tomatoes, peppers, and broccoli.',
    }),
    addOwn: f.boolean({ label: 'Add crops of my own', default: false }),
    ownCrops: f.table({
      label: 'Your own crops',
      when: { addOwn: true },
      min: 1,
      max: 10,
      columns: {
        name: f.text({ label: 'Crop', maxLength: 30 }),
        group: f.choice({ label: 'Frost tolerance', options: GROUPS, default: 'tender' }),
        days: f.integer({ label: 'Days to maturity', min: 10, max: 300 }),
        indoors: f.integer({
          label: 'Weeks indoors',
          min: 0,
          max: 16,
          default: 0,
          help: '0 sows the seed outdoors.',
        }),
        harvest: f.integer({ label: 'Harvest days', min: 0, max: 180, default: 14 }),
      },
    }),
    fallHarvest: f.integer({
      label: 'Harvest time to allow in fall',
      unit: 'days',
      min: 0,
      max: 90,
      default: 14,
      advanced: true,
      when: { season: ['fall', 'both'] },
      help: 'Capped at each crop’s usual harvest period. 0 gives the latest date that still reaches a first picking.',
    }),
    fallFactor: f.integer({
      label: 'Fall factor',
      unit: 'days',
      min: 0,
      max: 30,
      default: 14,
      advanced: true,
      when: { season: ['fall', 'both'] },
      help: 'Extra growing time for shorter, cooler days.',
    }),
    events: f.choice({
      label: 'Calendar events',
      options: { window: 'Span the whole window', opening: 'Only the opening day' },
      default: 'window',
      advanced: true,
    }),
  },
  outputs: {
    firstTask: f.date({ label: 'First task' }),
    firstTaskName: f.text({ label: 'What to do first' }),
    firstHarvest: f.date({ label: 'First harvest' }),
    lastHarvest: f.date({ label: 'Last harvest' }),
    seasonLength: f.integer({ label: 'Frost-free season', unit: 'days' }),
    notes: f.optional(f.text({ label: 'Notes', multiline: true, maxLength: 10000 })),
    plan: f.table({
      label: 'Plan by crop',
      max: 72,
      columns: {
        crop: f.text({ label: 'Crop' }),
        sow: f.optional(f.text({ label: 'Sow indoors' })),
        plant: f.text({ label: 'Plant out' }),
        harvest: f.text({ label: 'Harvest' }),
      },
    }),
    bars: f.hidden(
      f.table({
        label: 'Timeline bars',
        max: 216,
        columns: {
          crop: f.text({ label: 'Crop' }),
          bar: f.text({ label: 'Bar label' }),
          task: f.choice({ label: 'Task', options: TASKS }),
          start: f.date({ label: 'From' }),
          end: f.date({ label: 'Through' }),
        },
      }),
    ),
    windows: f.hidden(
      f.table({
        label: 'All windows',
        max: 216,
        columns: {
          crop: f.text({ label: 'Crop' }),
          season: f.choice({ label: 'Season', options: { spring: 'Spring', fall: 'Fall' } }),
          task: f.choice({ label: 'Task', options: TASKS }),
          start: f.date({ label: 'From' }),
          end: f.date({ label: 'Through' }),
        },
      }),
    ),
    deadlines: f.hidden(
      f.table({
        label: 'Crop details',
        max: 36,
        columns: {
          crop: f.text({ label: 'Crop' }),
          group: f.choice({ label: 'Frost tolerance', options: GROUPS }),
          method: f.choice({
            label: 'Started from',
            options: {
              indoors: 'Seeds indoors',
              bought: 'Bought plants',
              direct: 'Seeds outdoors',
            },
          }),
          days: f.integer({ label: 'Days to maturity' }),
          harvestDays: f.integer({ label: 'Harvest period' }),
          latest: f.optional(f.date({ label: 'Latest fall planting' })),
        },
      }),
    ),
    springMark: f.hidden(f.optional(f.date({ label: 'Spring frost marker' }))),
    fallMark: f.hidden(f.optional(f.date({ label: 'Fall frost marker' }))),
    calendar: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 50000 }),
  },
  compute: (i) => {
    const spring = dayNumber(i.lastFrost);
    const fall = dayNumber(i.firstFrost);
    check(
      fall > spring,
      'The first fall frost must come after the last spring frost. South of the equator, put it in the following year.',
      'firstFrost',
    );
    check(
      fall - spring <= 365,
      'Keep both frost dates within one year of each other.',
      'firstFrost',
    );
    check(
      i.lastFrost >= '1000-01-01' && i.firstFrost <= '9000-12-31',
      'Choose frost dates between the years 1000 and 9000.',
      'lastFrost',
    );
    const own = i.addOwn ? i.ownCrops : [];
    check(i.crops.length + own.length > 0, 'Add at least one crop.', 'crops');

    const notes: string[] = [];
    const seen = new Map<string, number>();
    const used = new Set<string>();
    const unique = (name: string) => {
      const k = name.toLowerCase();
      let n = seen.get(k) ?? 0;
      let out = name;
      do {
        n++;
        out = n === 1 ? name : `${name} (${n})`;
      } while (used.has(out.toLowerCase()));
      seen.set(k, n);
      used.add(out.toLowerCase());
      return out;
    };

    const chosen: { crop: Crop; method: Method }[] = [];
    for (const row of i.crops) {
      const base = CROPS.get(row.crop)!;
      const name = unique(base.name);
      const method: Method =
        i.seedlings === 'bought' && base.methods.includes('bought') ? 'bought' : base.methods[0];
      chosen.push({ crop: { ...base, name, days: row.days ?? base.days }, method });
    }
    for (const row of own) {
      const name = clean(row.name);
      check(name, 'Give each of your own crops a name.', 'ownCrops');
      const method: Method = row.indoors > 0 ? 'indoors' : 'direct';
      chosen.push({
        method,
        crop: {
          name: unique(name),
          group: row.group,
          methods: [method],
          age: [row.indoors, row.indoors],
          days: row.days,
          harvest: row.harvest,
        },
      });
    }

    const seasons: ('spring' | 'fall')[] = i.season === 'both' ? ['spring', 'fall'] : [i.season];
    const plans: { crop: string; season: 'spring' | 'fall'; method: Method; p: Plan }[] = [];
    const autumn = (crop: Crop, method: Method, before: Plan | null) =>
      fallPlan(crop, method, spring, fall, i.fallHarvest, i.fallFactor, before);
    for (const { crop, method } of chosen)
      for (const season of seasons) {
        if (season === 'fall' && crop.springOnly) {
          notes.push(`${crop.name} is left out of the fall plan; it is usually a spring planting.`);
          continue;
        }
        const early = springPlan(crop, method, spring, fall);
        const before = i.season === 'both' ? early : null;
        const p = season === 'spring' ? early : autumn(crop, method, before);
        if (!p && before && autumn(crop, method, null)) {
          notes.push(
            `${crop.name}: this season has no room for a separate fall planting after the spring one.`,
          );
          continue;
        }
        if (!p) {
          notes.push(
            `${crop.name} (${season}) needs ${crop.days} days and doesn’t fit this season. Try a faster variety.`,
          );
          continue;
        }
        if (p.trimmed)
          notes.push(
            season === 'fall' && before
              ? `${crop.name} (fall): the planting window is cut short to follow the spring one.`
              : `${crop.name} (${season}): the planting window is cut short to fit the season.`,
          );
        plans.push({ crop: crop.name, season, method, p });
      }
    check(
      plans.length,
      'None of these crops fits between your frost dates. Check the dates or choose faster crops.',
      'crops',
    );

    const first = (p: Plan) => (p.sow ?? p.plant)[0];
    plans.sort((x, y) => first(x.p) - first(y.p));
    // Keep each crop's rows together, in order of its earliest task.
    const order = new Map<string, number>();
    for (const x of plans) if (!order.has(x.crop)) order.set(x.crop, order.size);

    const spans: { crop: string; season: 'spring' | 'fall'; task: Task; s: Span }[] = [];
    for (const { crop, season, method, p } of plans) {
      if (p.sow) spans.push({ crop, season, task: 'indoors', s: p.sow });
      spans.push({ crop, season, task: method === 'direct' ? 'direct' : 'transplant', s: p.plant });
      spans.push({ crop, season, task: 'harvest', s: p.harvest });
    }
    const byDate = spans.slice().sort((x, y) => x.s[0] - y.s[0]);
    const byCrop = spans.slice().sort((x, y) => order.get(x.crop)! - order.get(y.crop)!);
    const title = (x: (typeof spans)[number]) =>
      `${TASKS[x.task]}: ${x.crop}${x.season === 'fall' ? ' (fall)' : ''}`;

    const events: CalendarEvent[] = byDate.map((x) => ({
      title: title(x),
      start: date(x.s[0]),
      end: date((i.events === 'window' ? x.s[1] : x.s[0]) + 1),
      description: `Window: ${range(x.s)}`,
    }));
    let calendar = ics(events, { name: 'Planting schedule' });
    if (calendar.length > 50000)
      calendar = ics(
        events.map(({ description: _, ...e }) => e),
        { name: 'Planting schedule' },
      );

    const harvests = plans.map((x) => x.p.harvest);
    const lastDay = Math.max(...harvests.map((h) => h[1]));
    const springMark = i.season === 'fall' && byDate[0].s[0] > spring + 30 ? null : i.lastFrost;
    const fallMark = i.season === 'spring' && lastDay < fall - 30 ? null : i.firstFrost;
    const width =
      Math.max(lastDay, fallMark ? fall : lastDay) -
      Math.min(byDate[0].s[0], springMark ? spring : Infinity) +
      1;
    return {
      firstTask: date(byDate[0].s[0]),
      firstTaskName: title(byDate[0]),
      firstHarvest: date(Math.min(...harvests.map((h) => h[0]))),
      lastHarvest: date(lastDay),
      seasonLength: fall - spring,
      notes: notes.join('\n').slice(0, 10000) || null,
      springMark,
      fallMark,
      bars: byCrop.map((x) => ({
        crop: i.season === 'both' && x.season === 'fall' ? `${x.crop} (fall)` : x.crop,
        // Label only bars wide enough to hold the word on a phone.
        bar:
          ((x.s[1] - x.s[0] + 1) / width) * 340 >= BAR[x.task].length * 7 + 12 ? BAR[x.task] : '',
        task: x.task,
        start: date(x.s[0]),
        end: date(x.s[1]),
      })),
      plan: plans.map(({ crop, season, p }) => ({
        crop: i.season === 'both' && season === 'fall' ? `${crop} (fall)` : crop,
        sow: p.sow ? range(p.sow) : null,
        plant: range(p.plant),
        harvest: range(p.harvest),
      })),
      windows: byCrop.map((x) => ({
        crop: x.crop,
        season: x.season,
        task: x.task,
        start: date(x.s[0]),
        end: date(x.s[1]),
      })),
      deadlines: chosen.map(({ crop, method }) => {
        const latest = latestPlanting(crop, fall, i.fallHarvest, i.fallFactor);
        const before = i.season === 'both' ? springPlan(crop, method, spring, fall) : null;
        const fits = !crop.springOnly && autumn(crop, method, before);
        return {
          crop: crop.name,
          group: crop.group,
          method,
          days: crop.days,
          harvestDays: crop.harvest,
          latest: fits ? date(latest) : null,
        };
      }),
      calendar,
    };
  },
  checks: {
    'Windows run forward': (o) => o.windows.every((w) => w.start <= w.end),
    'Harvest follows planting': (o) =>
      o.firstHarvest > o.firstTask && o.lastHarvest >= o.firstHarvest,
    'Calendar fits': (o) => o.calendar.length <= 50000,
    'Fall plantings follow spring ones': (o) => {
      const ends = new Map<string, string>();
      for (const w of o.windows)
        if (w.season === 'spring' && w.task !== 'harvest') ends.set(`${w.task} ${w.crop}`, w.end);
      return o.windows.every(
        (w) => w.season === 'spring' || w.start > (ends.get(`${w.task} ${w.crop}`) ?? ''),
      );
    },
  },
  probes: [
    {
      season: 'both',
      lastFrost: '2027-02-01',
      firstFrost: '2027-12-15',
      crops: Array.from({ length: 20 }, () => ({ crop: 'brusselsSprouts' as const })),
      addOwn: true,
      ownCrops: Array.from({ length: 10 }, (_, n) => ({
        name: `${n}${';,'.repeat(14)}`,
        group: 'hardy' as const,
        days: 60,
        indoors: 6,
      })),
    },
  ],
  examples: [
    {
      title: 'Backyard vegetable garden',
      inputs: {
        lastFrost: '2027-04-25',
        firstFrost: '2027-10-20',
        crops: pick('broccoli', 'pea', 'lettuce', 'carrot', 'tomato', 'bushBean', 'pepper'),
      },
      outputs: {
        firstTask: '2027-02-07',
        firstTaskName: 'Sow indoors: Broccoli',
        firstHarvest: '2027-05-27',
        lastHarvest: '2027-10-20',
        seasonLength: 178,
      },
    },
    {
      title: 'Fall garden',
      inputs: {
        lastFrost: '2027-04-10',
        firstFrost: '2027-10-25',
        season: 'fall',
        crops: pick('broccoli', 'spinach', 'carrot', 'bushBean'),
      },
      outputs: {
        firstTask: '2027-05-17',
        firstHarvest: '2027-09-13',
        lastHarvest: '2027-10-25',
        deadlines: [
          { latest: '2027-07-19' },
          { latest: '2027-08-08' },
          { latest: '2027-07-14' },
          { latest: '2027-07-22' },
        ],
      },
    },
    {
      title: 'Latest sowing for bok choy',
      inputs: {
        lastFrost: '2027-04-25',
        firstFrost: '2027-10-10',
        season: 'fall',
        crops: [],
        addOwn: true,
        ownCrops: [{ name: 'Bok choy', group: 'semiHardy', days: 37, harvest: 14 }],
      },
      outputs: {
        firstTask: '2027-07-23',
        windows: [
          { task: 'direct', start: '2027-07-23', end: '2027-08-06' },
          { task: 'harvest', start: '2027-09-12', end: '2027-10-10' },
        ],
      },
    },
    {
      title: 'Bought transplants south of the equator',
      inputs: {
        lastFrost: '2027-10-01',
        firstFrost: '2028-04-20',
        crops: pick('tomato', 'bushBean'),
        seedlings: 'bought',
        events: 'opening',
      },
      outputs: {
        firstTask: '2027-10-01',
        firstHarvest: '2027-11-23',
        lastHarvest: '2028-02-26',
        windows: [
          { crop: 'Bush bean', task: 'direct', start: '2027-10-01', end: '2027-10-15' },
          { crop: 'Bush bean', task: 'harvest', start: '2027-11-23', end: '2027-12-21' },
          { crop: 'Tomato', task: 'transplant', start: '2027-10-15', end: '2027-10-29' },
          { crop: 'Tomato', task: 'harvest', start: '2028-01-03', end: '2028-02-26' },
        ],
      },
    },
    {
      title: 'Short northern season',
      inputs: {
        lastFrost: '2027-06-01',
        firstFrost: '2027-09-05',
        season: 'both',
        crops: [{ crop: 'tomato', days: 80 }, { crop: 'radish' }],
        fallHarvest: 0,
        fallFactor: 10,
      },
      outputs: {
        firstTask: '2027-04-20',
        firstHarvest: '2027-06-06',
        lastHarvest: '2027-09-05',
        seasonLength: 96,
      },
    },
  ],
  refusals: [
    {
      inputs: { lastFrost: '2027-10-01', firstFrost: '2027-04-20', crops: pick('pea') },
      message: 'must come after',
    },
    {
      inputs: { lastFrost: '2027-06-15', firstFrost: '2027-08-15', crops: pick('sweetPotato') },
      message: 'None of these crops',
    },
  ],
});
