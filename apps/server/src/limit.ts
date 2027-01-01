/** Token buckets per client, holding a bounded number of clients. */
export function createLimiter(perMinute: number, burst: number, max: number, now = Date.now) {
  const buckets = new Map<string, { tokens: number; at: number }>();
  /** Returns 0 when allowed, or the milliseconds to wait. */
  return (key: string): number => {
    const t = now();
    const b = buckets.get(key) ?? { tokens: burst, at: t };
    buckets.delete(key);
    b.tokens = Math.min(burst, b.tokens + ((t - b.at) * perMinute) / 60_000);
    b.at = t;
    buckets.set(key, b);
    if (buckets.size > max) buckets.delete(buckets.keys().next().value!);
    if (b.tokens >= 1) {
      b.tokens -= 1;
      return 0;
    }
    return Math.ceil(((1 - b.tokens) * 60_000) / perMinute);
  };
}
