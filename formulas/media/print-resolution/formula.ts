import { check, defineFormula, f, formatNumber, round } from 'formulast';

export default defineFormula({
  title: 'How large can I print this image?',
  summary:
    'Finds the print size an image supports at a given resolution, or the pixels a print needs.',
  about:
    'Print resolution is the number of image pixels packed into each inch of paper, often called DPI though strictly PPI. Around 300 PPI looks sharp in the hand, 150–200 is fine for posters seen from a step away, and large banners viewed from across a room can go lower. Give the pixel size to find the print size, a print size to find the pixels needed, or both to check the resolution you will get.',
  tags: [
    'print size',
    'dpi',
    'ppi',
    'print resolution',
    'pixels to inches',
    'poster',
    'photo print',
    'megapixels',
    'photography',
  ],
  equation: 'inches = pixels ÷ PPI\npixels = inches × PPI\nPPI = pixels ÷ inches\n1 inch = 2.54 cm',
  inputs: {
    pixelWidth: f.optional(f.integer({ label: 'Image width', unit: 'px', min: 1, max: 200000 })),
    pixelHeight: f.optional(f.integer({ label: 'Image height', unit: 'px', min: 1, max: 200000 })),
    printWidth: f.optional(
      f.number({ label: 'Print width', min: 0.1, max: 10000, help: 'Leave blank to work it out.' }),
    ),
    printHeight: f.optional(f.number({ label: 'Print height', min: 0.1, max: 10000 })),
    unit: f.choice({
      label: 'Print unit',
      default: 'in',
      options: { in: 'Inches', cm: 'Centimeters' },
    }),
    ppi: f.number({ label: 'Target resolution', unit: 'PPI', min: 10, max: 5000, default: 300 }),
  },
  outputs: {
    answer: f.text({ label: 'Result' }),
    mode: f.choice({
      label: 'Worked out',
      options: { size: 'Print size', pixels: 'Pixels needed', ppi: 'Resolution' },
    }),
    resolution: f.number({ label: 'Resolution', unit: 'PPI', decimals: 0 }),
    quality: f.text({ label: 'Typical use' }),
    widthIn: f.number({ label: 'Width in inches', unit: 'in', decimals: 2 }),
    heightIn: f.number({ label: 'Height in inches', unit: 'in', decimals: 2 }),
    widthCm: f.number({ label: 'Width in cm', unit: 'cm', decimals: 1 }),
    heightCm: f.number({ label: 'Height in cm', unit: 'cm', decimals: 1 }),
    widthPx: f.integer({ label: 'Width in pixels', unit: 'px' }),
    heightPx: f.integer({ label: 'Height in pixels', unit: 'px' }),
    megapixels: f.number({ label: 'Megapixels', unit: 'MP', decimals: 1 }),
  },
  compute: ({ pixelWidth: pw, pixelHeight: ph, printWidth, printHeight, unit, ppi }) => {
    check(
      (pw === null) === (ph === null),
      'Enter both image width and height.',
      pw === null ? 'pixelWidth' : 'pixelHeight',
    );
    const k = unit === 'in' ? 1 : 1 / 2.54;
    let w = printWidth === null ? null : printWidth * k;
    let h = printHeight === null ? null : printHeight * k;
    const fmt = (v: number) => formatNumber(round(v / k, 1));
    let mode: 'size' | 'pixels' | 'ppi';
    let res = ppi;
    let x: number;
    let y: number;
    let answer: string;
    if (pw !== null && ph !== null) {
      x = pw;
      y = ph;
      if (w === null && h === null) {
        mode = 'size';
        w = x / ppi;
        h = y / ppi;
        answer = `${fmt(w)} × ${fmt(h)} ${unit}`;
      } else {
        mode = 'ppi';
        w ??= (h! * x) / y;
        h ??= (w * y) / x;
        res = Math.min(x / w, y / h);
        answer = `${formatNumber(Math.round(res))} PPI`;
      }
    } else {
      check(
        w !== null && h !== null,
        'Enter the image size in pixels, or both sides of the print.',
        'pixelWidth',
      );
      mode = 'pixels';
      x = Math.ceil(w * ppi - 1e-6);
      y = Math.ceil(h * ppi - 1e-6);
      answer = `${formatNumber(x)} × ${formatNumber(y)} px`;
    }
    return {
      answer,
      mode,
      resolution: res,
      quality:
        res >= 299.5
          ? 'Sharp up close'
          : res >= 200
            ? 'Good for handheld prints'
            : res >= 150
              ? 'Fine for posters'
              : res >= 72
                ? 'Only for viewing from a distance'
                : 'Likely to look pixelated',
      widthIn: w,
      heightIn: h,
      widthCm: w * 2.54,
      heightCm: h * 2.54,
      widthPx: x,
      heightPx: y,
      megapixels: (x * y) / 1e6,
    };
  },
  examples: [
    {
      title: '24 MP photo at 300 PPI',
      inputs: { pixelWidth: 6000, pixelHeight: 4000 },
      outputs: { answer: '20 × 13.3 in', widthCm: 50.8, heightCm: 33.867, megapixels: 24 },
      tolerance: 0.001,
    },
    {
      title: 'Pixels for an A4 page',
      inputs: { printWidth: 21, printHeight: 29.7, unit: 'cm' },
      outputs: { widthPx: 2481, heightPx: 3508, mode: 'pixels' },
    },
    {
      title: 'Phone photo as a 16 × 24 poster',
      inputs: { pixelWidth: 3024, pixelHeight: 4032, printWidth: 16, printHeight: 24 },
      outputs: { answer: '168 PPI', resolution: 168, quality: 'Fine for posters' },
    },
    {
      title: 'Print 10 inches wide',
      inputs: { pixelWidth: 3000, pixelHeight: 2000, printWidth: 10 },
      outputs: { resolution: 300, heightIn: 6.6667 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { printWidth: 8 }, message: 'both sides' }],
});
