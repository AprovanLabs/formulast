/** Published saponification ranges in mg KOH per gram of oil: [name, low, high]. */
export const OILS = {
  olive: ['Olive oil', 184, 196],
  coconut: ['Coconut oil', 248, 265],
  palm: ['Palm oil', 190, 209],
  palmKernel: ['Palm kernel oil', 230, 254],
  castor: ['Castor oil', 176, 187],
  shea: ['Shea butter', 170, 190],
  cocoa: ['Cocoa butter', 192, 200],
  lard: ['Lard', 192, 203],
  tallow: ['Tallow', 190, 202],
  avocado: ['Avocado oil', 170, 202],
  almond: ['Sweet almond oil', 183, 207],
  babassu: ['Babassu oil', 245, 256],
  canola: ['Canola oil', 182, 193],
  riceBran: ['Rice bran oil', 180, 199],
  sunflower: ['Sunflower oil', 187, 194],
  sunflowerHighOleic: ['Sunflower oil, high oleic', 182, 194],
  safflower: ['Safflower oil', 186, 198],
  soybean: ['Soybean oil', 189, 195],
  grapeseed: ['Grapeseed oil', 188, 194],
  corn: ['Corn oil', 187, 195],
  peanut: ['Peanut oil', 187, 196],
  sesame: ['Sesame oil', 186, 195],
  camellia: ['Camellia seed oil', 187, 199],
  hazelnut: ['Hazelnut oil', 188, 198],
  flaxseed: ['Flaxseed (linseed) oil', 185, 197],
  cottonseed: ['Cottonseed oil', 189, 198],
} as const satisfies Record<string, readonly [string, number, number]>;

/** Grams of NaOH that do the work of one gram of KOH, from their molar masses. */
export const NAOH_PER_KOH = 39.997 / 56.106;
