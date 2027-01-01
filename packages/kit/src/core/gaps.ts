// Tells a difference between temperatures from a temperature by its label.

const GAP =
  /\b(differen(ce|tial)|delta|ΔT?|minus|rise|drop|swing|superheat(ing)?|subcool(ing)?|deadband|hysteresis|friction factor)\b|Δ|\btemperature (change|increase|decrease|gain|loss|spread|offset|margin|tolerance|depression|approach)\b|\b(change|increase|decrease|gain|loss) (in|of) temperature\b/i;

/** Whether a label such as "Temperature rise" names a difference between temperatures. */
export const namesGap = (label: string) => GAP.test(label);
