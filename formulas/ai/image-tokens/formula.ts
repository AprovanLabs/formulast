import { check, defineFormula, f } from 'formulast';
import { up } from '../_shared/evalkit';

const even = (x: number) => {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
};

/** Largest size with the same shape whose padded grid fits both limits. */
function fitGrid(w: number, h: number, edge: number, budget: number, g: number): [number, number] {
  const fits = (a: number, b: number) => {
    const x = Math.ceil(a / g);
    const y = Math.ceil(b / g);
    return x * g <= edge && y * g <= edge && x * y <= budget;
  };
  if (fits(w, h)) return [w, h];
  if (h > w) {
    const [b, a] = fitGrid(h, w, edge, budget, g);
    return [a, b];
  }
  const short = (a: number) => Math.max(1, even(a / (w / h)));
  let lo = 1;
  let hi = w;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid, short(mid))) lo = mid;
    else hi = mid;
  }
  return [lo, short(lo)];
}

const PATCH = ['claudeHigh', 'claude', 'gptPatch', 'custom'];

export default defineFormula({
  title: 'Image tokens',
  summary:
    'Estimates how many input tokens an image costs a vision model and the size it is resized to.',
  about:
    'Vision models shrink large images and then charge by the number of patches or tiles that cover them. The presets follow limits the providers published in 2026; open More options to change them for another model or detail level. Claude searches for the largest size that fits. OpenAI’s patch rule scales the image down once and multiplies the patch count. Its older tile rule charges a base fee plus a fee per 512-pixel tile. Gemini’s tiling formula is approximate, and Gemini 3 and later cap tokens per image through a media resolution setting, which the fixed option covers.',
  tags: [
    'image tokens',
    'vision tokens',
    'image input cost',
    'multimodal',
    'claude vision',
    'gpt vision',
    'gemini vision',
    'patches',
    'how many tokens is an image',
  ],
  equation:
    'patches = ⌈width ÷ p⌉ × ⌈height ÷ p⌉\ntokens = ⌈patches × multiplier⌉\ntiles: tokens = base + tiles × tokens per tile',
  sources: [
    {
      title: 'Claude docs, Vision',
      url: 'https://platform.claude.com/docs/en/build-with-claude/vision',
    },
    {
      title: 'Claude docs, Coordinates and bounding boxes',
      url: 'https://platform.claude.com/docs/en/build-with-claude/vision-coordinates',
    },
    {
      title: 'OpenAI API docs, Images and vision',
      url: 'https://developers.openai.com/api/docs/guides/images-vision',
    },
    {
      title: 'Gemini API, Image understanding',
      url: 'https://aistudio.google.com/docs/image-understanding',
    },
    {
      title: 'Gemini API, Media resolution',
      url: 'https://aistudio.google.com/docs/media-resolution',
    },
  ],
  inputs: {
    width: f.integer({ label: 'Width', unit: 'px', min: 1, max: 100000 }),
    height: f.integer({ label: 'Height', unit: 'px', min: 1, max: 100000 }),
    rule: f.choice({
      label: 'Rule',
      default: 'claudeHigh',
      options: {
        claudeHigh: 'Claude, high resolution (4.7 and later)',
        claude: 'Claude, standard resolution',
        gptPatch: 'GPT-5.4 to 5.6, high detail (patches)',
        gptTile: 'GPT-4o and GPT-4.1, high detail (tiles)',
        gemini: 'Gemini tiling (approximate)',
        fixed: 'Fixed tokens per image',
        custom: 'Custom patch grid',
      },
    }),
    flat: f.integer({
      label: 'Tokens per image',
      unit: 'tokens',
      min: 0,
      max: 1e7,
      default: 1120,
      when: { rule: 'fixed' },
      help: 'Gemini 3 and 4 allow up to 280, 560, 1120, or 2240 by media resolution.',
    }),
    patch: f.integer({
      label: 'Patch size',
      unit: 'px',
      min: 4,
      max: 2048,
      default: 28,
      advanced: true,
      when: { rule: PATCH },
      follows: { rule: { gptPatch: { default: 32 }, custom: { default: 16 } } },
    }),
    edge: f.integer({
      label: 'Longest side allowed',
      unit: 'px',
      min: 64,
      max: 100000,
      default: 2576,
      advanced: true,
      when: { rule: PATCH },
      follows: {
        rule: { claude: { default: 1568 }, gptPatch: { default: 2048 }, custom: { default: 2048 } },
      },
    }),
    budget: f.integer({
      label: 'Patch budget',
      min: 16,
      max: 1e7,
      default: 4784,
      advanced: true,
      when: { rule: PATCH },
      follows: {
        rule: { claude: { default: 1568 }, gptPatch: { default: 2500 }, custom: { default: 4096 } },
      },
    }),
    multiplier: f.number({
      label: 'Tokens per patch',
      min: 0.01,
      max: 100,
      step: 0.1,
      default: 1,
      advanced: true,
      when: { rule: PATCH },
      follows: { rule: { gptPatch: { default: 1.2 } } },
    }),
    base: f.integer({
      label: 'Base tokens',
      min: 0,
      max: 1e6,
      default: 85,
      advanced: true,
      when: { rule: 'gptTile' },
      help: '70 for GPT-5.1, 2833 for GPT-4o mini.',
    }),
    perTile: f.integer({
      label: 'Tokens per tile',
      min: 0,
      max: 1e6,
      default: 170,
      advanced: true,
      when: { rule: ['gptTile', 'gemini'] },
      follows: { rule: { gemini: { default: 258 } } },
      help: '140 for GPT-5.1, 5667 for GPT-4o mini, 258 for Gemini.',
    }),
    images: f.integer({ label: 'Number of images', min: 1, max: 1e9, default: 1 }),
    price: f.optional(f.money({ label: 'Price per million input tokens', min: 0, max: 10000 })),
  },
  outputs: {
    tokens: f.integer({ label: 'Tokens per image', unit: 'tokens' }),
    size: f.optional(f.text({ label: 'Size the model sees' })),
    grid: f.optional(f.text({ label: 'Grid' })),
    cells: f.optional(f.integer({ label: 'Patches or tiles' })),
    total: f.integer({ label: 'Tokens for all images', unit: 'tokens' }),
    cost: f.optional(f.money({ label: 'Cost for all images', decimals: 4 })),
  },
  compute: (i) => {
    let w = i.width;
    let h = i.height;
    let across = 0;
    let down = 0;
    let tokens = 0;
    let sized = true;
    if (i.rule === 'fixed') {
      tokens = i.flat;
      sized = false;
    } else if (i.rule === 'gemini') {
      sized = false;
      across = down = 1;
      if (w > 384 || h > 384) {
        const crop = Math.max(1, Math.floor(Math.min(w, h) / 1.5));
        across = Math.ceil(w / crop);
        down = Math.ceil(h / crop);
      }
      tokens = across * down * i.perTile;
    } else if (i.rule === 'gptTile') {
      const long = Math.max(w, h);
      if (long > 2048) {
        w = Math.max(1, Math.floor((w * 2048) / long));
        h = Math.max(1, Math.floor((h * 2048) / long));
      }
      const short = Math.min(w, h);
      if (short > 768) {
        w = Math.floor((w * 768) / short);
        h = Math.floor((h * 768) / short);
      }
      across = Math.ceil(w / 512);
      down = Math.ceil(h / 512);
      tokens = i.base + across * down * i.perTile;
    } else {
      const g = i.patch;
      check(i.edge >= g, 'The longest side must be at least one patch.', 'edge');
      if (i.rule === 'gptPatch') {
        const long = Math.max(w, h);
        if (long > i.edge) {
          w = Math.max(1, Math.round((w * i.edge) / long));
          h = Math.max(1, Math.round((h * i.edge) / long));
        }
        if (Math.ceil(w / g) * Math.ceil(h / g) > i.budget) {
          const s = Math.sqrt((g * g * i.budget) / (w * h));
          const a = (w * s) / g;
          const b = (h * s) / g;
          check(a >= 1 && b >= 1, 'This image is too elongated for the patch rule.', 'width');
          const adj = s * Math.min(Math.floor(a) / a, Math.floor(b) / b);
          w = Math.max(1, Math.floor(w * adj));
          h = Math.max(1, Math.floor(h * adj));
        }
      } else [w, h] = fitGrid(w, h, i.edge, i.budget, g);
      across = Math.ceil(w / g);
      down = Math.ceil(h / g);
      tokens = up(across * down * i.multiplier);
    }
    const total = tokens * i.images;
    return {
      tokens,
      size: sized ? `${w} × ${h} px` : null,
      grid: across ? `${across} × ${down}` : null,
      cells: across ? across * down : null,
      total,
      cost: i.price === null ? null : (total * i.price) / 1e6,
    };
  },
  examples: [
    {
      title: '4K screenshot on Claude',
      inputs: { width: 3840, height: 2160, images: 1000, price: 4 },
      outputs: { tokens: 4784, size: '2576 × 1449 px', cost: 19.136 },
    },
    {
      title: '1080p on standard Claude',
      inputs: { width: 1920, height: 1080, rule: 'claude' },
      outputs: { tokens: 1560, size: '1456 × 819 px', grid: '52 × 30' },
    },
    {
      title: 'Scanned A4 page on standard Claude',
      inputs: { width: 1075, height: 1520, rule: 'claude' },
      outputs: { size: '924 × 1307 px', cells: 1551 },
    },
    {
      title: 'Square image on GPT patches',
      inputs: { width: 1024, height: 1024, rule: 'gptPatch' },
      outputs: { tokens: 1229, cells: 1024 },
    },
    {
      title: 'Large square shrunk to the patch budget',
      inputs: { width: 2048, height: 2048, rule: 'gptPatch' },
      outputs: { tokens: 3000, size: '1600 × 1600 px' },
    },
    {
      title: 'Wide image with a longer side limit',
      inputs: { width: 4096, height: 512, rule: 'gptPatch', edge: 65535 },
      outputs: { tokens: 2458, cells: 2048 },
    },
    {
      title: 'GPT-4o tiles',
      inputs: { width: 2048, height: 4096, rule: 'gptTile' },
      outputs: { tokens: 1105, size: '768 × 1536 px', cells: 6 },
    },
    {
      title: 'Gemini tiling',
      inputs: { width: 960, height: 540, rule: 'gemini' },
      outputs: { tokens: 1548, grid: '3 × 2' },
    },
    {
      title: 'Fixed allowance',
      inputs: { width: 1920, height: 1080, rule: 'fixed', flat: 280, images: 10 },
      outputs: { tokens: 280, total: 2800 },
    },
    {
      title: 'Vision transformer with 16-pixel patches',
      inputs: { width: 224, height: 224, rule: 'custom' },
      outputs: { tokens: 196 },
    },
  ],
});
