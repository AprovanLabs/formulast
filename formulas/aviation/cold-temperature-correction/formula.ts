import { check, defineFormula, f } from 'formulast';

const L = 0.0019812;

export default defineFormula({
  title: 'Cold temperature correction',
  summary: 'Finds how much to add to a published altitude when the air is colder than standard.',
  about:
    'In cold air a barometric altimeter reads high, so the aircraft flies lower than it shows. This applies the simplified ICAO correction to a minimum altitude on an approach or departure. Keep the reported altimeter setting and add the correction to the altitude instead. The method stays within about 5% for airports up to 10,000 ft and heights up to 5,000 ft above them. No correction is made at or above standard temperature.',
  tags: [
    'cold weather altimetry',
    'temperature compensation',
    'altimeter error',
    'icao cold temperature',
    'instrument approach',
    'how much to add in cold weather',
  ],
  equation:
    't₀ = airport temperature + 0.0019812 × airport elevation\nH = published altitude − airport elevation\ncorrection = H × (15 − t₀) ÷ (273 + t₀ − 0.5 × 0.0019812 × (H + airport elevation))',
  sources: [
    { title: 'ICAO Doc 8168 (PANS-OPS), simplified temperature correction' },
    {
      title: 'Transport Canada AC 500-020, section 4.7',
      url: 'https://tc.canada.ca/en/aviation/reference-centre/advisory-circulars/advisory-circular-ac-no-500-020',
    },
  ],
  caution:
    'Follow the correction method, rounding, and reporting rules of the state and operator you fly under. Tell ATC when you apply corrections.',
  inputs: {
    temperature: f.number({ label: 'Airport temperature', unit: '°C', min: -70, max: 50 }),
    elevation: f.number({ label: 'Airport elevation', unit: 'ft', min: -1500, max: 15000 }),
    altitude: f.number({ label: 'Published altitude', unit: 'ft', min: -1500, max: 30000 }),
    rounding: f.choice({
      label: 'Round up to',
      default: '100',
      options: { none: 'No rounding', '10': 'Next 10 ft', '100': 'Next 100 ft' },
    }),
  },
  outputs: {
    corrected: f.number({ label: 'Altitude to fly', unit: 'ft', decimals: 0 }),
    correction: f.number({ label: 'Correction', unit: 'ft', decimals: 0 }),
    height: f.number({ label: 'Height above airport', unit: 'ft', decimals: 0 }),
    deviation: f.number({ label: 'Deviation from standard', unit: '°C', decimals: 1 }),
    ruleOfThumb: f.number({
      label: '4% rule of thumb',
      unit: 'ft',
      decimals: 0,
      help: '4% of the height for each 10 °C below standard.',
    }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ temperature, elevation, altitude, rounding }) => {
    const height = altitude - elevation;
    check(height > 0, 'The published altitude must be above the airport.', 'altitude');
    const t0 = temperature + L * elevation;
    const deviation = t0 - 15;
    const correction =
      deviation >= 0 ? 0 : (height * -deviation) / (273 + t0 - 0.5 * L * (height + elevation));
    const raw = altitude + correction;
    const step = rounding === 'none' ? 0 : Number(rounding);
    return {
      corrected: step && correction > 0 ? Math.ceil(raw / step - 1e-9) * step : raw,
      correction,
      height,
      deviation,
      ruleOfThumb: deviation >= 0 ? 0 : height * 0.004 * -deviation,
      note:
        correction === 0
          ? 'At or above standard temperature, so no correction applies.'
          : height > 5000 || elevation > 10000
            ? 'Outside the range where this simplified method is within 5%.'
            : null,
    };
  },
  examples: [
    {
      title: 'Final approach fix at −25 °C',
      inputs: { temperature: -25, elevation: 1000, altitude: 3000 },
      outputs: { correction: 308, corrected: 3400, ruleOfThumb: 304 },
      tolerance: 0.5,
    },
    {
      title: 'Minimum descent altitude',
      inputs: { temperature: -25, elevation: 1000, altitude: 1500, rounding: '10' },
      outputs: { correction: 76.5, corrected: 1580 },
      tolerance: 0.1,
    },
    {
      title: 'Sea-level airport at −20 °C',
      inputs: { temperature: -20, elevation: 0, altitude: 1000, rounding: 'none' },
      outputs: { correction: 138.8837083, corrected: 1138.883708 },
    },
    {
      title: 'Mild day needs none',
      inputs: { temperature: 20, elevation: 0, altitude: 2000 },
      outputs: { correction: 0, corrected: 2000 },
    },
  ],
  refusals: [
    { inputs: { temperature: -10, elevation: 2000, altitude: 1500 }, message: 'above the airport' },
  ],
});
