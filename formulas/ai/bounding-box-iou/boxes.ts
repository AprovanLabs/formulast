export type Box = [number, number, number, number];
export type Raw = { a: number; b: number; c: number; d: number };

export function toBox({ a, b, c, d }: Raw, format: string): Box {
  if (format === 'xywh') return [a, b, a + c, b + d];
  if (format === 'cxcywh') return [a - c / 2, b - d / 2, a + c / 2, b + d / 2];
  return [a, b, c, d];
}

export const area = (x: Box) => Math.max(0, x[2] - x[0]) * Math.max(0, x[3] - x[1]);

export const cross = (p: Box, q: Box): Box => [
  Math.max(p[0], q[0]),
  Math.max(p[1], q[1]),
  Math.min(p[2], q[2]),
  Math.min(p[3], q[3]),
];

export function compare(p: Box, q: Box) {
  const inter = area(cross(p, q));
  const union = area(p) + area(q) - inter;
  const hull = area([
    Math.min(p[0], q[0]),
    Math.min(p[1], q[1]),
    Math.max(p[2], q[2]),
    Math.max(p[3], q[3]),
  ]);
  const iou = inter / union;
  return {
    inter,
    union,
    iou,
    giou: iou - (hull - union) / hull,
    dice: (2 * inter) / (union + inter),
  };
}
