/** Typical figures: label, running W, total starting W, and hours of actual draw per day. */
export const APPLIANCES = {
  fridge: ['Refrigerator', 160, 1200, 8],
  freezer: ['Freezer', 160, 1200, 8],
  sump: ['Sump pump 1/3 hp', 800, 1300, 2],
  sumpLarge: ['Sump pump 1/2 hp', 1050, 2150, 2],
  well: ['Well pump 1/3 hp', 1000, 2000, 1],
  furnace: ['Furnace fan 1/4 hp', 600, 1000, 8],
  furnaceLarge: ['Furnace fan 1/2 hp', 875, 2350, 8],
  windowAc: ['Window AC 10k BTU', 1500, 2200, 8],
  fan: ['Portable fan', 40, 120, 8],
  heater: ['Space heater', 1500, 1500, 4],
  light: ['LED bulb', 10, 10, 6],
  router: ['Wi-Fi router', 20, 20, 24],
  phone: ['Phone charger', 20, 20, 2],
  laptop: ['Laptop', 60, 60, 6],
  desktop: ['Desktop PC', 600, 600, 4],
  tv: ['Television', 190, 190, 4],
  microwave: ['Microwave', 1500, 1500, 0.5],
  coffee: ['Coffee maker', 600, 600, 0.5],
  range: ['Range element', 2100, 2100, 1],
  waterHeater: ['Water heater', 4500, 4500, 3],
  washer: ['Washing machine', 1200, 1200, 1],
  dryer: ['Electric dryer', 5400, 6750, 1],
  garage: ['Garage door', 720, 1420, 0.1],
} as const satisfies Record<string, readonly [string, number, number, number]>;

export type Appliance = keyof typeof APPLIANCES;

export const CHOICES = Object.fromEntries(
  Object.entries(APPLIANCES).map(([k, a]) => [k, a[0]]),
) as Record<Appliance, string>;
