import { check, defineFormula, f } from 'formulast';

/** Tire diameter in inches from a size code or a plain number. */
function diameter(text: string) {
  const t = text.trim();
  const bad = 'Write a tire size like 225/45R17 or 33x12.5R15, or a diameter in inches like 26.5.';
  let d: number;
  const metric =
    /^(?:P|LT)?\s*(\d{3})\s*\/\s*(\d{2}(?:\.\d)?)\s*[-/ ]?\s*(?:Z?R|D|B|-)?\s*F?\s*(\d{2}(?:\.\d)?)\s*(?:C|LT)?$/i.exec(
      t,
    );
  const flotation =
    /^(\d{2}(?:\.\d{1,2})?)\s*[x×]\s*\d{1,2}(?:\.\d{1,2})?\s*[- ]?\s*(?:R|LT|D)?\s*\d{2}(?:\.\d)?\s*(?:LT)?$/i.exec(
      t,
    );
  const plain = /^(\d{1,2}(?:\.\d{1,3})?)\s*(?:"|in|inch|inches)?$/i.exec(t);
  if (metric) {
    const [w, a, r] = [+metric[1], +metric[2], +metric[3]];
    check(w >= 100 && w <= 500 && a >= 20 && a <= 95 && r >= 10 && r <= 30, bad, 'tire');
    d = (2 * w * a) / 100 / 25.4 + r;
  } else if (flotation) d = +flotation[1];
  else {
    check(plain, bad, 'tire');
    d = +plain[1];
  }
  check(d >= 10 && d <= 60, 'Enter a tire diameter between 10 and 60 inches.', 'tire');
  return d;
}

const spd = { unit: 'mph', follows: { units: { kmh: { unit: 'km/h' } } } };

export default defineFormula({
  title: 'Engine RPM and road speed',
  summary: 'Finds road speed, engine speed, or axle ratio from gearing and tire size.',
  about:
    'Fill in any two of engine speed, road speed, and axle ratio. The result assumes a locked driveline, so a slipping torque converter or clutch adds a little engine speed in practice. Tire sizes give the nominal diameter. A loaded tire rolls slightly smaller, and the maker’s revolutions per mile, converted to a diameter, is more exact. Use a transmission ratio of 1 for direct drive and below 1 for overdrive.',
  tags: [
    'rpm calculator',
    'gear ratio',
    'rpm to mph',
    'mph to rpm',
    'axle ratio',
    'final drive',
    'cruising rpm',
    'what rpm at 70 mph',
    'rear end gears',
    'tire size',
  ],
  equation: 'mph = rpm × π × tire diameter (in) × 60 ÷ (gear ratio × axle ratio × 63,360)',
  sources: [
    { title: 'Spicer, automotive calculators', url: 'https://www.spicerparts.com/calculators' },
  ],
  solve: { inputs: ['rpm', 'speed', 'axle'], count: 2 },
  headline: 'solved',
  inputs: {
    units: f.choice({
      label: 'Speed unit',
      default: 'mph',
      options: { mph: 'Miles per hour', kmh: 'Kilometers per hour' },
    }),
    rpm: f.optional(f.number({ label: 'Engine speed', unit: 'rpm', min: 100, max: 25000 })),
    speed: f.optional(f.number({ label: 'Road speed', ...spd, min: 0.5, max: 800 })),
    axle: f.optional(
      f.number({
        label: 'Axle (final drive) ratio',
        min: 0.5,
        max: 20,
        step: 0.01,
        help: 'For example 3.73.',
      }),
    ),
    gear: f.number({
      label: 'Transmission gear ratio',
      min: 0.3,
      max: 20,
      step: 0.01,
      default: 1,
      help: 'The ratio of the gear in use. Overdrive gears are below 1.',
    }),
    tire: f.text({
      label: 'Tire size',
      maxLength: 24,
      help: 'Like 225/45R17 or 33x12.5R15, or a diameter in inches.',
    }),
  },
  outputs: {
    solved: f.text({ label: 'Solved for', help: 'The name of the output worked out.' }),
    outRpm: f.number({ label: 'Engine speed', unit: 'rpm', decimals: 0 }),
    outSpeed: f.number({ label: 'Road speed', ...spd, decimals: 1 }),
    outAxle: f.number({ label: 'Axle ratio', decimals: 2 }),
    overall: f.number({ label: 'Overall ratio', decimals: 2 }),
    per1000: f.number({ label: 'Speed per 1,000 rpm', ...spd, decimals: 1 }),
    tireIn: f.number({ label: 'Tire diameter', unit: 'in', decimals: 2 }),
    revsPerMile: f.number({ label: 'Tire revolutions per mile', decimals: 0 }),
    table: f.table({
      label: 'Speed across the rev range',
      columns: {
        engine: f.integer({ label: 'Engine', unit: 'rpm' }),
        road: f.number({ label: 'Road speed', ...spd, decimals: 1 }),
      },
    }),
  },
  compute: ({ units, rpm, speed, axle, gear, tire }) => {
    const given = [rpm, speed, axle].filter((v) => v !== null).length;
    check(given >= 2, 'Fill in two of engine speed, road speed, and axle ratio.');
    check(
      given === 2,
      'Clear one of engine speed, road speed, or axle ratio so it can be worked out.',
    );
    const d = diameter(tire);
    // Speed per wheel rpm.
    const k = ((Math.PI * d * 60) / 63360) * (units === 'kmh' ? 1.609344 : 1);
    const a = axle ?? (rpm! * k) / (speed! * gear);
    const r = rpm ?? (speed! * gear * a) / k;
    const v = speed ?? (r * k) / (gear * a);
    check(
      a >= 0.1 && a <= 100 && r <= 100000 && v <= 5000,
      'That combination is far outside what a vehicle can do.',
    );
    const table = [];
    for (let e = 1000; e <= 7000; e += 500) table.push({ engine: e, road: (e * k) / (gear * a) });
    return {
      solved: rpm === null ? 'outRpm' : speed === null ? 'outSpeed' : 'outAxle',
      outRpm: r,
      outSpeed: v,
      outAxle: a,
      overall: gear * a,
      per1000: (1000 * k) / (gear * a),
      tireIn: d,
      revsPerMile: 63360 / (Math.PI * d),
      table,
    };
  },
  examples: [
    {
      title: 'Cruising at 70 mph in overdrive',
      inputs: { speed: 70, axle: 3.73, gear: 0.7, tire: '225/45R17' },
      outputs: { solved: 'outRpm', outRpm: 2460.129465, tireIn: 24.97244094 },
    },
    {
      title: 'Speed at 6,000 rpm',
      inputs: { rpm: 6000, axle: 3.55, tire: '26' },
      outputs: { solved: 'outSpeed', outSpeed: 130.7320887 },
    },
    {
      title: 'Axle ratio for 2,000 rpm at 65 mph',
      inputs: { rpm: 2000, speed: 65, gear: 0.67, tire: '33x12.50R17' },
      outputs: { solved: 'outAxle', outAxle: 4.508600249, tireIn: 33 },
    },
    {
      title: 'Highway cruise in km/h',
      inputs: { units: 'kmh', speed: 120, axle: 3.9, gear: 0.8, tire: '205/55R16' },
      outputs: { outRpm: 3143.303829 },
    },
  ],
  refusals: [{ inputs: { rpm: 3000, tire: '26' }, message: 'Fill in two' }],
});
