export type Texture =
  'S' | 'LS' | 'SL' | 'L' | 'SiL' | 'Si' | 'SCL' | 'CL' | 'SiCL' | 'SC' | 'SiC' | 'C';

/** Name, general group, and how the soil tends to handle water. */
export const TEXTURES: Record<Texture, [string, string, string]> = {
  S: ['Sand', 'Coarse', 'Drains very fast and holds little water or nutrients.'],
  LS: ['Loamy sand', 'Coarse', 'Drains fast and holds little water.'],
  SL: [
    'Sandy loam',
    'Moderately coarse',
    'Drains well and warms early, with modest water storage.',
  ],
  L: ['Loam', 'Medium', 'Balances drainage and water storage.'],
  SiL: ['Silt loam', 'Medium', 'Holds plenty of water for plants but can crust and erode.'],
  Si: ['Silt', 'Medium', 'Holds a lot of water and erodes easily.'],
  SCL: [
    'Sandy clay loam',
    'Moderately fine',
    'Drains moderately and holds a fair amount of water.',
  ],
  CL: ['Clay loam', 'Moderately fine', 'Drains slowly and holds water well.'],
  SiCL: ['Silty clay loam', 'Moderately fine', 'Drains slowly and holds water well.'],
  SC: ['Sandy clay', 'Fine', 'Drains slowly despite its sand.'],
  SiC: ['Silty clay', 'Fine', 'Drains very slowly and stays wet.'],
  C: ['Clay', 'Fine', 'Drains very slowly, swells when wet, and cracks when dry.'],
};

/** USDA texture class from sand and clay percentages. */
export function classify(sand: number, clay: number): Texture {
  const silt = 100 - sand - clay;
  if (silt + 1.5 * clay < 15) return 'S';
  if (silt + 2 * clay < 30) return 'LS';
  if (clay >= 40 && silt >= 40) return 'SiC';
  if (clay >= 35 && sand > 45) return 'SC';
  if (clay >= 40) return 'C';
  if (clay >= 27 && sand <= 20) return 'SiCL';
  if (clay >= 27 && sand <= 45) return 'CL';
  if (clay >= 20 && silt < 28 && sand > 45) return 'SCL';
  if (silt >= 80 && clay < 12) return 'Si';
  if (silt >= 50) return 'SiL';
  if (clay >= 7 && clay < 27 && silt >= 28 && sand <= 52) return 'L';
  return 'SL';
}
