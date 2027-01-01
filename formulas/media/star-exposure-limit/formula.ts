import { check, defineFormula, f, radians } from 'formulast';

// Label, width and height in mm, conventional crop factor.
const SENSORS = {
  fullFrame: ['Full frame (36 × 24 mm)', 36, 24, 1],
  apsc: ['APS-C 1.5× (23.5 × 15.6 mm)', 23.5, 15.6, 1.5],
  apscCanon: ['APS-C 1.6× Canon (22.3 × 14.9 mm)', 22.3, 14.9, 1.6],
  mft: ['Micro Four Thirds 2× (17.3 × 13 mm)', 17.3, 13, 2],
  oneInch: ['1-inch 2.7× (13.2 × 8.8 mm)', 13.2, 8.8, 2.7],
  medium: ['Medium format 0.79× (43.8 × 32.9 mm)', 43.8, 32.9, 0.79],
} as const;

const full = { rule: 'full' };
const custom = { sensor: 'custom' };

export default defineFormula({
  title: 'Star exposure limit',
  summary: 'Estimates the longest exposure before stars trail, using the NPF and 500 rules.',
  about:
    'For nightscapes on a fixed tripod. The NPF rule, developed by Frédéric Michaud of the Société Astronomique du Havre (SAH), accounts for aperture, pixel pitch, and focal length. Its simplified form assumes stars near the celestial equator and slight trailing; the full form adds declination and a strictness factor. The older 500 rule uses only focal length and crop factor and usually allows visible trailing on modern sensors. Neither suits telescopes or tracked mounts. Pixel pitch can be estimated from sensor area and megapixels. Preset sensors use their conventional crop factors; custom ones use the diagonal.',
  tags: [
    'npf rule',
    '500 rule',
    'astrophotography',
    'milky way',
    'star trails',
    'nightscape',
    'shutter speed',
    'night photography',
    'how long to expose for stars',
  ],
  equation:
    'NPF simplified: t = (35N + 30p) ÷ f\nNPF full: t = k × (16.9N + 0.1f + 13.7p) ÷ (f × cos δ)\n500 rule: t = 500 ÷ (f × crop factor)\npixel pitch p (µm) = √(sensor area in mm² ÷ megapixels)\ntrail (px) = 1000 × f × t × cos δ ÷ (13713 × p)',
  sources: [
    {
      title: 'Frédéric Michaud, Société Astronomique du Havre (SAH), La Règle NPF',
      url: 'https://sahavre.fr/wp/regle-npf-rule/',
    },
    {
      title: 'Frédéric Michaud, Société Astronomique du Havre (SAH), Les coulisses de la règle NPF',
      url: 'https://sahavre.fr/wp/les-coulisses-de-la-regle-npf/',
    },
    {
      title: 'AstroBackyard, 500 Rule for Astrophotography',
      url: 'https://astrobackyard.com/the-500-rule/',
    },
  ],
  inputs: {
    focalLength: f.number({
      label: 'Focal length',
      unit: 'mm',
      min: 4,
      max: 600,
      help: 'The actual focal length on the lens, without crop conversion.',
    }),
    aperture: f.number({ label: 'Aperture (f-number)', min: 0.7, max: 32, default: 2.8 }),
    sensor: f.choice({
      label: 'Sensor size',
      options: {
        ...(Object.fromEntries(Object.entries(SENSORS).map(([k, v]) => [k, v[0]])) as Record<
          keyof typeof SENSORS,
          string
        >),
        custom: 'Custom size',
      },
      default: 'fullFrame',
    }),
    sensorWidth: f.optional(
      f.number({ label: 'Sensor width', unit: 'mm', min: 2, max: 100, when: custom }),
    ),
    sensorHeight: f.optional(
      f.number({ label: 'Sensor height', unit: 'mm', min: 2, max: 100, when: custom }),
    ),
    pitchFrom: f.choice({
      label: 'Pixel pitch from',
      options: { resolution: 'Resolution', known: 'Known pixel pitch' },
      default: 'resolution',
    }),
    megapixels: f.number({
      label: 'Resolution',
      unit: 'MP',
      min: 1,
      max: 500,
      default: 24,
      when: { pitchFrom: 'resolution' },
    }),
    pitch: f.optional(
      f.number({
        label: 'Pixel pitch',
        unit: 'µm',
        min: 0.5,
        max: 30,
        when: { pitchFrom: 'known' },
      }),
    ),
    rule: f.choice({
      label: 'NPF version',
      options: { simple: 'Simplified', full: 'Full, with declination' },
      default: 'simple',
    }),
    strictness: f.number({
      label: 'Trailing tolerance (k)',
      min: 1,
      max: 3,
      default: 2,
      when: full,
      help: '1 for pinpoint stars, 3 for slightly elongated ones.',
    }),
    declination: f.number({
      label: 'Declination',
      unit: '°',
      min: -80,
      max: 80,
      default: 0,
      when: full,
      help: 'The declination in the frame closest to 0°. Use 0 if unsure.',
    }),
  },
  outputs: {
    npf: f.number({ label: 'NPF rule limit', unit: 's', decimals: 1 }),
    rule500: f.number({ label: '500 rule limit', unit: 's', decimals: 1 }),
    pixelPitch: f.number({ label: 'Pixel pitch used', unit: 'µm', decimals: 2 }),
    crop: f.number({ label: 'Crop factor used by the 500 rule', decimals: 2 }),
    npfTrail: f.number({
      label: 'Star movement at the NPF limit',
      unit: 'px',
      decimals: 1,
      help: 'How far a star moves across the sensor during the exposure.',
    }),
    rule500Trail: f.number({
      label: 'Star movement at the 500 rule limit',
      unit: 'px',
      decimals: 1,
      help: 'At the same declination as the NPF result.',
    }),
  },
  compute: (i) => {
    let w: number;
    let h: number;
    let crop: number;
    if (i.sensor === 'custom') {
      check(i.sensorWidth !== null, 'Enter the sensor width.', 'sensorWidth');
      check(i.sensorHeight !== null, 'Enter the sensor height.', 'sensorHeight');
      [w, h] = [i.sensorWidth, i.sensorHeight];
      crop = Math.hypot(36, 24) / Math.hypot(w, h);
    } else [, w, h, crop] = SENSORS[i.sensor];
    check(i.pitchFrom !== 'known' || i.pitch !== null, 'Enter the pixel pitch.', 'pitch');
    const p = i.pitch ?? Math.sqrt((w * h) / i.megapixels);
    const fl = i.focalLength;
    const n = i.aperture;
    const isFull = i.rule === 'full';
    const c = isFull ? Math.cos(radians(i.declination)) : 1;
    const npf = isFull
      ? (i.strictness * (16.9 * n + 0.1 * fl + 13.7 * p)) / (fl * c)
      : (35 * n + 30 * p) / fl;
    const rule500 = 500 / (fl * crop);
    const trail = (t: number) => (1000 * fl * t * c) / (13713 * p);
    return {
      npf,
      rule500,
      pixelPitch: p,
      crop,
      npfTrail: trail(npf),
      rule500Trail: trail(rule500),
    };
  },
  examples: [
    {
      title: '20 mm on a 24 MP full-frame camera',
      inputs: { focalLength: 20 },
      outputs: { npf: 13.9, rule500: 25, pixelPitch: 6, npfTrail: 3.378789 },
    },
    {
      title: '50 mm f/1.8 on Canon APS-C',
      inputs: { focalLength: 50, aperture: 1.8, sensor: 'apscCanon' },
      outputs: { npf: 3.492499, rule500: 6.25, pixelPitch: 3.720831 },
    },
    {
      title: 'Strict limit at 40° declination',
      inputs: {
        focalLength: 14,
        aperture: 1.8,
        pitchFrom: 'known',
        pitch: 4.35,
        rule: 'full',
        strictness: 1,
        declination: 40,
      },
      outputs: { npf: 8.523843, rule500: 35.714286, npfTrail: 1.532483 },
    },
    {
      title: 'Custom compact sensor',
      inputs: {
        focalLength: 8.8,
        aperture: 1.8,
        sensor: 'custom',
        sensorWidth: 9.8,
        sensorHeight: 7.3,
        megapixels: 20,
      },
      outputs: { npf: 13.60669, rule500: 16.047521, crop: 3.540621 },
    },
  ],
  refusals: [{ inputs: { focalLength: 20, sensor: 'custom' }, message: 'sensor width' }],
});
