export type Algorithm = 'bucket' | 'fixed' | 'log' | 'counter';

export const ALGORITHMS: Record<Algorithm, string> = {
  bucket: 'Token bucket',
  fixed: 'Fixed window',
  log: 'Sliding window log',
  counter: 'Sliding window counter',
};

export interface Policy {
  limit: number;
  /** Seconds. */
  period: number;
  /** Token bucket capacity. */
  burst: number;
}

export interface Limiter {
  /** Decides one request. Times must not decrease. */
  offer: (t: number) => boolean;
  /** Requests that could be admitted at `t`. */
  left: (t: number) => number;
  /** Seconds from `t` until one request would be admitted. */
  wait: (t: number) => number;
}

const EPS = 1e-9;

function bucket({ limit, period, burst }: Policy): Limiter {
  const rate = limit / period;
  let tokens = burst;
  let at = 0;
  const level = (t: number) => Math.min(burst, tokens + (t - at) * rate);
  return {
    offer(t) {
      tokens = level(t);
      at = t;
      if (tokens < 1 - EPS) return false;
      tokens = Math.max(0, tokens - 1);
      return true;
    },
    left: level,
    wait: (t) => Math.max(0, (1 - level(t)) / rate),
  };
}

const slot = (t: number, period: number) => Math.floor(t / period + EPS);

function fixed({ limit, period }: Policy): Limiter {
  let w = 0;
  let n = 0;
  const used = (t: number) => (slot(t, period) === w ? n : 0);
  return {
    offer(t) {
      n = used(t);
      w = slot(t, period);
      if (n >= limit) return false;
      n++;
      return true;
    },
    left: (t) => limit - used(t),
    wait: (t) => (used(t) < limit ? 0 : Math.max(0, (w + 1) * period - t)),
  };
}

function log({ limit, period }: Policy): Limiter {
  const seen: number[] = [];
  let head = 0;
  const expire = (t: number) => {
    while (head < seen.length && seen[head] <= t - period + EPS * period) head++;
    return seen.length - head;
  };
  return {
    offer(t) {
      if (expire(t) >= limit) return false;
      seen.push(t);
      return true;
    },
    left: (t) => limit - expire(t),
    wait: (t) => (expire(t) < limit ? 0 : Math.max(0, seen[head] + period - t)),
  };
}

function counter({ limit, period }: Policy): Limiter {
  let w = 0;
  let prev = 0;
  let now = 0;
  const state = (t: number): [number, number, number] => {
    const k = slot(t, period);
    const into = Math.max(0, t / period - k);
    if (k === w) return [prev, now, into];
    return [k === w + 1 ? now : 0, 0, into];
  };
  const load = (t: number) => {
    const [p, c, into] = state(t);
    return p * (1 - into) + c;
  };
  return {
    offer(t) {
      const [p, c] = state(t);
      [prev, now, w] = [p, c, slot(t, period)];
      if (load(t) + 1 > limit + EPS) return false;
      now++;
      return true;
    },
    left: (t) => Math.max(0, limit - load(t)),
    wait(t) {
      if (load(t) + 1 <= limit + EPS) return 0;
      const [p, c] = state(t);
      const k = slot(t, period);
      const room = limit - 1;
      // When the weighted count falls to `room`, in this window or the next.
      const at = c <= room ? (k + 1 - (room - c) / p) * period : (k + 2 - room / c) * period;
      return Math.max(0, at - t);
    },
  };
}

export function limiter(a: Algorithm, p: Policy): Limiter {
  return a === 'bucket' ? bucket(p) : a === 'fixed' ? fixed(p) : a === 'log' ? log(p) : counter(p);
}

/** Most requests inside any stretch of `period` seconds. */
export function peak(times: number[], period: number) {
  let best = 0;
  let head = 0;
  for (let i = 0; i < times.length; i++) {
    while (times[head] <= times[i] - period + EPS * period) head++;
    best = Math.max(best, i - head + 1);
  }
  return best;
}
