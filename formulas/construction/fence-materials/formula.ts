import { check, defineFormula, f } from 'formulast';
import { dim, lengthText, scale, sized, unitsInput, up, waste } from '../_shared/units';

export default defineFormula({
  title: 'Fence materials',
  summary: 'Counts posts, panels or pickets, and rails for a fence.',
  about:
    'Divides the fence into equal sections no longer than your maximum post spacing. An open run needs one more post than it has sections, while a closed loop needs the same number. Each gate takes the place of one section. For a picket fence, pickets are counted across the full fenced length; for a panel fence, use the panel count and set rails to zero.',
  tags: [
    'fence',
    'fencing',
    'fence posts',
    'pickets',
    'fence panels',
    'rails',
    'yard',
    'garden fence',
    'how many fence posts do i need',
  ],
  equation:
    'sections = ceil(length ÷ max spacing)\nposts = sections + 1 (open) or sections (closed)\npickets = ceil(fenced length ÷ (picket width + gap) × (1 + waste))',
  inputs: {
    units: unitsInput('m, mm', 'ft, in'),
    length: dim('Total fence length', 'm', 'ft', 0.5, 100000, 'Include gates.'),
    spacing: sized('Maximum post spacing', 'm', 'ft', 1.8, 8, 0.3, 100),
    closed: f.boolean({ label: 'Closed loop', default: false }),
    gates: f.integer({ label: 'Gates', min: 0, max: 100, default: 0 }),
    rails: f.integer({ label: 'Rails per section', min: 0, max: 20, default: 3 }),
    picket: sized('Picket width', 'mm', 'in', 100, 5.5, 0.5, 2000),
    gap: sized('Gap between pickets', 'mm', 'in', 25, 0, 0, 2000),
    extra: waste(5, 'Extra pickets for splits and bad boards.'),
  },
  outputs: {
    posts: f.integer({ label: 'Posts' }),
    sections: f.integer({ label: 'Fenced sections or panels' }),
    actual: f.text({ label: 'Post spacing' }),
    railCount: f.integer({ label: 'Rails' }),
    pickets: f.integer({ label: 'Pickets' }),
    perSection: f.integer({ label: 'Pickets per section' }),
    spacingM: f.number({ label: 'Post spacing in meters', unit: 'm', decimals: 3 }),
  },
  compute: (i) => {
    const s = scale(i.units);
    const L = s.long(i.length);
    const n = up(L / s.long(s.pick(i.spacing, 1.8, 8)));
    check(i.gates < n, 'There must be fewer gates than fence sections.', 'gates');
    const bay = L / n;
    const sections = n - i.gates;
    const pitch = s.small(s.pick(i.picket, 100, 5.5) + s.pick(i.gap, 25, 0));
    return {
      posts: i.closed ? n : n + 1,
      sections,
      actual: lengthText(bay, i.units),
      railCount: sections * i.rails,
      pickets: up(((sections * bay) / pitch) * (1 + i.extra / 100)),
      perSection: up(bay / pitch),
      spacingM: bay,
    };
  },
  examples: [
    {
      title: '18 m garden fence',
      inputs: { length: 18 },
      outputs: { posts: 11, sections: 10, railCount: 30, perSection: 15, pickets: 152 },
    },
    {
      title: '100 ft privacy fence',
      inputs: { units: 'imperial', length: 100, extra: 0 },
      outputs: { posts: 14, sections: 13, actual: '7′ 8 5/16″', pickets: 219 },
    },
    {
      title: 'Closed yard with one gate',
      inputs: { units: 'imperial', length: 160, closed: true, gates: 1, rails: 2 },
      outputs: { posts: 20, sections: 19, railCount: 38, spacingM: 2.4384 },
    },
  ],
  refusals: [{ inputs: { length: 3, gates: 2 }, message: 'fewer gates' }],
});
