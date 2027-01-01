import { check, defineFormula, f, refuse, steps } from 'formulast';
import { exactly } from '../_shared/common';

type Key = 's' | 'u' | 'v' | 'a' | 't';

/** The smallest positive time at which ½at² + ut = s. */
function timeTo(s: number, u: number, a: number) {
  if (a === 0) return u === 0 ? NaN : s / u;
  const d = u * u + 2 * a * s;
  if (d < 0) return NaN;
  const q = -(u + (u < 0 ? -1 : 1) * Math.sqrt(d));
  const roots = [q / a, q === 0 ? 0 : (-2 * s) / q].filter((t) => t > 0).sort((x, y) => x - y);
  return roots[0] ?? NaN;
}

function solveMotion(k: Record<Key, number | null>): Record<Key, number> {
  let { s, u, v, a, t } = k;
  const nonzero = (x: number, m: string, field: string) => check(x !== 0, m, field);
  if (s === null && u === null) {
    u = v! - a! * t!;
    s = ((u + v!) / 2) * t!;
  } else if (s === null && v === null) {
    v = u! + a! * t!;
    s = ((u! + v) / 2) * t!;
  } else if (s === null && a === null) {
    a = (v! - u!) / t!;
    s = ((u! + v!) / 2) * t!;
  } else if (s === null && t === null) {
    nonzero(a!, 'With no acceleration, give the time or the distance.', 'acceleration');
    t = (v! - u!) / a!;
    s = ((u! + v!) / 2) * t;
  } else if (u === null && v === null) {
    const mid = s! / t!;
    u = mid - (a! * t!) / 2;
    v = mid + (a! * t!) / 2;
  } else if (u === null && a === null) {
    u = (2 * s!) / t! - v!;
    a = (v! - u) / t!;
  } else if (v === null && a === null) {
    v = (2 * s!) / t! - u!;
    a = (v - u!) / t!;
  } else if (a === null && t === null) {
    nonzero(
      u! + v!,
      'These velocities average to zero. Give the time or the acceleration.',
      'finalVelocity',
    );
    t = (2 * s!) / (u! + v!);
    a = (v! - u!) / t;
  } else if (v === null && t === null) {
    t = timeTo(s!, u!, a!);
    v = u! + a! * t;
  } else {
    t = timeTo(-s!, -v!, a!);
    u = v! - a! * t;
  }
  if (!Number.isFinite(t)) refuse('The object never covers that distance with this motion.');
  check(t! > 0, 'These values would need time to run backward. Check the signs.');
  return { s: s!, u: u!, v: v!, a: a!, t: t! };
}

const opt = (label: string, unit: string, min = -1e9) =>
  f.optional(f.number({ label, unit, min, max: 1e9 }));

export default defineFormula({
  title: 'Kinematics equations',
  summary:
    'Solves for distance, velocity, acceleration, and time when any three of the five are known.',
  about:
    'Fill in any three of the five quantities and leave the other two blank. The equations of motion, often called SUVAT, assume acceleration stays constant along a straight line. Negative values point the opposite way, so distance here is really displacement. When the object passes the same point twice, the earlier time is used.',
  tags: [
    'kinematics',
    'suvat',
    'equations of motion',
    'acceleration',
    'velocity',
    'displacement',
    'motion',
    'how far will it travel',
  ],
  equation: 'v = u + a·t\ns = u·t + ½·a·t²\ns = ½·(u + v)·t\nv² = u² + 2·a·s',
  inputs: {
    distance: opt('Distance', 'm'),
    startVelocity: opt('Starting velocity', 'm/s'),
    finalVelocity: opt('Final velocity', 'm/s'),
    acceleration: opt('Acceleration', 'm/s²'),
    time: f.optional(
      f.number({
        label: 'Time',
        unit: 's',
        min: 1e-6,
        max: 1e9,
        help: 'Fill in any three of the five and leave two blank.',
      }),
    ),
  },
  outputs: {
    s: f.number({ label: 'Distance', unit: 'm' }),
    u: f.number({ label: 'Starting velocity', unit: 'm/s' }),
    v: f.number({ label: 'Final velocity', unit: 'm/s' }),
    a: f.number({ label: 'Acceleration', unit: 'm/s²' }),
    t: f.number({ label: 'Time', unit: 's' }),
    solved: f.text({ label: 'Solved for', help: 'The output key of the first solved value.' }),
    motion: f.table({
      label: 'Motion over time',
      columns: {
        time: f.number({ label: 'Time', unit: 's' }),
        velocity: f.number({ label: 'Velocity', unit: 'm/s' }),
        position: f.number({ label: 'Position', unit: 'm' }),
      },
    }),
  },
  chart: { type: 'line', table: 'motion', x: 'time', y: ['velocity'], title: 'Velocity over time' },
  compute: (i) => {
    const k = {
      s: i.distance,
      u: i.startVelocity,
      v: i.finalVelocity,
      a: i.acceleration,
      t: i.time,
    };
    exactly(3, Object.values(k), 'Fill in exactly three values and leave the other two blank.');
    const r = solveMotion(k);
    const solved = (Object.keys(k) as Key[]).find((key) => k[key] === null)!;
    return {
      solved,
      ...r,
      motion: steps(0, r.t, 21).map((time) => ({
        time,
        velocity: r.u + r.a * time,
        position: r.u * time + 0.5 * r.a * time * time,
      })),
    };
  },
  examples: [
    {
      title: 'Car pulling away',
      inputs: { startVelocity: 0, finalVelocity: 27, time: 9 },
      outputs: { s: 121.5, a: 3 },
    },
    {
      title: 'Train slowing down',
      inputs: { startVelocity: 30, finalVelocity: 10, distance: 400, time: null },
      outputs: { t: 20, a: -1 },
    },
    {
      title: 'Time to cover 100 m',
      inputs: { distance: 100, startVelocity: 0, acceleration: 2, finalVelocity: null, time: null },
      outputs: { t: 10, v: 20 },
    },
    {
      title: 'Braking to a stop',
      inputs: { distance: 50, finalVelocity: 0, acceleration: -4, startVelocity: null, time: null },
      outputs: { u: 20, t: 5 },
    },
    {
      title: 'From distance, acceleration, and time',
      inputs: { distance: 60, acceleration: 2, time: 4, startVelocity: null, finalVelocity: null },
      outputs: { u: 11, v: 19 },
    },
  ],
  refusals: [
    { inputs: { distance: 10, time: 2 }, message: 'exactly three' },
    { inputs: { distance: 100, startVelocity: 10, acceleration: -2 }, message: 'never covers' },
  ],
});
