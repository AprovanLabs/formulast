import { check, defineFormula, degrees, f } from 'formulast';
import { dim, fraction, IN, lengthText, scale, sized, unitsInput, up } from '../_shared/units';

export default defineFormula({
  title: 'Stair dimensions',
  summary: 'Lays out a straight flight of stairs with equal risers, treads, and total run.',
  about:
    'Splits the floor-to-floor height into the fewest equal risers that stay under your maximum. Normally the upper floor serves as the last step, so there is one tread fewer than risers. Tread depth is measured nosing to nosing. Twice the riser plus the tread, Blondel’s rule, lands near 550 to 700 mm on comfortable stairs. The check covers only step size and flight length under the US International Residential Code or England’s Approved Document K for homes. The IRC limits one flight to 151 in of rise, and Approved Document K asks for a change of direction beyond 36 risers in a row. Headroom, width, and handrails are not checked.',
  tags: [
    'stairs',
    'staircase',
    'stair stringer',
    'rise and run',
    'riser',
    'tread',
    'steps',
    'blondel',
    'carpentry',
    'how many steps do i need',
  ],
  equation:
    'risers = ceil(total rise ÷ max riser)\nriser = total rise ÷ risers\ntotal run = treads × tread depth\npitch = atan(riser ÷ tread)\n2R + T = 2 × riser + tread',
  sources: [
    {
      title:
        'International Residential Code 2021, R311.7.3 Vertical rise and R311.7.5 Stair treads and risers',
      url: 'https://codes.iccsafe.org/content/IRC2021P3/chapter-3-building-planning',
    },
    {
      title: 'Approved Document K (2013), Table 1.1 and paragraph 1.17',
      url: 'https://www.gov.uk/government/publications/protection-from-falling-collision-and-impact-approved-document-k',
    },
  ],
  caution:
    'Stair rules vary by place and use. Confirm riser, tread, headroom, and landing limits with your local building authority.',
  inputs: {
    units: unitsInput('mm', 'in'),
    rise: dim('Total rise', 'mm', 'in', 1, 20000, 'Finished floor to finished floor.'),
    maxRiser: sized('Maximum riser', 'mm', 'in', 190, 7.75, 1, 1000),
    tread: sized('Tread depth (going)', 'mm', 'in', 250, 10.5, 1, 2000),
    topTread: f.boolean({
      label: 'Add a tread at the top',
      default: false,
      advanced: true,
      help: 'For stairs whose top step sits level with the upper floor.',
    }),
  },
  outputs: {
    risers: f.integer({ label: 'Number of risers' }),
    riserHeight: f.text({ label: 'Riser height' }),
    treads: f.integer({ label: 'Number of treads' }),
    totalRun: f.text({ label: 'Total run' }),
    stringer: f.text({ label: 'Stringer length along the pitch' }),
    pitch: f.number({ label: 'Pitch', unit: '°', decimals: 1 }),
    comfort: f.text({ label: '2 × riser + tread' }),
    code: f.text({ label: 'Code check' }),
    riserMm: f.number({ label: 'Riser height in mm', unit: 'mm', decimals: 1 }),
    treadMm: f.number({ label: 'Tread depth in mm', unit: 'mm', decimals: 1 }),
    runMm: f.number({ label: 'Total run in mm', unit: 'mm', decimals: 0 }),
  },
  compute: ({ units, rise, maxRiser, tread, topTread }) => {
    const s = scale(units);
    const H = s.small(rise) * 1000;
    const max = s.small(s.pick(maxRiser, 190, 7.75)) * 1000;
    const g = s.small(s.pick(tread, 250, 10.5)) * 1000;
    check(
      H >= 100 && H <= 10000,
      'Enter a total rise between 100 mm and 10 m (4 in to 390 in).',
      'rise',
    );
    check(
      max >= 50 && max <= 400,
      'Enter a maximum riser between 50 and 400 mm (2 to 15 in).',
      'maxRiser',
    );
    check(
      g >= 100 && g <= 1000,
      'Enter a tread depth between 100 and 1,000 mm (4 to 39 in).',
      'tread',
    );
    const risers = up(H / max);
    const r = H / risers;
    const treads = topTread ? risers : risers - 1;
    const run = treads * g;
    const pitch = degrees(Math.atan(r / g));
    const blondel = 2 * r + g;
    const issues: string[] = [];
    const e = 1e-6;
    if (s.us) {
      if (r > 7.75 * 25.4 + e) issues.push('riser over 7¾″');
      if (g < 254 - e) issues.push('tread under 10″');
      if (H > 151 * 25.4 + e) issues.push('flight over 151″ needs a landing');
    } else {
      if (r > 220 + e || r < 150 - e) issues.push('rise outside 150–220 mm');
      if (g > 300 + e || g < 220 - e) issues.push('going outside 220–300 mm');
      if (pitch > 42 + e) issues.push('pitch over 42°');
      if (blondel < 550 - e || blondel > 700 + e) issues.push('2R + G outside 550–700 mm');
      if (risers > 36) issues.push('over 36 risers needs a change of direction');
    }
    const name = s.us ? 'IRC' : 'Approved Document K';
    const short = (mm: number) =>
      s.us ? fraction(mm / 1000 / IN) : `${Math.round(mm * 10) / 10} mm`;
    return {
      risers,
      riserHeight: short(r),
      treads,
      totalRun: lengthText(run / 1000, units),
      stringer: lengthText(Math.hypot(run, treads * r) / 1000, units),
      pitch,
      comfort: short(blondel),
      code: issues.length
        ? `Outside ${name}: ${issues.join(', ')}`
        : `Within ${name} step and flight limits`,
      riserMm: r,
      treadMm: g,
      runMm: run,
    };
  },
  examples: [
    {
      title: 'Floor to floor, 2,700 mm',
      inputs: { rise: 2700 },
      outputs: {
        risers: 15,
        riserMm: 180,
        treads: 14,
        runMm: 3500,
        pitch: 35.7538873,
        comfort: '610 mm',
        code: 'Within Approved Document K step and flight limits',
      },
    },
    {
      title: '9 ft rise in inches',
      inputs: { units: 'imperial', rise: 108, maxRiser: 7.75, tread: 10 },
      outputs: {
        risers: 14,
        treads: 13,
        riserMm: 195.942857,
        totalRun: '10′ 10″',
        code: 'Within IRC step and flight limits',
      },
    },
    {
      title: 'Deck steps',
      inputs: { units: 'imperial', rise: 30, maxRiser: 7.5, tread: 11 },
      outputs: { risers: 4, riserHeight: '7 1/2″', comfort: '26″', totalRun: '2′ 9″' },
    },
    {
      title: 'Too steep',
      inputs: { rise: 2640, maxRiser: 220, tread: 220 },
      outputs: { risers: 12, pitch: 45, code: 'Outside Approved Document K: pitch over 42°' },
    },
    {
      title: 'Flight too tall for the IRC',
      inputs: { units: 'imperial', rise: 180 },
      outputs: { risers: 24, code: 'Outside IRC: flight over 151″ needs a landing' },
    },
    {
      title: 'Tallest flight the IRC allows',
      inputs: { units: 'imperial', rise: 151 },
      outputs: { risers: 20, code: 'Within IRC step and flight limits' },
    },
    {
      title: 'Too many risers in a row',
      inputs: { rise: 7200 },
      outputs: {
        risers: 38,
        code: 'Outside Approved Document K: over 36 risers needs a change of direction',
      },
    },
  ],
  refusals: [{ inputs: { rise: 50 }, message: 'total rise' }],
});
