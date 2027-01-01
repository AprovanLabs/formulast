import { check, defineFormula, f, gcd, refuse, round } from 'formulast';

const COMMON: [string, number][] = [
  ['1:1', 1],
  ['5:4', 1.25],
  ['4:3', 4 / 3],
  ['3:2', 1.5],
  ['16:10', 1.6],
  ['16:9', 16 / 9],
  ['1.85:1', 1.85],
  ['2:1', 2],
  ['21:9', 64 / 27],
  ['2.39:1', 2.39],
  ['32:9', 32 / 9],
];

export function readRatio(text: string): [number, number] {
  const m = /^\s*(\d*\.?\d+)\s*(?:[:x×/]\s*(\d*\.?\d+))?\s*$/i.exec(text);
  const w = m ? +m[1] : 0;
  const h = m ? (m[2] === undefined ? 1 : +m[2]) : 0;
  if (!(w > 0 && h > 0 && w / h >= 0.01 && w / h <= 100))
    refuse('Enter a ratio such as 16:9, 1920x1080, or 1.85.', 'ratio');
  return [w, h];
}

export default defineFormula({
  title: 'What size keeps this aspect ratio?',
  summary:
    'Resizes an image or video frame while keeping its aspect ratio, and names the closest standard ratio.',
  about:
    'Enter a ratio such as 16:9 or the pixel size of an existing image, then the new width or height you want. The other side follows so nothing is stretched. If you give both sides of a target box, the result is the largest size that fits inside it. Odd sizes are matched to the nearest common ratio, which is useful for checking whether a frame will show black bars.',
  tags: [
    'aspect ratio',
    'resize',
    '16:9',
    'image dimensions',
    'resolution',
    'widescreen',
    'video',
    'design',
    'scale image',
  ],
  equation:
    'height = width × h ÷ w\nwidth = height × w ÷ h\nfit in box: scale = min(box width ÷ w, box height ÷ h)',
  inputs: {
    ratio: f.text({
      label: 'Aspect ratio or original size',
      maxLength: 30,
      help: 'Such as 16:9, 1920x1080, or 2.39.',
    }),
    width: f.optional(f.number({ label: 'New width', min: 1, max: 1e6 })),
    height: f.optional(
      f.number({ label: 'New height', min: 1, max: 1e6, help: 'Give both to fit inside a box.' }),
    ),
    whole: f.boolean({ label: 'Round to whole pixels', default: true, advanced: true }),
  },
  outputs: {
    size: f.text({ label: 'New size' }),
    newWidth: f.number({ label: 'Width' }),
    newHeight: f.number({ label: 'Height' }),
    simplified: f.text({ label: 'Simplified ratio' }),
    decimal: f.number({ label: 'Width ÷ height', decimals: 3 }),
    closest: f.text({ label: 'Closest common ratio' }),
    orientation: f.text({ label: 'Orientation' }),
    megapixels: f.number({ label: 'Megapixels', unit: 'MP', decimals: 2 }),
  },
  compute: ({ ratio, width, height, whole }) => {
    const [w, h] = readRatio(ratio);
    check(width !== null || height !== null, 'Enter a new width or height.', 'width');
    const k = Math.min(
      width === null ? Infinity : width / w,
      height === null ? Infinity : height / h,
    );
    const fix = (v: number) => (whole ? Math.max(1, Math.round(v)) : round(v, 2));
    const nw = fix(w * k);
    const nh = fix(h * k);
    const r = w / h;
    const g = Number.isInteger(w) && Number.isInteger(h) && w <= 1e9 && h <= 1e9 ? gcd(w, h) : 0;
    const long = r >= 1 ? r : 1 / r;
    const [name, c] = COMMON.reduce((a, b) =>
      Math.abs(Math.log(b[1] / long)) < Math.abs(Math.log(a[1] / long)) ? b : a,
    );
    const off = Math.abs(long / c - 1) * 100;
    const label = r >= 1 ? name : name.split(':').reverse().join(':');
    return {
      size: `${nw} × ${nh}`,
      newWidth: nw,
      newHeight: nh,
      simplified: g ? `${w / g}:${h / g}` : `${round(r, 3)}:1`,
      decimal: r,
      closest: off < 0.05 ? label : `${label} (${round(off, 1)}% off)`,
      orientation: Math.abs(r - 1) < 1e-9 ? 'Square' : r > 1 ? 'Landscape' : 'Portrait',
      megapixels: (nw * nh) / 1e6,
    };
  },
  examples: [
    {
      title: '16:9 at 1280 wide',
      inputs: { ratio: '16:9', width: 1280 },
      outputs: { size: '1280 × 720', simplified: '16:9', closest: '16:9', megapixels: 0.9216 },
    },
    {
      title: 'Fit a photo inside 800 × 600',
      inputs: { ratio: '6000x4000', width: 800, height: 600 },
      outputs: { size: '800 × 533', simplified: '3:2', decimal: 1.5 },
    },
    {
      title: 'Vertical video 1920 tall',
      inputs: { ratio: '9:16', height: 1920 },
      outputs: { newWidth: 1080, closest: '9:16', orientation: 'Portrait' },
    },
    {
      title: 'Ultrawide monitor',
      inputs: { ratio: '3440x1440', width: 1720 },
      outputs: { simplified: '43:18', closest: '2.39:1', newHeight: 720 },
    },
  ],
  refusals: [
    { inputs: { ratio: 'wide', width: 100 }, message: '16:9' },
    { inputs: { ratio: '4:3' }, message: 'new width' },
  ],
});
