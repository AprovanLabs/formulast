type Preset = readonly [string, number, number, number];

/** A row of a chart that lists starting watts on top of running watts, as EWEB's does. */
const plus = (label: string, running: number, extra: number, hours: number): Preset => [
  label,
  running,
  running + extra,
  hours,
];

/**
 * Typical figures: label, running W, total starting W, and hours of actual draw per day.
 * Literal rows follow Honda's chart, which lists total starting watts.
 */

export const APPLIANCES = {
  fridge: ['Refrigerator', 160, 1200, 8],
  freezer: ['Freezer', 160, 1200, 8],
  sump: ['Sump pump 1/3 hp', 800, 1300, 2],
  sumpLarge: ['Sump pump 1/2 hp', 1050, 2150, 2],
  well: plus('Well pump 1/3 hp', 1000, 2000, 1),
  furnace: ['Furnace fan 1/4 hp', 600, 1000, 8],
  furnaceLarge: ['Furnace fan 1/2 hp', 875, 2350, 8],
  windowAc: ['Window AC 10k BTU', 1500, 2200, 8],
  fan: ['Portable fan', 40, 120, 8],
  heater: plus('Space heater', 1500, 0, 4),
  light: ['LED bulb', 10, 10, 6],
  router: ['Wi-Fi router', 20, 20, 24],
  phone: plus('Phone charger', 20, 0, 2),
  laptop: plus('Laptop', 60, 0, 6),
  desktop: ['Desktop PC', 600, 600, 4],
  tv: ['Television', 190, 190, 4],
  microwave: ['Microwave', 1500, 1500, 0.5],
  coffee: ['Coffee maker', 600, 600, 0.5],
  range: ['Range element', 2100, 2100, 1],
  waterHeater: ['Water heater', 4500, 4500, 3],
  washer: ['Washing machine', 1200, 1200, 1],
  dryer: ['Electric dryer', 5400, 6750, 1],
  garage: ['Garage door', 720, 1420, 0.1],
} as const satisfies Record<string, Preset>;

export type Appliance = keyof typeof APPLIANCES;

export const CHOICES = Object.fromEntries(
  Object.entries(APPLIANCES).map(([k, a]) => [k, a[0]]),
) as Record<Appliance, string>;
