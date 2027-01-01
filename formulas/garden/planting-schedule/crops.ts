// Crop data. See notes.md for where each figure comes from.

export type Group = 'hardy' | 'semiHardy' | 'tender' | 'veryTender';
export type Method = 'indoors' | 'bought' | 'direct';

export const GROUPS: Record<Group, string> = {
  hardy: 'Hardy',
  semiHardy: 'Semi-hardy',
  tender: 'Tender',
  veryTender: 'Very tender',
};

/** Spring planting window in weeks from the last spring frost. */
export const OFFSETS: Record<Group, [number, number]> = {
  hardy: [-4, -2],
  semiHardy: [-2, 0],
  tender: [0, 2],
  veryTender: [2, 4],
};

export const isTender = (g: Group) => g === 'tender' || g === 'veryTender';

export interface Crop {
  name: string;
  group: Group;
  /** Ways to start it, the usual one first. */
  methods: Method[];
  /** Weeks from indoor sowing to transplanting. */
  age: [number, number];
  /** Days from outdoor planting to first harvest. */
  days: number;
  /** Days the harvest lasts. */
  harvest: number;
  springOnly?: boolean;
}

const mid = (lo: number, hi: number) => Math.round((lo + hi) / 2);

type Spec = [string, Group, [number, number], number, [number, number]?, 'spring'?];

function crop([name, group, range, harvest, age, flag]: Spec): Crop {
  const methods: Method[] = !age ? ['direct'] : !age[1] ? ['bought'] : ['indoors', 'bought'];
  return {
    name,
    group,
    methods,
    age: age ?? [0, 0],
    days: mid(range[0], range[1]),
    harvest,
    springOnly: flag === 'spring',
  };
}

const TABLE = {
  beet: ['Beet', 'semiHardy', [50, 60], 30],
  broccoli: ['Broccoli', 'hardy', [60, 80], 40, [6, 7]],
  brusselsSprouts: ['Brussels sprouts', 'hardy', [90, 100], 21, [6, 7]],
  bushBean: ['Bush bean', 'tender', [45, 60], 14],
  cabbage: ['Cabbage', 'hardy', [60, 90], 40, [6, 7]],
  cantaloupe: ['Cantaloupe', 'veryTender', [85, 100], 30],
  carrot: ['Carrot', 'semiHardy', [70, 80], 21],
  cauliflower: ['Cauliflower', 'semiHardy', [70, 90], 14, [6, 7]],
  chard: ['Swiss chard', 'semiHardy', [45, 55], 40],
  cucumber: ['Cucumber', 'tender', [50, 70], 30],
  eggplant: ['Eggplant', 'veryTender', [80, 90], 90, [8, 10]],
  kale: ['Kale', 'hardy', [50, 80], 60],
  kohlrabi: ['Kohlrabi', 'hardy', [55, 75], 14],
  lettuce: ['Lettuce', 'hardy', [40, 80], 21],
  mustard: ['Mustard greens', 'hardy', [30, 40], 30],
  okra: ['Okra', 'veryTender', [55, 65], 90],
  onion: ['Onion', 'hardy', [80, 120], 0, [10, 12], 'spring'],
  parsley: ['Parsley', 'semiHardy', [70, 90], 90],
  pea: ['Pea', 'hardy', [55, 90], 7],
  pepper: ['Pepper', 'veryTender', [60, 90], 90, [8, 10]],
  poleBean: ['Pole bean', 'tender', [60, 70], 30],
  potato: ['Potato', 'semiHardy', [75, 100], 0],
  pumpkin: ['Pumpkin', 'veryTender', [75, 100], 0],
  radish: ['Radish', 'hardy', [25, 40], 0],
  spinach: ['Spinach', 'hardy', [40, 60], 40],
  summerSquash: ['Summer squash', 'tender', [50, 60], 40],
  sweetCorn: ['Sweet corn', 'tender', [70, 90], 10],
  sweetPotato: ['Sweet potato', 'veryTender', [100, 130], 0, [0, 0], 'spring'],
  tomato: ['Tomato', 'veryTender', [70, 90], 40, [6, 8]],
  turnip: ['Turnip', 'hardy', [30, 60], 30],
  watermelon: ['Watermelon', 'veryTender', [80, 100], 30],
  winterSquash: ['Winter squash', 'veryTender', [85, 100], 0],
} satisfies Record<string, Spec>;

export type CropKey = keyof typeof TABLE;

export const CROPS = new Map<string, Crop>(
  Object.entries(TABLE).map(([k, v]) => [k, crop(v as Spec)]),
);

export const CROP_NAMES = Object.fromEntries(
  [...CROPS].sort((a, b) => (a[1].name < b[1].name ? -1 : 1)).map(([k, c]) => [k, c.name]),
) as Record<CropKey, string>;
