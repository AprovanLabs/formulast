type Curve = [ratio: number, factor: number][];

/** Specific gravity. GIA where it lists the stone, otherwise GCAL. */
export const STONES = {
  diamond: ['Diamond', 3.52],
  sapphire: ['Sapphire', 4.0],
  ruby: ['Ruby', 4.0],
  emerald: ['Emerald', 2.72],
  aquamarine: ['Aquamarine', 2.72],
  quartz: ['Quartz (amethyst, citrine)', 2.66],
  chalcedony: ['Chalcedony (agate)', 2.6],
  topaz: ['Topaz', 3.53],
  tourmaline: ['Tourmaline', 3.06],
  tanzanite: ['Tanzanite', 3.35],
  peridot: ['Peridot', 3.34],
  spinel: ['Spinel', 3.6],
  almandine: ['Garnet, almandine', 4.05],
  pyrope: ['Garnet, pyrope', 3.78],
  rhodolite: ['Garnet, rhodolite', 3.84],
  tsavorite: ['Garnet, tsavorite', 3.61],
  spessartite: ['Garnet, spessartite', 4.15],
  demantoid: ['Garnet, demantoid', 3.84],
  chrysoberyl: ['Chrysoberyl (alexandrite)', 3.73],
  iolite: ['Iolite', 2.61],
  kunzite: ['Kunzite', 3.18],
  zircon: ['Zircon, high type', 4.7],
  opal: ['Opal', 2.15],
  turquoise: ['Turquoise', 2.76],
  jadeite: ['Jadeite', 3.34],
  nephrite: ['Nephrite', 2.95],
  lapis: ['Lapis lazuli', 2.75],
  moonstone: ['Moonstone', 2.58],
  labradorite: ['Labradorite', 2.7],
  malachite: ['Malachite', 3.95],
  amber: ['Amber', 1.08],
  moissanite: ['Moissanite', 3.22],
  cz: ['Cubic zirconia', 5.8],
} as const satisfies Record<string, readonly [string, number]>;

const EMERALD: Curve = [
  [1, 0.008],
  [1.5, 0.0092],
  [2, 0.01],
  [2.5, 0.0106],
];

/**
 * [label, colored stone factor, diamond factor]. Diamond factors already include its
 * specific gravity; null means no published diamond factor.
 */
export const SHAPES = {
  round: ['Round', 0.002, 0.0061],
  oval: [
    'Oval',
    0.0021,
    [
      [1.25, 0.00625],
      [1.5, 0.0064],
      [2, 0.0067],
    ],
  ],
  cushion: ['Cushion', 0.00235, 0.00815],
  pear: [
    'Pear',
    0.002,
    [
      [1.25, 0.00615],
      [1.5, 0.006],
      [2, 0.00575],
    ],
  ],
  marquise: [
    'Marquise',
    0.0019,
    [
      [1.5, 0.00565],
      [2, 0.0058],
      [2.5, 0.00585],
    ],
  ],
  heart: ['Heart', 0.00195, 0.0059],
  emerald: ['Emerald cut', 0.0027, EMERALD],
  squareEmerald: ['Square emerald cut (Asscher)', 0.0023, EMERALD],
  radiant: [
    'Rectangular radiant cut',
    0.0026,
    [
      [1, 0.0081],
      [1.5, 0.0084],
    ],
  ],
  princess: ['Rectangular princess or baguette', 0.0029, null],
  squarePrincess: ['Square princess or step cut', 0.0025, 0.0085],
  step: ['Rectangular step cut', 0.003, null],
  cabochon: ['Cabochon, round or oval', 0.0027, null],
  cushionCab: ['Cabochon, rectangular cushion', 0.0029, null],
  squareCab: ['Cabochon, square cushion', 0.003, null],
  pearCab: ['Cabochon, pear', 0.00245, null],
  marquiseCab: ['Cabochon, marquise', 0.0024, null],
} satisfies Record<string, [string, number, number | Curve | null]>;

/** Linear between listed ratios, flat beyond them. */
export function along(curve: number | Curve, ratio: number): number {
  if (typeof curve === 'number') return curve;
  if (ratio <= curve[0][0]) return curve[0][1];
  for (let n = 1; n < curve.length; n++) {
    const [r0, f0] = curve[n - 1];
    const [r1, f1] = curve[n];
    if (ratio <= r1) return f0 + ((f1 - f0) * (ratio - r0)) / (r1 - r0);
  }
  return curve[curve.length - 1][1];
}
