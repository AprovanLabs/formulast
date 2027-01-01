import { check, defineFormula, f } from 'formulast';
import { duration, need } from '../_shared/flight';

const count = (x: number) => Math.ceil(x - 1e-9);

export default defineFormula({
  title: 'Drone mapping plan',
  summary:
    'Works out ground resolution, flight line spacing, and photo count for an aerial survey.',
  about:
    'Plan a photogrammetry flight over a rectangle. Ground sample distance is the patch of ground one pixel covers. Give a height to find it, or a target resolution to find the height. Use the lens’s real focal length, since the 35 mm equivalent gives a wrong answer. Lines run along the length with the wide side of the image across them, and photos span each line from edge to edge. Flight time leaves out turns and transit, and flat ground is assumed.',
  tags: [
    'gsd',
    'ground sample distance',
    'photogrammetry',
    'orthomosaic',
    'drone survey',
    'image overlap',
    'flight planning',
    'how high should i fly to map',
  ],
  equation:
    'GSD = sensor width × height ÷ (focal length × image width in pixels)\nline spacing = footprint width × (1 − side overlap)\nphoto spacing = footprint height × (1 − front overlap)\nlines = ⌈site width ÷ line spacing⌉\nphotos per line = ⌈site length ÷ photo spacing⌉ + 1',
  sources: [
    {
      title: 'Pix4D, computing the flight height for a given GSD',
      url: 'https://support.pix4d.com/hc/en-us/articles/202557469',
    },
  ],
  caution: 'Check local height limits and airspace rules before flying the plan.',
  inputs: {
    by: f.choice({
      label: 'Set',
      default: 'height',
      options: { height: 'Flight height', gsd: 'Target resolution' },
    }),
    height: f.optional(
      f.number({
        label: 'Height above ground',
        unit: 'm',
        min: 5,
        max: 5000,
        when: { by: 'height' },
      }),
    ),
    target: f.optional(
      f.number({
        label: 'Target ground sample distance',
        unit: 'cm/px',
        min: 0.1,
        max: 200,
        when: { by: 'gsd' },
      }),
    ),
    length: f.number({ label: 'Site length', unit: 'm', min: 10, max: 50000 }),
    width: f.number({ label: 'Site width', unit: 'm', min: 10, max: 50000 }),
    sensor: f.number({ label: 'Sensor width', unit: 'mm', min: 2, max: 60, default: 13.2 }),
    focal: f.number({ label: 'Real focal length', unit: 'mm', min: 1, max: 300, default: 8.8 }),
    pixelsX: f.integer({ label: 'Image width', unit: 'px', min: 320, max: 30000, default: 5472 }),
    pixelsY: f.integer({ label: 'Image height', unit: 'px', min: 240, max: 30000, default: 3648 }),
    front: f.percent({ label: 'Front overlap', min: 0, max: 95, default: 80 }),
    side: f.percent({ label: 'Side overlap', min: 0, max: 95, default: 70 }),
    speed: f.number({ label: 'Flight speed', unit: 'm/s', min: 0.5, max: 100, default: 8 }),
  },
  outputs: {
    gsd: f.number({ label: 'Ground sample distance', unit: 'cm/px', decimals: 2 }),
    flyAt: f.number({ label: 'Height above ground', unit: 'm', decimals: 1 }),
    photos: f.integer({ label: 'Photos' }),
    lines: f.integer({ label: 'Flight lines' }),
    perLine: f.integer({ label: 'Photos per line' }),
    lineSpacing: f.number({ label: 'Line spacing', unit: 'm', decimals: 1 }),
    photoSpacing: f.number({ label: 'Distance between photos', unit: 'm', decimals: 1 }),
    interval: f.number({ label: 'Time between photos', unit: 's', decimals: 2 }),
    footprintX: f.number({ label: 'Footprint width', unit: 'm', decimals: 1 }),
    footprintY: f.number({ label: 'Footprint height', unit: 'm', decimals: 1 }),
    area: f.number({ label: 'Site area', unit: 'ha', decimals: 2 }),
    time: f.text({ label: 'Time on flight lines' }),
  },
  headline: { by: { gsd: 'flyAt' } },
  compute: (i) => {
    const perMeter = (i.sensor / (i.focal * i.pixelsX)) * 100;
    const flyAt =
      i.by === 'height'
        ? need(i.height, 'height', 'the flight height')
        : need(i.target, 'target', 'the target resolution') / perMeter;
    check(
      flyAt >= 1 && flyAt <= 20000,
      'That resolution needs an impractical height for this camera.',
      'target',
    );
    const gsd = perMeter * flyAt;
    const footprintX = (gsd * i.pixelsX) / 100;
    const footprintY = (gsd * i.pixelsY) / 100;
    const lineSpacing = footprintX * (1 - i.side / 100);
    const photoSpacing = footprintY * (1 - i.front / 100);
    const lines = count(i.width / lineSpacing);
    const perLine = count(i.length / photoSpacing) + 1;
    return {
      gsd,
      flyAt,
      photos: lines * perLine,
      lines,
      perLine,
      lineSpacing,
      photoSpacing,
      interval: photoSpacing / i.speed,
      footprintX,
      footprintY,
      area: (i.length * i.width) / 10000,
      time: duration((lines * i.length) / i.speed / 60),
    };
  },
  examples: [
    {
      title: 'Field survey at 100 m',
      inputs: { height: 100, length: 600, width: 400 },
      outputs: {
        gsd: 2.741228,
        footprintX: 150,
        footprintY: 100,
        lineSpacing: 45,
        photoSpacing: 20,
        lines: 9,
        perLine: 31,
        photos: 279,
        interval: 2.5,
        area: 24,
        time: '11 min',
      },
    },
    {
      title: 'Pix4D example for 5 cm per pixel',
      inputs: {
        by: 'gsd',
        target: 5,
        sensor: 6.17,
        focal: 5,
        pixelsX: 4000,
        pixelsY: 3000,
        length: 300,
        width: 200,
        front: 80,
        side: 50,
      },
      outputs: { flyAt: 162.07, footprintX: 200, lines: 2, perLine: 11 },
      tolerance: 0.01,
    },
  ],
});
