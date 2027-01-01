/** Common US 4.0 scale: [letter, points, lowest percentage]. */
export const SCALE: [string, number, number][] = [
  ['A+', 4, 97],
  ['A', 4, 93],
  ['A-', 3.7, 90],
  ['B+', 3.3, 87],
  ['B', 3, 83],
  ['B-', 2.7, 80],
  ['C+', 2.3, 77],
  ['C', 2, 73],
  ['C-', 1.7, 70],
  ['D+', 1.3, 67],
  ['D', 1, 63],
  ['D-', 0.7, 60],
  ['F', 0, 0],
];

export const letterFor = (percent: number) =>
  (SCALE.find(([, , low]) => percent >= low - 1e-9) ?? SCALE[SCALE.length - 1])[0];
