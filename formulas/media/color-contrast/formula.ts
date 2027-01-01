import { defineFormula, f, refuse } from 'formulast';

function parse(text: string, field: string) {
  let h = text.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(h)) h = h.replace(/./g, '$&$&');
  if (!/^[0-9a-f]{6}$/.test(h)) refuse('Enter a hex color such as #1a2b3c.', field);
  return h;
}

function luminance(h: string) {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export default defineFormula({
  title: 'Color contrast ratio',
  summary: 'Checks whether text and background colors meet accessibility contrast levels.',
  about:
    'The Web Content Accessibility Guidelines compare the relative luminance of two colors on a scale from 1:1 to 21:1. Body text needs 4.5:1 for level AA and 7:1 for AAA. Large text, at least 24 px or 18.66 px bold, needs 3:1 and 4.5:1. Pass or fail uses the unrounded ratio.',
  tags: ['wcag', 'accessibility', 'a11y', 'contrast checker', 'color', 'design'],
  equation: 'contrast = (L lighter + 0.05) ÷ (L darker + 0.05)',
  sources: [
    {
      title: 'W3C, Understanding Success Criterion 1.4.3: Contrast (Minimum)',
      url: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
    },
  ],
  inputs: {
    foreground: f.text({ label: 'Text color', maxLength: 16 }),
    background: f.text({ label: 'Background color', maxLength: 16, default: '#ffffff' }),
  },
  outputs: {
    ratio: f.number({ label: 'Contrast ratio', decimals: 2 }),
    aa: f.boolean({ label: 'AA, normal text' }),
    aaLarge: f.boolean({ label: 'AA, large text' }),
    aaa: f.boolean({ label: 'AAA, normal text' }),
    aaaLarge: f.boolean({ label: 'AAA, large text' }),
    text: f.text({ label: 'Text' }),
    surface: f.text({ label: 'Background' }),
  },
  compute: ({ foreground, background }) => {
    const a = parse(foreground, 'foreground');
    const b = parse(background, 'background');
    const [la, lb] = [luminance(a), luminance(b)];
    const ratio = (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    return {
      ratio,
      aa: ratio >= 4.5,
      aaLarge: ratio >= 3,
      aaa: ratio >= 7,
      aaaLarge: ratio >= 4.5,
      text: `#${a}`,
      surface: `#${b}`,
    };
  },
  examples: [
    {
      title: 'Gray on white',
      inputs: { foreground: '#767676' },
      outputs: { ratio: 4.54, aa: true, aaa: false },
      tolerance: 0.005,
    },
    { title: 'Black on white', inputs: { foreground: '#000' }, outputs: { ratio: 21, aaa: true } },
    {
      title: 'Too faint',
      inputs: { foreground: '#777777' },
      outputs: { ratio: 4.48, aa: false, aaLarge: true },
      tolerance: 0.005,
    },
  ],
  refusals: [{ inputs: { foreground: 'teal' }, message: 'hex color' }],
});
