// What both the on-screen chart and the SVG draw.
import { formatNumber, MONTHS } from 'formulast';

export type Kind = 'bar' | 'line' | 'scatter' | 'area';
export type Axis = 'number' | 'year' | 'date' | 'month' | 'text';

export interface Plot {
  kind: Kind;
  axis: Axis;
  xName: string;
  names: string[];
  xs: (number | string)[];
  ys: (number | null)[][];
  labels: string[] | null;
  stacked: boolean;
  stepped: boolean;
  scale: 'auto' | 'fit' | 'log';
  logX: boolean;
  target: number | null;
  /** [slope, intercept] of the trend line drawn. */
  trend: [number, number] | null;
}

/** An x value as people read it. */
export function xText(v: number | string, axis: Axis): string {
  if (typeof v === 'number') return formatNumber(v, axis === 'year' ? { grouping: false } : {});
  if (axis === 'date' || axis === 'month') {
    const m = MONTHS[Number(v.slice(5, 7)) - 1].slice(0, 3);
    return axis === 'month'
      ? `${m} ${v.slice(0, 4)}`
      : `${m} ${Number(v.slice(8, 10))}, ${v.slice(0, 4)}`;
  }
  return v;
}

/** Where each stacked value starts and ends, with falls piled below zero. */
export function piles(ys: (number | null)[][]): [number, number][][] {
  const out: [number, number][][] = ys.map(() => []);
  for (let i = 0; i < ys[0].length; i++) {
    let [up, down] = [0, 0];
    ys.forEach((s, j) => {
      const v = s[i] ?? 0;
      if (v < 0) {
        out[j].push([down, down + v]);
        down += v;
      } else {
        out[j].push([up, up + v]);
        up += v;
      }
    });
  }
  return out;
}
