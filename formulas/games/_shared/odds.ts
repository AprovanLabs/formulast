import { formatNumber, round } from 'formulast';

/** Probability as odds against, such as "4.1 : 1". */
export function oddsAgainst(p: number) {
  if (p >= 1 - 1e-12) return 'Certain';
  if (p <= 0) return 'Impossible';
  const o = (1 - p) / p;
  return `${formatNumber(round(o, o < 100 ? 2 : 0))} : 1`;
}
