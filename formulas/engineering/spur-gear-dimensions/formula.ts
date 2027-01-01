import { defineFormula, f, radians } from 'formulast';
import { maybe, num, out } from '../_shared/fields';

const full = (label: string, help?: string) =>
  out(label, 'mm', { decimals: 3, help, follows: { system: { dp: { unit: 'in', decimals: 4 } } } });

export default defineFormula({
  title: 'Spur gear dimensions',
  summary:
    'Works out pitch, outside, and root diameters and the center distance of a spur gear pair.',
  about:
    'Standard full-depth involute spur gears with no profile shift. The addendum is one module and the dedendum 1.25 modules, as in the ISO 53 basic rack. Gears given by diametral pitch use the same proportions. Contact ratio assumes the teeth are not undercut; below about 17 teeth at 20° a generated gear is undercut, and the true ratio is lower. The two gears must share module and pressure angle.',
  tags: [
    'spur gear',
    'gear module',
    'diametral pitch',
    'pitch diameter',
    'center distance',
    'outside diameter',
    'contact ratio',
    'gear ratio',
    'machine design',
    'how far apart are two gears',
  ],
  equation:
    'm = 25.4 ÷ DP\nd = m × z, da = d + 2m, df = d − 2.5m, db = d cos α\na = m(z₁ + z₂) ÷ 2\np = πm, s = πm ÷ 2\nεα = (√(ra₁² − rb₁²) + √(ra₂² − rb₂²) − a sin α) ÷ (πm cos α)\nundercut limit z = 2 ÷ sin²α',
  sources: [
    {
      title: 'KHK Gears, Calculation of gear dimensions',
      url: 'https://khkgears.net/new/gear_knowledge/gear_technical_reference/calculation_gear_dimensions.html',
    },
    { title: 'ISO 53, Cylindrical gears: standard basic rack tooth profile' },
  ],
  inputs: {
    system: f.choice({
      label: 'Tooth size given as',
      options: { module: 'Module (mm)', dp: 'Diametral pitch (teeth per inch)' },
      default: 'module',
    }),
    size: num('Module', 'mm', 0.05, 100, {
      follows: {
        system: { dp: { label: 'Diametral pitch', unit: 'teeth/in', min: 0.25, max: 500 } },
      },
    }),
    pinion: f.integer({ label: 'Teeth on gear 1', min: 6, max: 1000 }),
    gear: f.integer({ label: 'Teeth on gear 2', min: 6, max: 1000 }),
    angle: num('Pressure angle', '°', 10, 35, { default: 20, step: 0.5 }),
  },
  outputs: {
    center: full('Center distance'),
    pitch1: full('Gear 1 pitch diameter'),
    outside1: full('Gear 1 outside diameter'),
    root1: full('Gear 1 root diameter'),
    pitch2: full('Gear 2 pitch diameter'),
    outside2: full('Gear 2 outside diameter'),
    root2: full('Gear 2 root diameter'),
    base1: full('Gear 1 base diameter'),
    base2: full('Gear 2 base diameter'),
    circular: full('Circular pitch'),
    thickness: full('Tooth thickness on pitch circle'),
    depth: full('Whole tooth depth'),
    ratio: out('Gear ratio z₂/z₁', '', { decimals: 3 }),
    contact: maybe('Contact ratio', '', { decimals: 2 }),
    warning: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ system, size, pinion, gear, angle }) => {
    const m = system === 'dp' ? 1 / size : size;
    const a = radians(angle);
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    const center = (m * (pinion + gear)) / 2;
    const reach = (z: number) => Math.sqrt(((m * z) / 2 + m) ** 2 - ((m * z * cos) / 2) ** 2);
    const [g1, g2] = [reach(pinion), reach(gear)];
    const span = center * sin;
    const limit = 2 / sin ** 2;
    const notes: string[] = [];
    if (Math.min(pinion, gear) < limit)
      notes.push(
        `Below ${Math.ceil(limit)} teeth a rack-cut gear is undercut at this pressure angle.`,
      );
    if (g1 > span || g2 > span)
      notes.push('The tooth tips reach past the interference point, so no contact ratio is given.');
    return {
      center,
      pitch1: m * pinion,
      outside1: m * (pinion + 2),
      root1: m * (pinion - 2.5),
      pitch2: m * gear,
      outside2: m * (gear + 2),
      root2: m * (gear - 2.5),
      base1: m * pinion * cos,
      base2: m * gear * cos,
      circular: Math.PI * m,
      thickness: (Math.PI * m) / 2,
      depth: 2.25 * m,
      ratio: gear / pinion,
      contact: g1 > span || g2 > span ? null : (g1 + g2 - span) / (Math.PI * m * cos),
      warning: notes.length ? notes.join(' ') : null,
    };
  },
  examples: [
    {
      title: 'Module 3, 20 and 40 teeth',
      inputs: { size: 3, pinion: 20, gear: 40 },
      outputs: {
        center: 90,
        pitch1: 60,
        outside1: 66,
        root1: 52.5,
        outside2: 126,
        contact: 1.63518596,
      },
    },
    {
      title: 'KHK example: module 3, 12 and 24 teeth',
      inputs: { size: 3, pinion: 12, gear: 24 },
      outputs: { center: 54, pitch1: 36, base1: 33.829, outside2: 78, root2: 64.5 },
      tolerance: 0.001,
    },
    {
      title: '10 diametral pitch, 24 and 60 teeth',
      inputs: { system: 'dp', size: 10, pinion: 24, gear: 60 },
      outputs: { center: 4.2, outside1: 2.6, root2: 5.75, ratio: 2.5, contact: 1.69330873 },
    },
  ],
});
