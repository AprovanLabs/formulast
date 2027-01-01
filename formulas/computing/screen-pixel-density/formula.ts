import { defineFormula, f, gcd } from 'formulast';

export default defineFormula({
  title: 'Screen pixel density',
  summary:
    'Finds a display’s pixels per inch, physical size, and the distance at which pixels blend.',
  about:
    'Pixel density tells how sharp a screen looks. It follows from the resolution and the diagonal size, assuming square pixels. The distance given is where one pixel spans one arcminute, the detail a person with 20/20 vision can typically resolve; from farther away individual pixels are hard to make out. People with sharper eyesight may need to sit farther back.',
  tags: [
    'ppi',
    'dpi',
    'pixel density',
    'retina',
    'monitor',
    'display',
    'resolution',
    'pixel pitch',
    'screen size',
    'what is my monitor ppi',
  ],
  equation: 'PPI = √(width² + height²) ÷ diagonal\ndistance = 1 ÷ (PPI × 2 tan(0.5′))',
  inputs: {
    width: f.integer({ label: 'Horizontal resolution', unit: 'px', min: 1, max: 100000 }),
    height: f.integer({ label: 'Vertical resolution', unit: 'px', min: 1, max: 100000 }),
    diagonal: f.number({ label: 'Diagonal', unit: 'in', min: 0.1, max: 10000, step: 0.5 }),
  },
  outputs: {
    ppi: f.number({ label: 'Pixel density', unit: 'PPI', decimals: 1 }),
    ppcm: f.number({ label: 'Pixels per centimeter', unit: 'px/cm', decimals: 1 }),
    pitch: f.number({ label: 'Pixel pitch', unit: 'mm', decimals: 3 }),
    megapixels: f.number({ label: 'Total pixels', unit: 'MP', decimals: 2 }),
    aspect: f.text({ label: 'Aspect ratio' }),
    sizeIn: f.text({ label: 'Screen size (in)' }),
    sizeCm: f.text({ label: 'Screen size (cm)' }),
    distanceCm: f.number({ label: 'Pixels blend beyond', unit: 'cm', decimals: 0 }),
    distanceIn: f.number({ label: 'Same distance in inches', unit: 'in', decimals: 0 }),
  },
  compute: ({ width, height, diagonal }) => {
    const ppi = Math.hypot(width, height) / diagonal;
    const w = width / ppi;
    const h = height / ppi;
    const g = gcd(width, height);
    const dist = 1 / (ppi * 2 * Math.tan(Math.PI / (180 * 120)));
    return {
      ppi,
      ppcm: ppi / 2.54,
      pitch: 25.4 / ppi,
      megapixels: (width * height) / 1e6,
      aspect: `${width / g}:${height / g}`,
      sizeIn: `${w.toFixed(1)} × ${h.toFixed(1)} in`,
      sizeCm: `${(w * 2.54).toFixed(1)} × ${(h * 2.54).toFixed(1)} cm`,
      distanceCm: dist * 2.54,
      distanceIn: dist,
    };
  },
  examples: [
    {
      title: '27-inch 4K monitor',
      inputs: { width: 3840, height: 2160, diagonal: 27 },
      outputs: {
        ppi: 163.1783089,
        aspect: '16:9',
        sizeIn: '23.5 × 13.2 in',
        distanceIn: 21.06742477,
        megapixels: 8.2944,
      },
    },
    {
      title: '24-inch 1080p monitor',
      inputs: { width: 1920, height: 1080, diagonal: 24 },
      outputs: { ppi: 91.79, pitch: 0.2767 },
      tolerance: 0.005,
    },
    {
      title: 'Original Retina iPhone',
      inputs: { width: 640, height: 960, diagonal: 3.5 },
      outputs: { ppi: 329.65, aspect: '2:3' },
      tolerance: 0.01,
    },
  ],
});
