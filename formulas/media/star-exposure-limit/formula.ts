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

/** Apparent rotation of the sky in radians per second: one turn per sidereal day. */
const SKY_RATE = (2 * Math.PI) / 86164;
const ARCSEC_PER_RADIAN = 648000 / Math.PI;

const custom = { sensor: 'custom' };

export default defineFormula({
  title: 'Star exposure limit',
  summary:
    'Works out the longest exposure that keeps star trails within a chosen number of pixels.',
  about:
    'For nightscapes on a fixed tripod. The sky turns once every 23 hours 56 minutes 4 seconds, and a star’s speed across the sensor follows from that rate, the focal length, the pixel pitch, and the star’s declination. Stars on the celestial equator move fastest, and those near the poles move slowest. The result is the time a star takes to cross the number of pixels you allow. One pixel holds up at full zoom, while two or three often look fine in a reduced image. The calculation applies near the center of the frame; wide lenses stretch trails toward the corners. It leaves out blur from the lens and diffraction, and does not suit tracked mounts. The older 500 rule is shown for comparison. Pixel pitch can be estimated from sensor area and megapixels.',
  tags: [
    'star trails',
    'astrophotography',
    'milky way',
    'nightscape',
    'shutter speed',
    'night photography',
    '500 rule',
    'pixel scale',
    'how long to expose for stars',
  ],
  equation:
    'ω = 2π ÷ 86,164 s ≈ 7.29 × 10⁻⁵ rad/s\ntrail speed (px/min) = 60 × 1000 × f × ω × cos δ ÷ p\nlongest exposure t (s) = 60 × allowed pixels ÷ trail speed\npixel pitch p (µm) = √(sensor area in mm² ÷ megapixels)\npixel scale (″/px) = 206.265 × p ÷ f\n500 rule: t = 500 ÷ (f × crop factor)',
  sources: [
    {
      title: 'U.S. Naval Observatory, Astronomical Almanac glossary (sidereal day)',
      url: 'https://aa.usno.navy.mil/faq/asa_glossary',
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
    allowed: f.number({
      label: 'Allowed trail length',
      unit: 'px',
      min: 0.5,
      max: 50,
      step: 0.5,
      default: 2,
      help: '1 for viewing at full size, 2 to 3 for images shown smaller.',
    }),
    declination: f.number({
      label: 'Declination',
      unit: '°',
      min: -85,
      max: 85,
      default: 0,
      help: 'The declination in the frame closest to 0°. Use 0 if unsure.',
    }),
  },
  outputs: {
    limit: f.number({ label: 'Longest exposure', unit: 's', decimals: 2 }),
    speed: f.number({ label: 'Star speed across the sensor', unit: 'px/min', decimals: 1 }),
    pixelPitch: f.number({ label: 'Pixel pitch used', unit: 'µm', decimals: 2 }),
    scale: f.number({ label: 'Sky covered by one pixel', unit: '″/px', decimals: 1 }),
    rule500: f.number({ label: '500 rule limit, for comparison', unit: 's', decimals: 2 }),
    rule500Trail: f.number({
      label: 'Trail length at the 500 rule limit',
      unit: 'px',
      decimals: 1,
    }),
    crop: f.number({ label: 'Crop factor used by the 500 rule', decimals: 2 }),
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
    const perPixel = p / 1000 / fl;
    const speed = (SKY_RATE * Math.cos(radians(i.declination))) / perPixel;
    const rule500 = 500 / (fl * crop);
    return {
      limit: i.allowed / speed,
      speed: speed * 60,
      pixelPitch: p,
      scale: perPixel * ARCSEC_PER_RADIAN,
      rule500,
      rule500Trail: rule500 * speed,
      crop,
    };
  },
  examples: [
    {
      title: '20 mm on a 24 MP full-frame camera',
      inputs: { focalLength: 20 },
      outputs: {
        limit: 8.228056,
        speed: 14.584247,
        pixelPitch: 6,
        scale: 61.879442,
        rule500: 25,
        rule500Trail: 6.07677,
      },
    },
    {
      title: '50 mm on Canon APS-C',
      inputs: { focalLength: 50, sensor: 'apscCanon' },
      outputs: { limit: 2.041014, rule500: 6.25, pixelPitch: 3.720831 },
    },
    {
      title: 'One pixel on the Milky Way core',
      inputs: { focalLength: 14, pitchFrom: 'known', pitch: 4.35, allowed: 1, declination: -29 },
      outputs: { limit: 4.871783, rule500: 35.714286, rule500Trail: 7.330845 },
    },
    {
      title: 'Custom compact sensor',
      inputs: {
        focalLength: 8.8,
        sensor: 'custom',
        sensorWidth: 9.8,
        sensorHeight: 7.3,
        megapixels: 20,
        allowed: 3,
        declination: 45,
      },
      outputs: { limit: 12.50429, rule500: 16.047521, crop: 3.540621 },
    },
  ],
  refusals: [
    { inputs: { focalLength: 20, sensor: 'custom' }, message: 'sensor width' },
    { inputs: { focalLength: 20, pitchFrom: 'known' }, message: 'pixel pitch' },
  ],
});
