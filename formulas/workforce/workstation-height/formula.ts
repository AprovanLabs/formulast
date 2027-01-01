import { defineFormula, f, radians } from 'formulast';

const RATIO = { knee: 0.241, elbow: 0.141, eye: 0.459, standElbow: 0.629, standEye: 0.934 };
const out = (label: string, help?: string) =>
  f.number({
    label,
    help,
    unit: 'cm',
    decimals: 0,
    follows: { units: { us: { unit: 'in', decimals: 1 } } },
  });

export default defineFormula({
  title: 'Workstation height',
  summary:
    'Estimates chair, desk, and monitor heights for a computer workstation from a person’s height.',
  about:
    'Body proportions come from average ratios in the US Army’s ANSUR II survey, weighting men and women equally. The seat is set at the height of the back of the knee and the work surface at elbow height, so forearms rest level. Following OSHA guidance, the top of the screen sits at eye level and its center about 15 to 20 degrees below. Heights are from the floor and include shoes. With a fixed desk that is too high, the seat goes up and a footrest fills the gap. People of the same height differ in leg and torso length by several centimeters, so treat these as a starting point and adjust by feel. Bifocal wearers often prefer the screen lower.',
  tags: [
    'desk height',
    'chair height',
    'monitor height',
    'standing desk',
    'ergonomics',
    'office setup',
    'how high should my desk be',
  ],
  equation:
    'seat = 0.241 × height + shoes\nseated desk = seat + 0.141 × height\nseated eye = seat + 0.459 × height\nstanding desk = 0.629 × height + shoes\nstanding eye = 0.934 × height + shoes\nscreen center = eye − viewing distance × tan 17.5°',
  sources: [
    {
      title: 'Gordon et al., 2012 Anthropometric Survey of U.S. Army Personnel (ANSUR II)',
      url: 'https://www.openlab.psu.edu/ansur2/',
    },
    {
      title: 'OSHA, Computer Workstations eTool',
      url: 'https://www.osha.gov/etools/computer-workstations',
    },
  ],
  caution:
    'Starting points based on averages. Pain or discomfort that persists calls for an individual ergonomic assessment or medical advice.',
  headline: { posture: { standing: 'standDesk' } },
  inputs: {
    units: f.choice({ label: 'Units', options: { metric: 'Metric', us: 'US' }, default: 'metric' }),
    height: f.number({
      label: 'Body height',
      unit: 'cm',
      min: 120,
      max: 220,
      follows: { units: { us: { unit: 'in', min: 48, max: 86 } } },
    }),
    posture: f.choice({
      label: 'Posture',
      options: { seated: 'Seated', standing: 'Standing' },
      default: 'seated',
    }),
    shoes: f.number({
      label: 'Shoe sole thickness',
      unit: 'cm',
      min: 0,
      max: 15,
      default: 2.5,
      follows: { units: { us: { unit: 'in', max: 6, default: 1 } } },
    }),
    distance: f.number({
      label: 'Viewing distance',
      help: 'OSHA suggests 50 to 100 cm (20 to 40 in).',
      unit: 'cm',
      min: 30,
      max: 150,
      default: 60,
      follows: { units: { us: { unit: 'in', min: 12, max: 60, default: 24 } } },
    }),
    fixedDesk: f.optional(
      f.number({
        label: 'Height of a fixed desk',
        help: 'If your desk can’t be adjusted.',
        unit: 'cm',
        min: 50,
        max: 100,
        follows: { units: { us: { unit: 'in', min: 20, max: 40 } } },
        when: { posture: 'seated' },
      }),
    ),
  },
  outputs: {
    desk: f.optional(out('Desk height')),
    standDesk: f.optional(out('Standing desk height')),
    seat: f.optional(out('Seat height')),
    top: out('Top of screen'),
    center: out('Center of screen'),
    above: out('Top of screen above desk'),
    footrest: f.optional(out('Footrest height')),
    riser: f.optional(out('Raise the desk by', 'The fixed desk is below elbow height.')),
  },
  compute: ({ height, posture, shoes, distance, fixedDesk }) => {
    const drop = distance * Math.tan(radians(17.5));
    if (posture === 'standing') {
      const desk = RATIO.standElbow * height + shoes;
      const top = RATIO.standEye * height + shoes;
      return {
        desk: null,
        standDesk: desk,
        seat: null,
        top,
        center: top - drop,
        above: top - desk,
        footrest: null,
        riser: null,
      };
    }
    const natural = RATIO.knee * height + shoes;
    const arm = RATIO.elbow * height;
    const ideal = natural + arm;
    const desk = fixedDesk ?? ideal;
    const raise = Math.max(0, desk - ideal);
    const seat = natural + raise;
    const top = seat + RATIO.eye * height;
    return {
      desk,
      standDesk: null,
      seat,
      top,
      center: top - drop,
      above: top - desk,
      footrest: raise > 0 ? raise : null,
      riser: desk < ideal ? ideal - desk : null,
    };
  },
  examples: [
    {
      title: 'Seated at 175 cm',
      inputs: { height: 175 },
      outputs: { desk: 69.35, seat: 44.675, top: 125, center: 106.082072, above: 55.65 },
    },
    {
      title: 'Standing at 70 inches',
      inputs: { units: 'us', height: 70, posture: 'standing' },
      outputs: { standDesk: 45.03, top: 66.38, desk: null },
    },
    {
      title: 'Fixed desk that is too high',
      inputs: { height: 160, fixedDesk: 75 },
      // natural seat 41.06, ideal desk 63.62
      outputs: { seat: 52.44, footrest: 11.38, top: 125.88 },
    },
  ],
});
