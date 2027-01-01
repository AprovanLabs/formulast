import { check, defineFormula, f } from 'formulast';
import { circleArea, filamentDiameter } from '../_shared/common';

const flow = (label: string, help?: string) => f.number({ label, unit: 'mm³/s', help });
const speed = (label: string, help?: string) => f.number({ label, unit: 'mm/s', help });

export default defineFormula({
  title: '3D print flow limit',
  summary: 'Finds the volumetric flow of a 3D print and the top speed the hotend can sustain.',
  about:
    'A hotend can melt only so much plastic each second. Wider lines and taller layers use more of that budget, so the printer has to slow down. Find the limit for your hotend and filament with a flow test or from the maker. Prusa suggests roughly 8–12 mm³/s for a standard all-metal hotend and 25–40 mm³/s for high-flow designs, with less for PETG and far less for TPU. By default the line is modeled as a rectangle with rounded ends, as in Slic3r and PrusaSlicer. The plain rectangle gives a slightly higher, more cautious flow. Acceleration and cooling can hold real speeds below this limit.',
  tags: [
    'max volumetric speed',
    'volumetric flow',
    '3d printing',
    'hotend',
    'print speed',
    'flow rate',
    'slicer',
    'how fast can i 3d print',
  ],
  equation:
    'area = (width − height) × height + π × (height ÷ 2)²\nflow = area × flow multiplier × speed\ntop speed = flow limit ÷ (area × flow multiplier)\nfilament feed = flow ÷ (π × (filament diameter ÷ 2)²)',
  sources: [
    {
      title: 'Prusa Knowledge Base, Max volumetric speed',
      url: 'https://help.prusa3d.com/article/max-volumetric-speed_127176',
    },
    { title: 'Slic3r Manual, Flow Math', url: 'https://manual.slic3r.org/advanced/flow-math' },
  ],
  inputs: {
    limit: f.number({
      label: 'Hotend flow limit',
      unit: 'mm³/s',
      min: 0.5,
      max: 1000,
      help: 'The most your hotend melts reliably with this filament.',
    }),
    width: f.number({
      label: 'Line width',
      unit: 'mm',
      min: 0.1,
      max: 10,
      default: 0.45,
      help: 'Usually a little wider than the nozzle, such as 0.45 mm for a 0.4 mm nozzle.',
    }),
    height: f.number({ label: 'Layer height', unit: 'mm', min: 0.02, max: 5, default: 0.2 }),
    target: f.optional(
      f.number({
        label: 'Planned print speed',
        unit: 'mm/s',
        min: 1,
        max: 5000,
        help: 'Optional. Checks this speed against the limit.',
      }),
    ),
    shape: f.choice({
      label: 'Line cross-section',
      default: 'rounded',
      advanced: true,
      options: { rounded: 'Rounded ends', rectangle: 'Plain rectangle' },
    }),
    multiplier: f.number({
      label: 'Flow multiplier',
      min: 0.5,
      max: 2,
      default: 1,
      advanced: true,
      help: 'The extrusion multiplier or flow ratio in your slicer. Enter 0.95 for 95%.',
    }),
    diameter: filamentDiameter(true),
  },
  outputs: {
    top: speed('Top speed', 'The speed at which flow reaches the limit.'),
    needed: f.optional(flow('Flow at planned speed')),
    usage: f.optional(f.percent({ label: 'Share of limit used', decimals: 0 })),
    verdict: f.optional(f.text({ label: 'Result' })),
    capped: f.optional(speed('Speed after limiting')),
    area: f.number({ label: 'Cross-section area', unit: 'mm²', decimals: 4 }),
    feed: speed('Filament feed at the limit', 'How fast filament enters the extruder.'),
    hourly: f.number({
      label: 'Volume per hour at the limit',
      unit: 'cm³/h',
      help: 'Assumes nonstop extrusion.',
    }),
  },
  compute: (i) => {
    check(
      i.shape === 'rectangle' || i.width >= i.height,
      'Line width should be at least the layer height. Widen the line or lower the layer.',
      'width',
    );
    const area =
      i.shape === 'rectangle'
        ? i.width * i.height
        : (i.width - i.height) * i.height + circleArea(i.height);
    const perMm = area * i.multiplier;
    const top = i.limit / perMm;
    const needed = i.target === null ? null : perMm * i.target;
    const over = needed !== null && needed > i.limit * (1 + 1e-9);
    return {
      top,
      needed,
      usage: needed === null ? null : (needed / i.limit) * 100,
      verdict:
        needed === null
          ? null
          : over
            ? 'Over the limit. Slow down or use thinner lines.'
            : 'Within the limit',
      capped: i.target === null ? null : Math.min(i.target, top),
      area,
      feed: i.limit / circleArea(i.diameter),
      hourly: i.limit * 3.6,
    };
  },
  examples: [
    {
      title: '0.4 mm nozzle at 150 mm/s',
      inputs: { limit: 15, target: 150 },
      outputs: { top: 184.239136, needed: 12.212389, area: 0.081416, capped: 150, hourly: 54 },
      tolerance: 0.00001,
    },
    {
      title: 'Too fast for the same hotend',
      inputs: { limit: 15, target: 250 },
      outputs: { needed: 20.353982, usage: 135.693211, capped: 184.239136 },
      tolerance: 0.00001,
    },
    {
      title: '0.8 mm nozzle on a standard hotend',
      inputs: { limit: 12, width: 0.9, height: 0.4 },
      outputs: { top: 36.847827, feed: 4.98902, needed: null },
      tolerance: 0.00001,
    },
    {
      title: 'Plain rectangle estimate',
      inputs: { limit: 10, width: 0.5, height: 0.25, target: 100, shape: 'rectangle' },
      outputs: { top: 80, needed: 12.5, usage: 125 },
    },
    {
      title: '2.85 mm filament with 95% flow',
      inputs: {
        limit: 24,
        width: 0.65,
        height: 0.3,
        target: 120,
        multiplier: 0.95,
        diameter: 2.85,
      },
      outputs: { top: 143.797352, needed: 20.028185, feed: 3.762111 },
      tolerance: 0.00001,
    },
  ],
  refusals: [
    { inputs: { limit: 15, width: 0.2, height: 0.3 }, message: 'at least the layer height' },
  ],
});
