// All times here are whole minutes.

export const PER_DAY = 1440;
/** The shortest overnight rest, in minutes. */
export const MIN_NIGHT = 360;

export interface Leg {
  drive: number;
  stay: number;
  night: boolean;
}

export interface Rules {
  /** Driving allowed between breaks; 0 turns breaks off. */
  every: number;
  pause: number;
  even: boolean;
  /** A break or night is skipped when the next rest is at most this far away. */
  grace: number;
  /** Driving allowed per day; 0 means no limit. */
  perDay: number;
  /** Minute of the day when driving resumes after a night. */
  resume: number;
}

export type Kind = 'drive' | 'break' | 'stay' | 'night';

export interface Piece {
  kind: Kind;
  leg: number;
  /** Minutes, or -1 for a night whose length depends on the clock. */
  length: number;
  /** Shortest length of a night: the stay asked for at that stop. */
  least?: number;
  /** A night taken on the way to the stop. */
  midway?: boolean;
}

/** Where breaks fall along a stretch of `total` minutes of driving. */
export function breakPoints(total: number, r: Rules): number[] {
  if (!r.every || !r.pause) return [];
  const n = Math.max(0, Math.ceil((total - r.grace) / r.every) - 1);
  return Array.from({ length: n }, (_, k) =>
    r.even ? Math.round(((k + 1) * total) / (n + 1)) : (k + 1) * r.every,
  );
}

/** The order of driving, breaks, stays, and nights, independent of the clock. */
export function layout(legs: readonly Leg[], r: Rules): Piece[] {
  const last = legs.length - 1;
  const endsDay = (k: number) => k === last || legs[k].night;
  const rests = (k: number) => endsDay(k) || (legs[k].stay > 0 && legs[k].stay >= r.pause);

  // Driving left after arriving at each stop until the next planned end of a day.
  const toEnd = new Array<number>(legs.length).fill(0);
  for (let k = last - 1; k >= 0; k--) toEnd[k] = endsDay(k) ? 0 : legs[k + 1].drive + toEnd[k + 1];

  const out: Piece[] = [];
  let stretch: Piece[] = [];
  const flush = () => {
    const total = stretch.reduce((t, p) => t + (p.kind === 'drive' ? p.length : 0), 0);
    const points = breakPoints(total, r);
    let done = 0;
    let next = 0;
    for (const p of stretch) {
      if (p.kind !== 'drive') {
        out.push(p);
        continue;
      }
      let left = p.length;
      while (next < points.length && points[next] < done + left) {
        const part = points[next] - done;
        if (part > 0) out.push({ kind: 'drive', leg: p.leg, length: part });
        out.push({ kind: 'break', leg: p.leg, length: r.pause });
        done += part;
        left -= part;
        next++;
      }
      out.push({ kind: 'drive', leg: p.leg, length: left });
      done += left;
    }
    stretch = [];
  };
  const night = (leg: number, least: number, midway: boolean) => {
    flush();
    out.push({ kind: 'night', leg, length: -1, least, midway });
  };

  let today = 0;
  legs.forEach((leg, k) => {
    let left = leg.drive;
    while (r.perDay && today + left > r.perDay && today + left + toEnd[k] > r.perDay + r.grace) {
      const part = r.perDay - today;
      stretch.push({ kind: 'drive', leg: k, length: part });
      night(k, 0, true);
      left -= part;
      today = 0;
    }
    stretch.push({ kind: 'drive', leg: k, length: left });
    today += left;
    if (k === last) return;
    if (leg.night || (r.perDay && today >= r.perDay && toEnd[k] > r.grace)) {
      night(k, leg.stay, false);
      today = 0;
    } else if (leg.stay > 0) {
      const p: Piece = { kind: 'stay', leg: k, length: leg.stay };
      if (rests(k)) {
        flush();
        out.push(p);
      } else stretch.push(p);
    }
  });
  flush();
  return out;
}

/** The first `resume` time at least `least` minutes after `at`. */
export function wake(at: number, least: number, resume: number): number {
  const t = at + least;
  const day = Math.floor((t - resume) / PER_DAY);
  const w = day * PER_DAY + resume;
  return w < t ? w + PER_DAY : w;
}

export interface Timed extends Piece {
  start: number;
  end: number;
}

/** The end of a piece. A night lasts until the morning start, or the end of a longer stay. */
const endOf = (p: Piece, at: number, resume: number) =>
  p.kind === 'night' ? Math.max(at + (p.least ?? 0), wake(at, MIN_NIGHT, resume)) : at + p.length;

export function schedule(pieces: readonly Piece[], start: number, resume: number): Timed[] {
  let at = start;
  return pieces.map((p) => {
    const end = endOf(p, at, resume);
    const t = { ...p, start: at, end, length: end - at };
    at = end;
    return t;
  });
}

export const finish = (pieces: readonly Piece[], start: number, resume: number) => {
  let at = start;
  for (const p of pieces) at = endOf(p, at, resume);
  return at;
};

/**
 * When to leave to arrive by `target`. Without nights this lands exactly on it. With nights,
 * it is the latest resume time that arrives in time, or the latest minute that does when
 * leaving at a resume time would cost another day.
 */
export function departureFor(pieces: readonly Piece[], target: number, resume: number): number {
  const nights = pieces.filter((p) => p.kind === 'night');
  const fixed = pieces.reduce((t, p) => t + (p.kind === 'night' ? 0 : p.length), 0);
  if (!nights.length) return target - fixed;
  const least = nights.reduce((t, p) => t + Math.max(MIN_NIGHT, p.least ?? 0), 0);
  // Arrival never gets earlier when departure gets later.
  let hi = target - fixed - least + 1;
  let lo = hi - (nights.length + 1) * PER_DAY;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (finish(pieces, mid, resume) <= target) lo = mid;
    else hi = mid;
  }
  const morning = wake(lo - PER_DAY + 1, 0, resume);
  return finish(pieces, morning, resume) === finish(pieces, lo, resume) ? morning : lo;
}
