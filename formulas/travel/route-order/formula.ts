import { check, defineFormula, type Field, f, type Grid, radians, refuse, seeded } from 'formulast';
import { distance, wrap180 } from 'formulast/lib/geo';
import { drawRoute } from './map';
import { costOf, EXACT, type Problem, solveTour } from './tour';

const MOST = 60;
const GRID = 30;
const MILE = 1609.344;

const miles = { units: { mi: { unit: 'mi' } } };
const km = (label: string, help?: string) =>
  f.number({ label, unit: 'km', decimals: 2, help, follows: miles });
const flat = (label: string, help?: string) => f.number({ label, help });
const time = (label: string, help?: string) => f.duration({ label, help });

const legs = (m: (label: string) => Field<number>) =>
  f.table({
    label: 'Legs',
    columns: {
      leg: f.integer({ label: 'Leg' }),
      from: f.text({ label: 'From' }),
      to: f.text({ label: 'To' }),
      length: m('Length'),
      running: m('Total so far'),
    },
  });

const BOUND = 'No order can be shorter than this.';
const SAVED = 'Compared with visiting the stops in the order entered.';

function unique(raw: string[], field: string) {
  const seen = new Map<string, number>();
  const names = raw.map((t, i) => {
    const name = t.trim();
    check(name, `Give stop ${i + 1} a name.`, field);
    check(!seen.has(name), `Two stops are named "${name}". Give each stop its own name.`, field);
    seen.set(name, i);
    return name;
  });
  return { names, seen };
}

const places = (rows: [string, number, number][]) =>
  rows.map(([name, lat, lon]) => ({ name, lat, lon }));
const points = (rows: [string, number, number][]) => rows.map(([name, x, y]) => ({ name, x, y }));
const square = (names: string[], minutes: (number | null)[][]): Grid<number | null> => ({
  columns: names,
  labels: names,
  rows: minutes.map((r) => r.map((m) => (m === null ? null : m * 60))),
});

const chicago = places([
  ['Union Station', 41.8786, -87.6403],
  ['Navy Pier', 41.8917, -87.6086],
  ['Wrigley Field', 41.9484, -87.6553],
  ['Garfield Park', 41.8863, -87.7172],
  ['Museum of Science', 41.7906, -87.5831],
  ['United Center', 41.8807, -87.6742],
  ['Lincoln Park Zoo', 41.9211, -87.634],
  ['Chinatown', 41.8525, -87.632],
]);
const warehouse = points([
  ['Dock', 0, 0],
  ['A3', 12, 4],
  ['C7', 30, 22],
  ['B1', 18, 2],
  ['D2', 6, 25],
  ['B9', 20, 14],
  ['E5', 34, 8],
  ['Packing', 40, 30],
]);
const errands = square(
  ['Office', 'Clinic', 'School', 'Library', 'Depot', 'Harbor'],
  [
    [0, 14, 22, 9, 18, 25],
    [16, 0, 11, 17, 20, 12],
    [21, 13, 0, 24, 10, 15],
    [10, 18, 23, 0, 16, 27],
    [19, 22, 9, 15, 0, 21],
    [26, 11, 16, 28, 20, 0],
  ],
);

function scatter(n: number, seed: number) {
  const r = seeded(seed);
  return Array.from({ length: n }, (_, i) => ({
    name: `Stop ${i + 1}`,
    x: Math.round(r() * 1000),
    y: Math.round(r() * 1000),
  }));
}
function bigGrid() {
  const r = seeded(9);
  const names = Array.from({ length: GRID }, (_, i) => `S${i + 1}`);
  return square(
    names,
    names.map((_, i) => names.map((_, j) => (i === j ? 0 : 5 + Math.floor(r() * 90)))),
  );
}
const ring = Array.from({ length: 20 }, (_, i) => {
  const a = (((i * 7) % 20) / 20) * 2 * Math.PI;
  return {
    name: `P${i + 1}`,
    x: Math.round(1e4 * Math.cos(a)) / 100,
    y: Math.round(1e4 * Math.sin(a)) / 100,
  };
});

type Leg = { leg: number; from: string; to: string; length: number; running: number };

export default defineFormula({
  title: 'Route order',
  summary: 'Finds the shortest order in which to visit a list of stops.',
  about: `Give stops as latitude and longitude, as x and y on a flat plan, or as a table of travel times between them. The route starts at the first stop unless you name another, and can return there, finish at a chosen stop, or end wherever is shortest. With up to ${EXACT} stops to arrange, the answer is exact. Larger routes use a search that improves many candidate orders and reports a lower bound that no order can beat. Distances from coordinates are straight lines, over a spherical Earth for latitude and longitude, so real roads are longer. Travel times may differ by direction. Time spent at each stop is not included.`,
  tags: [
    'traveling salesman',
    'tsp',
    'route optimization',
    'multi stop route',
    'best order to visit places',
    'delivery route',
    'road trip planner',
    'shortest route',
    'waypoint order',
  ],
  equation:
    'minimize Σ d(stopₖ, stopₖ₊₁) over all orders\nHeld–Karp: C(S, j) = min over i of C(S − j, i) + d(i, j)',
  sources: [
    {
      title: 'Held and Karp, A Dynamic Programming Approach to Sequencing Problems (1962)',
      url: 'https://doi.org/10.1137/0110015',
    },
    {
      title: 'Held and Karp, The Traveling-Salesman Problem and Minimum Spanning Trees (1970)',
      url: 'https://doi.org/10.1287/opre.18.6.1138',
    },
    {
      title: 'Croes, A Method for Solving Traveling-Salesman Problems (1958)',
      url: 'https://doi.org/10.1287/opre.6.6.791',
    },
  ],
  inputs: {
    source: f.choice({
      label: 'Stops given as',
      options: { geo: 'Latitude, longitude', planar: 'x, y coordinates', times: 'Travel times' },
      default: 'geo',
    }),
    finish: f.choice({
      label: 'Finish',
      options: { round: 'Back at the start', fixed: 'At a chosen stop', open: 'Anywhere' },
      default: 'round',
    }),
    end: f.text({
      label: 'End at',
      help: 'Name of the last stop. Empty means the last one listed.',
      maxLength: 80,
      when: { finish: 'fixed' },
      default: '',
    }),
    start: f.optional(
      f.text({
        label: 'Start at',
        help: 'Name of the first stop. Empty means the first one listed.',
        maxLength: 80,
        advanced: true,
      }),
    ),
    units: f.choice({
      label: 'Distance unit',
      options: { km: 'Kilometers', mi: 'Miles' },
      default: 'km',
      when: { source: 'geo' },
    }),
    metric: f.choice({
      label: 'Measure distance',
      options: { straight: 'Straight line', grid: 'Along a grid' },
      default: 'straight',
      when: { source: 'planar' },
    }),
    places: f.table({
      label: 'Places',
      help: 'Decimal degrees, negative for south and west. The first place is the start.',
      max: MOST,
      default: [],
      when: { source: 'geo' },
      columns: {
        name: f.text({ label: 'Place', maxLength: 60 }),
        lat: f.number({ label: 'Latitude', unit: '°', min: -90, max: 90 }),
        lon: f.number({ label: 'Longitude', unit: '°', min: -180, max: 180 }),
      },
    }),
    points: f.table({
      label: 'Points',
      help: 'Any unit of length. The first point is the start.',
      max: MOST,
      default: [],
      when: { source: 'planar' },
      columns: {
        name: f.text({ label: 'Point', maxLength: 60 }),
        x: f.number({ label: 'x', min: -1e9, max: 1e9 }),
        y: f.number({ label: 'y', min: -1e9, max: 1e9 }),
      },
    }),
    times: f.grid({
      label: 'Travel times',
      help: 'From the row to the column. An empty cell takes the time in the other direction. The first row is the start.',
      of: f.optional(f.duration({ label: 'Travel time', min: 0, max: 30 * 86400 })),
      labels: true,
      square: true,
      max: GRID,
      minColumns: 0,
      maxColumns: GRID,
      default: { columns: [], labels: [], rows: [] },
      when: { source: 'times' },
    }),
  },
  outputs: {
    totalDistance: f.optional(km('Total distance')),
    totalLength: f.optional(flat('Total length')),
    totalTime: f.optional(time('Total travel time')),
    optimal: f.boolean({ label: 'Proven optimal' }),
    boundDistance: f.optional(km('Lower bound', BOUND)),
    boundLength: f.optional(flat('Lower bound', BOUND)),
    boundTime: f.optional(time('Lower bound', BOUND)),
    gap: f.optional(
      f.percent({
        label: 'At most above optimal',
        decimals: 1,
        help: 'How far this route could be above the shortest possible one.',
      }),
    ),
    saved: f.optional(f.percent({ label: 'Saved', decimals: 1, help: SAVED })),
    order: f.list({ label: 'Visiting order', of: f.text({ label: 'Stop' }) }),
    map: f.code({ label: 'Route map', syntax: 'svg', maxLength: 40000 }),
    distanceLegs: legs(km),
    lengthLegs: legs(flat),
    timeLegs: legs((label) => time(label === 'Length' ? 'Time' : label)),
    lead: f.text({ label: 'Leading output' }),
  },
  headline: 'lead',
  compute: (input) => {
    const { source, finish } = input;
    const field = source === 'geo' ? 'places' : source === 'planar' ? 'points' : 'times';
    let raw: string[];
    if (source === 'geo') raw = input.places.map((p) => p.name);
    else if (source === 'planar') raw = input.points.map((p) => p.name);
    else {
      const { columns, labels = [] } = input.times;
      // The form names a new row and column by number; either name will do.
      raw = labels.map((l, i) => {
        const [a, b] = [l.trim(), columns[i].trim()];
        const auto = (t: string) => !t || t === String(i + 1) || t === `Column ${i + 1}`;
        if (a === b || auto(b)) return a || b;
        if (auto(a)) return b;
        return refuse(
          `Row ${i + 1} is "${a}" but column ${i + 1} is "${b}". Use the same stops in the same order.`,
          'times',
        );
      });
    }
    check(raw.length >= 2, 'Enter at least two stops.', field);
    const { names, seen } = unique(raw, field);
    const N = names.length;

    const find = (t: string | null, fallback: number, at: string) => {
      const name = t?.trim();
      if (!name) return fallback;
      let i = seen.get(name);
      if (i === undefined) {
        const low = name.toLowerCase();
        const hits = names.flatMap((x, k) => (x.toLowerCase() === low ? [k] : []));
        if (hits.length === 1) i = hits[0];
      }
      check(i !== undefined, `No stop is named "${name}".`, at);
      return i;
    };
    const s = find(input.start, 0, 'start');
    const e = finish === 'fixed' ? find(input.end, s === N - 1 ? N - 2 : N - 1, 'end') : -1;
    check(
      e !== s,
      'Choose an end stop different from the start, or finish back at the start.',
      'end',
    );

    // Full cost matrix in input order.
    const full = new Float64Array(N * N);
    let xs: number[] = [];
    let ys: number[] = [];
    if (source === 'geo') {
      const per = input.units === 'mi' ? MILE : 1000;
      const P = input.places;
      for (let i = 0; i < N; i++)
        for (let j = i + 1; j < N; j++)
          full[i * N + j] = full[j * N + i] = distance(P[i], P[j]) / per;
      const mid = P.reduce((t, p) => t + p.lat, 0) / N;
      const squeeze = Math.max(0.05, Math.cos(radians(mid)));
      xs = P.map((p) => wrap180(p.lon - P[s].lon) * squeeze);
      ys = P.map((p) => p.lat);
    } else if (source === 'planar') {
      xs = input.points.map((p) => p.x);
      ys = input.points.map((p) => p.y);
      for (let i = 0; i < N; i++)
        for (let j = i + 1; j < N; j++) {
          const [dx, dy] = [xs[i] - xs[j], ys[i] - ys[j]];
          full[i * N + j] = full[j * N + i] =
            input.metric === 'grid' ? Math.abs(dx) + Math.abs(dy) : Math.hypot(dx, dy);
        }
    } else {
      const R = input.times.rows;
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          if (i === j) continue;
          const t = R[i][j] ?? R[j][i];
          check(t !== null, `Enter the travel time from ${names[i]} to ${names[j]}.`, 'times');
          full[i * N + j] = t;
        }
    }

    const ids = [s, ...names.map((_, i) => i).filter((i) => i !== s && i !== e)];
    const n = ids.length;
    const d = new Float64Array(n * n);
    const tail = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) d[i * n + j] = full[ids[i] * N + ids[j]];
      tail[i] =
        finish === 'round' ? full[ids[i] * N + s] : finish === 'fixed' ? full[ids[i] * N + e] : 0;
    }
    const problem: Problem = { n, d, tail, round: finish === 'round' };
    const tour = solveTour(problem);
    let inner = tour.order;
    // A round trip costs the same both ways on a map; show the one that starts earlier in the list.
    if (source !== 'times' && finish === 'round' && n > 2 && inner[1] > inner[n - 1])
      inner = [0, ...inner.slice(1).reverse()];
    const before = costOf(
      problem,
      ids.map((_, i) => i),
    );
    const path = inner.map((i) => ids[i]);
    if (finish === 'round') path.push(s);
    if (finish === 'fixed') path.push(e);

    const total = tour.cost;
    const bound = tour.optimal ? null : tour.bound;
    let run = 0;
    const rows: Leg[] = path.slice(1).map((b, i) => {
      const a = path[i];
      const length = full[a * N + b];
      run += length;
      return { leg: i + 1, from: names[a], to: names[b], length: length, running: run };
    });
    const only = <T>(k: string, v: T, none: T) => (source === k ? v : none);
    return {
      totalDistance: only<number | null>('geo', total, null),
      totalLength: only<number | null>('planar', total, null),
      totalTime: only<number | null>('times', total, null),
      optimal: tour.optimal,
      boundDistance: only<number | null>('geo', bound, null),
      boundLength: only<number | null>('planar', bound, null),
      boundTime: only<number | null>('times', bound, null),
      gap: tour.optimal || tour.bound <= 0 ? null : (100 * (tour.cost - tour.bound)) / tour.bound,
      saved: before > 0 ? Math.max(0, (100 * (before - tour.cost)) / before) : null,
      order: path.map((i) => names[i]),
      map:
        source === 'times'
          ? ''
          : drawRoute(xs, ys, names, path, source === 'planar' && input.metric === 'grid'),
      distanceLegs: only('geo', rows, []),
      lengthLegs: only('planar', rows, []),
      timeLegs: only('times', rows, []),
      lead: source === 'geo' ? 'totalDistance' : source === 'planar' ? 'totalLength' : 'totalTime',
    };
  },
  checks: {
    'Every stop is visited once': (o, i) => {
      const n =
        i.source === 'geo'
          ? i.places.length
          : i.source === 'planar'
            ? i.points.length
            : i.times.rows.length;
      const seen = i.finish === 'round' ? o.order.slice(0, -1) : o.order;
      return seen.length === n && new Set(seen).size === n;
    },
    'Round trips return to the start': (o, i) =>
      i.finish !== 'round' || o.order[0] === o.order[o.order.length - 1],
    'Legs add up and connect': (o) => {
      const all = [...o.distanceLegs, ...o.lengthLegs, ...o.timeLegs];
      const total = (o.totalDistance ?? o.totalLength ?? o.totalTime)!;
      const sum = all.reduce((t, l) => t + l.length, 0);
      return (
        Math.abs(sum - total) <= 1e-6 * Math.max(1, total) &&
        all.every((l, k) => l.from === o.order[k] && l.to === o.order[k + 1])
      );
    },
    'Bound is at most the total': (o) => {
      const total = (o.totalDistance ?? o.totalLength ?? o.totalTime)!;
      const b = o.boundDistance ?? o.boundLength ?? o.boundTime;
      return o.optimal ? b === null : b !== null && b <= total && b >= 0;
    },
  },
  probes: [
    { source: 'planar', points: scatter(MOST, 1) },
    { source: 'planar', points: scatter(EXACT + 1, 2) },
    { source: 'planar', points: scatter(EXACT + 2, 3), finish: 'fixed' },
    { source: 'planar', points: scatter(25, 4), finish: 'open' },
    { source: 'times', times: bigGrid() },
    {
      places: scatter(MOST, 5).map((p) => ({ name: p.name, lat: p.x / 20, lon: p.y / 20 })),
    },
  ],
  examples: [
    {
      title: 'Chicago sightseeing loop',
      inputs: { places: chicago },
      outputs: {
        totalDistance: 44.832102,
        optimal: true,
        order: [
          'Union Station',
          'United Center',
          'Garfield Park',
          'Wrigley Field',
          'Lincoln Park Zoo',
          'Navy Pier',
          'Museum of Science',
          'Chinatown',
          'Union Station',
        ],
      },
    },
    {
      title: 'Warehouse pick run to packing',
      inputs: { source: 'planar', points: warehouse, finish: 'fixed', end: 'Packing' },
      outputs: {
        totalLength: 105.318418,
        optimal: true,
        order: ['Dock', 'A3', 'B1', 'D2', 'B9', 'E5', 'C7', 'Packing'],
      },
    },
    {
      title: 'Errands by driving time',
      inputs: { source: 'times', times: errands },
      outputs: {
        totalTime: 76 * 60,
        optimal: true,
        order: ['Office', 'Library', 'Depot', 'School', 'Harbor', 'Clinic', 'Office'],
      },
    },
    {
      title: 'Aisle walking with an open end',
      inputs: { source: 'planar', points: warehouse, finish: 'open', metric: 'grid' },
      outputs: { totalLength: 131, optimal: true },
    },
    {
      title: 'Pacific islands in miles',
      inputs: {
        units: 'mi',
        places: places([
          ['Nadi', -17.8, 177.42],
          ['Apia', -13.83, -171.76],
          ['Nukualofa', -21.14, -175.2],
          ['Funafuti', -8.52, 179.2],
          ['Port Vila', -17.73, 168.32],
        ]),
      },
      outputs: { totalDistance: 5421.323899 / 1.609344, optimal: true },
    },
    {
      title: 'Twenty stops on a circle',
      inputs: { source: 'planar', points: ring },
      outputs: { totalLength: 625.7456 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { places: chicago.slice(0, 1) }, message: 'at least two stops' },
    {
      inputs: { places: chicago, finish: 'fixed', end: 'Union Station' },
      message: 'different from the start',
    },
  ],
});
