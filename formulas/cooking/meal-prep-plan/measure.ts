import { convert } from 'formulast/lib/units';

export type Kind = 'mass' | 'volume';
export type System = 'metric' | 'us';

interface Measure {
  kind: Kind;
  system: System;
  /** Grams or milliliters in one unit. */
  size: number;
  one: string;
  many: string;
}

const MEASURES = new Map<string, Measure>();
const ALIASES = new Map<string, string>();

function add(key: string, kind: Kind, system: System, one: string, many: string, aliases: string) {
  MEASURES.set(key, {
    kind,
    system,
    size: convert(1, key, kind === 'mass' ? 'g' : 'ml'),
    one,
    many,
  });
  for (const a of [key.toLowerCase(), ...aliases.split('|')]) ALIASES.set(a, key);
}

add('mg', 'mass', 'metric', 'mg', 'mg', 'milligram|milligrams');
add('g', 'mass', 'metric', 'g', 'g', 'gr|grs|gm|gms|gram|grams|gramme|grammes');
add('kg', 'mass', 'metric', 'kg', 'kg', 'kgs|kilo|kilos|kilogram|kilograms');
add('oz', 'mass', 'us', 'oz', 'oz', 'ozs|ounce|ounces');
add('lb', 'mass', 'us', 'lb', 'lb', 'lbs|pound|pounds|#');
add('ml', 'volume', 'metric', 'ml', 'ml', 'mls|milliliter|milliliters|millilitre|millilitres|cc');
add('cl', 'volume', 'metric', 'cl', 'cl', 'centiliter|centiliters|centilitre|centilitres');
add('dl', 'volume', 'metric', 'dl', 'dl', 'deciliter|deciliters|decilitre|decilitres');
add('l', 'volume', 'metric', 'L', 'L', 'ltr|liter|liters|litre|litres');
add('tsp', 'volume', 'us', 'tsp', 'tsp', 'tsps|tspn|teaspoon|teaspoons');
add(
  'tbsp',
  'volume',
  'us',
  'tbsp',
  'tbsp',
  'tbsps|tbs|tbl|tbls|tblsp|tblspn|tablespoon|tablespoons',
);
add(
  'floz',
  'volume',
  'us',
  'fl oz',
  'fl oz',
  'fl oz|fl ounces|fl ounce|fluid oz|fluid ounce|fluid ounces',
);
add('cup', 'volume', 'us', 'cup', 'cups', 'c|cups');
add('pt', 'volume', 'us', 'pint', 'pints', 'pts|pint|pints');
add('qt', 'volume', 'us', 'quart', 'quarts', 'qts|quart|quarts');
add('gal', 'volume', 'us', 'gallon', 'gallons', 'gals|gallon|gallons');

export const tidy = (t: string) => t.replace(/\s+/g, ' ').trim();

const KEEP = new Set([
  'molasses',
  'hummus',
  'asparagus',
  'couscous',
  'swiss',
  'grits',
  'brussels',
  'citrus',
  'watercress',
  'cress',
  'bass',
]);
const IRREGULAR = new Map([
  ['leaves', 'leaf'],
  ['loaves', 'loaf'],
  ['halves', 'half'],
  ['knives', 'knife'],
  ['cookies', 'cookie'],
  ['brownies', 'brownie'],
  ['smoothies', 'smoothie'],
  ['veggies', 'veggie'],
  ['pies', 'pie'],
  ['chilies', 'chili'],
  ['chillies', 'chilli'],
  ['quiches', 'quiche'],
]);

/** A rough singular of one lowercase English word, used only for matching. */
export function singular(w: string): string {
  const hit = IRREGULAR.get(w);
  if (hit) return hit;
  if (w.length < 4 || KEEP.has(w) || !w.endsWith('s') || /(ss|us|is)$/.test(w)) return w;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (/(oes|ches|shes|sses|xes|zes)$/.test(w)) return w.slice(0, -2);
  return w.slice(0, -1);
}

/** The key under which two spellings of an ingredient meet. */
export function nameKey(name: string): string {
  const words = tidy(name).toLowerCase().split(' ');
  words[words.length - 1] = singular(words[words.length - 1]);
  return words.join(' ');
}

export function pluralOf(w: string): string {
  if (!/^[a-z]+$/i.test(w) || w.length < 3) return w;
  const low = w.toLowerCase();
  if (singular(low) !== low) return w;
  for (const [many, one] of IRREGULAR) if (one === low) return w[0] + many.slice(1);
  if (/[^aeiou]y$/.test(low)) return `${w.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/.test(low)) return `${w}es`;
  return `${w}s`;
}

const EACH = new Set([
  '',
  'each',
  'ea',
  'pc',
  'pcs',
  'piece',
  'pieces',
  'whole',
  'x',
  'ct',
  'count',
  'unit',
  'units',
  'item',
  'items',
]);

export type Unit =
  | { kind: Kind; key: string; family: string; size: number; system: System }
  | { kind: 'count'; key: string; family: string; size: number; label: string };

/** Reads a kitchen unit. Anything that isn't a weight or volume counts as pieces. */
export function readUnit(text: string): Unit {
  const raw = tidy(text).replace(/\.$/, '');
  // In recipes a lone "t" is a teaspoon and "T" a tablespoon.
  const low = raw.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ');
  const key = raw === 't' ? 'tsp' : raw === 'T' ? 'tbsp' : ALIASES.get(low);
  if (key) {
    const m = MEASURES.get(key)!;
    return { kind: m.kind, key, family: m.kind, size: m.size, system: m.system };
  }
  if (EACH.has(low)) return { kind: 'count', key: '', family: 'count:', size: 1, label: '' };
  if (low === 'dozen' || low === 'doz' || low === 'dozens')
    return { kind: 'count', key: 'dozen', family: 'count:', size: 12, label: '' };
  const one = singular(low);
  return { kind: 'count', key: one, family: `count:${one}`, size: 1, label: one };
}

const EPS = 1e-9;
const atLeast = (x: number, y: number) => x >= y * (1 - EPS);
const sizeOf = (k: string) => MEASURES.get(k)!.size;

/** The unit that reads best for an amount in grams or milliliters. */
export function bestUnit(kind: Kind, system: System, amount: number): string {
  if (kind === 'mass') {
    if (system === 'metric')
      return atLeast(amount, 1000) ? 'kg' : atLeast(amount, 1) || amount === 0 ? 'g' : 'mg';
    return atLeast(amount, sizeOf('lb')) ? 'lb' : 'oz';
  }
  if (system === 'metric') return atLeast(amount, 1000) ? 'l' : 'ml';
  if (atLeast(amount, sizeOf('gal'))) return 'gal';
  if (atLeast(amount, 2 * sizeOf('qt'))) return 'qt';
  if (atLeast(amount, sizeOf('cup') / 4)) return 'cup';
  if (atLeast(amount, sizeOf('tbsp'))) return 'tbsp';
  return 'tsp';
}

export const inUnit = (amount: number, key: string) => amount / sizeOf(key);
export const unitLabel = (key: string, n: number) => {
  const m = MEASURES.get(key)!;
  return n > 1 + EPS ? m.many : m.one;
};

const FRACTIONS: [number, string][] = [
  [0, ''],
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [3 / 8, '⅜'],
  [1 / 2, '½'],
  [5 / 8, '⅝'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [7 / 8, '⅞'],
  [1, ''],
];

export function decimal(n: number): string {
  if (n === 0) return '0';
  if (n >= 100) return String(Math.round(n));
  if (n >= 10) return String(Number(n.toFixed(1)));
  if (n >= 1) return String(Number(n.toFixed(2)));
  return String(Number(n.toPrecision(2)));
}

/** "1½" when close to a kitchen fraction, otherwise a decimal. */
export function kitchen(n: number): string {
  if (n >= 20) return decimal(n);
  let whole = Math.floor(n);
  const part = n - whole;
  for (const [v, mark] of FRACTIONS)
    if (Math.abs(part - v) <= 0.02) {
      if (v === 1) whole++;
      if (!whole && !mark) break;
      return `${whole || ''}${mark}`;
    }
  return decimal(n);
}

export const amountText = (n: number, key: string) =>
  `${MEASURES.get(key)!.system === 'us' ? kitchen(n) : decimal(n)} ${unitLabel(key, n)}`;

export const countText = (n: number, label: string) =>
  label ? `${kitchen(n)} ${n > 1 + EPS ? pluralOf(label) : label}` : kitchen(n);

// Grams in one US cup, from USDA FoodData Central.
const DENSITY: [number, string][] = [
  [125, 'flour|all-purpose flour|all purpose flour|plain flour|white flour|ap flour'],
  [137, 'bread flour'],
  [120, 'whole wheat flour|wholemeal flour|powdered sugar|icing sugar|confectioners sugar'],
  [128, 'cornstarch|corn starch|cornflour'],
  [200, 'sugar|granulated sugar|white sugar|caster sugar'],
  [220, 'brown sugar|light brown sugar|dark brown sugar|packed brown sugar|mayonnaise|mayo'],
  [339, 'honey'],
  [315, 'maple syrup'],
  [227, 'butter|unsalted butter|salted butter'],
  [216, 'olive oil|extra virgin olive oil|extra-virgin olive oil'],
  [218, 'canola oil|coconut oil'],
  [237, 'water|warm water|cold water|hot water'],
  [244, 'milk|whole milk|lemon juice'],
  [245, 'buttermilk|yogurt|plain yogurt|yoghurt'],
  [238, 'heavy cream|heavy whipping cream|whipping cream'],
  [230, 'sour cream'],
  [232, 'cream cheese'],
  [113, 'cheddar|cheddar cheese|shredded cheddar|shredded cheese'],
  [100, 'parmesan|parmesan cheese|grated parmesan'],
  [86, 'cocoa|cocoa powder'],
  [168, 'chocolate chip'],
  [81, 'oat|rolled oat|old-fashioned oat|old fashioned oat|porridge oat'],
  [108, 'breadcrumb|bread crumb|dry breadcrumb'],
  [258, 'peanut butter'],
  [185, 'rice|white rice|long-grain rice|long grain rice|long-grain white rice'],
  [170, 'quinoa'],
  [192, 'lentil|dry lentil|dried lentil'],
  [255, 'soy sauce'],
  [288, 'salt|table salt|fine salt|fine sea salt'],
  [220.8, 'baking powder|baking soda|bicarbonate of soda'],
];
const PER_CUP = new Map<string, number>();
for (const [g, names] of DENSITY) for (const n of names.split('|')) PER_CUP.set(nameKey(n), g);

/** Grams per milliliter of a common staple, or null. */
export function density(key: string): number | null {
  const g = PER_CUP.get(key);
  return g === undefined ? null : g / sizeOf('cup');
}
