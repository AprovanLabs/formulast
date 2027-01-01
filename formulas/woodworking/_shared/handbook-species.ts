// Species data from the USDA Wood Handbook, FPL-GTR-282 (2021), a US government work.
// Each row: name, radial and tangential dimensional change coefficients per 1% moisture
// (Table 13–5), then modulus of elasticity (10⁶ psi) and specific gravity of clear wood
// at 12% moisture (Table 5–3b).
export const SPECIES = {
  redAlder: ['Red alder', 0.00151, 0.00256, 1.38, 0.41],
  whiteAsh: ['White ash', 0.00169, 0.00274, 1.74, 0.6],
  aspen: ['Quaking aspen', 0.00119, 0.00234, 1.18, 0.38],
  basswood: ['Basswood', 0.0023, 0.0033, 1.46, 0.37],
  beech: ['American beech', 0.0019, 0.00431, 1.72, 0.64],
  yellowBirch: ['Yellow birch', 0.00256, 0.00338, 2.01, 0.62],
  paperBirch: ['Paper birch', 0.00219, 0.00304, 1.59, 0.55],
  butternut: ['Butternut', 0.00116, 0.00223, 1.18, 0.38],
  cherry: ['Black cherry', 0.00126, 0.00248, 1.49, 0.5],
  chestnut: ['American chestnut', 0.00116, 0.00234, 1.23, 0.43],
  elm: ['American elm', 0.00144, 0.00338, 1.34, 0.5],
  hackberry: ['Hackberry', 0.00165, 0.00315, 1.19, 0.53],
  pecan: ['Pecan', 0.00169, 0.00315, 1.73, 0.66],
  blackLocust: ['Black locust', 0.00158, 0.00252, 2.05, 0.69],
  hardMaple: ['Hard (sugar) maple', 0.00165, 0.00353, 1.83, 0.63],
  softMaple: ['Soft (red) maple', 0.00137, 0.00289, 1.64, 0.54],
  bigleafMaple: ['Bigleaf maple', 0.00126, 0.00248, 1.45, 0.48],
  redOak: ['Northern red oak', 0.00137, 0.00304, 1.82, 0.63],
  whiteOak: ['White oak', 0.00194, 0.00376, 1.78, 0.68],
  poplar: ['Yellow-poplar', 0.00158, 0.00289, 1.58, 0.42],
  sassafras: ['Sassafras', 0.00137, 0.00216, 1.12, 0.46],
  sweetgum: ['Sweetgum', 0.00183, 0.00365, 1.64, 0.52],
  sycamore: ['American sycamore', 0.00172, 0.00297, 1.42, 0.49],
  walnut: ['Black walnut', 0.0019, 0.00274, 1.68, 0.55],
  redcedar: ['Eastern redcedar', 0.00106, 0.00162, 0.88, 0.47],
  westernRedcedar: ['Western redcedar', 0.00111, 0.00234, 1.11, 0.32],
  yellowCedar: ['Yellow cedar', 0.00095, 0.00208, 1.42, 0.44],
  douglasFir: ['Douglas-fir (coast)', 0.00165, 0.00267, 1.95, 0.48],
  whiteFir: ['White fir', 0.00112, 0.00245, 1.5, 0.39],
  hemlock: ['Western hemlock', 0.00144, 0.00274, 1.63, 0.45],
  larch: ['Western larch', 0.00155, 0.00323, 1.87, 0.52],
  whitePine: ['Eastern white pine', 0.00071, 0.00212, 1.24, 0.35],
  ponderosaPine: ['Ponderosa pine', 0.00133, 0.00216, 1.29, 0.4],
  loblollyPine: ['Southern yellow pine (loblolly)', 0.00165, 0.00259, 1.79, 0.51],
  longleafPine: ['Longleaf pine', 0.00137, 0.00248, 1.98, 0.59],
  sugarPine: ['Sugar pine', 0.00099, 0.00194, 1.19, 0.36],
  redwood: ['Redwood (young growth)', 0.00101, 0.00229, 1.1, 0.35],
  sitkaSpruce: ['Sitka spruce', 0.00148, 0.00263, 1.57, 0.4],
} as const satisfies Record<string, readonly [string, number, number, number, number]>;

export type Species = keyof typeof SPECIES;

export const speciesOptions = Object.fromEntries(
  Object.entries(SPECIES).map(([k, s]) => [k, s[0]]),
) as Record<Species, string>;

/** Equilibrium moisture content (%) by the Hailwood–Horrobin fit, Eq. 4–5, with T in °C. */
export function emc(t: number, humidity: number): number {
  const w = 349 + 1.29 * t + 0.0135 * t * t;
  const k = 0.805 + 0.000736 * t - 0.00000273 * t * t;
  const k1 = 6.27 - 0.00938 * t - 0.000303 * t * t;
  const k2 = 1.91 + 0.0407 * t - 0.000293 * t * t;
  const kh = (k * humidity) / 100;
  const a = k1 * kh;
  const b = a * k2 * kh;
  return (1800 / w) * (kh / (1 - kh) + (a + 2 * b) / (1 + a + b));
}
