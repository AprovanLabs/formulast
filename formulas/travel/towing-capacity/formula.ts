import { check, defineFormula, f } from 'formulast';

const w = { unit: 'lb', follows: { units: { kg: { unit: 'kg' } } } };
const rating = (label: string, help?: string) =>
  f.number({ label, ...w, min: 100, max: 100000, help });
const out = (label: string, help?: string) => f.number({ label, ...w, decimals: 0, help });

export default defineFormula({
  title: 'Towing capacity',
  summary:
    'Finds the heaviest trailer your loaded vehicle can pull within its payload, combined weight, and tow ratings.',
  about:
    'The advertised tow rating usually assumes a lightly loaded vehicle. Passengers, cargo, and the trailer’s tongue weight all use up payload, and the whole rig must stay under the gross combined weight rating. The lowest limit wins. Ratings are on the driver’s door jamb and in the owner’s manual. Conventional trailers typically carry 10 to 15% of their weight on the tongue, and fifth wheels 15 to 25%. Axle ratings are not checked here and can be exceeded before the total is.',
  tags: [
    'towing capacity',
    'payload',
    'tongue weight',
    'gcwr',
    'gvwr',
    'how much can i tow',
    'can my truck tow this',
    'trailer weight',
    'rv towing',
    'pin weight',
  ],
  equation:
    'payload left = GVWR − curb weight − load\nlimit by payload = payload left ÷ tongue share\nlimit by combined weight = GCWR − curb weight − load\nallowable trailer weight = lowest of these and the tow rating',
  sources: [
    {
      title: 'CURT, How to measure towing capacity, GVWR, and GCWR',
      url: 'https://www.curtmfg.com/towing-capacity',
    },
    {
      title: 'Nissan, 2024 towing guide',
      url: 'https://www.nissanusa.com/content/dam/Nissan/us/manuals-and-guides/shared/2024/2024-nissan-towing-guide.pdf',
    },
  ],
  caution:
    'An estimate for planning. Follow the vehicle and hitch makers’ ratings, including axle ratings, and weigh the loaded rig on a certified scale.',
  inputs: {
    units: f.choice({ label: 'Units', default: 'lb', options: { lb: 'Pounds', kg: 'Kilograms' } }),
    gvwr: rating('GVWR', 'Maximum loaded weight of the tow vehicle.'),
    curb: rating(
      'Curb weight',
      'The empty vehicle with fuel. Weigh it if you have added accessories.',
    ),
    gcwr: rating('GCWR', 'Maximum combined weight of vehicle and trailer.'),
    towRating: rating(
      'Rated towing capacity',
      'Use the lower of the vehicle’s and the hitch’s rating.',
    ),
    load: f.number({
      label: 'Passengers and cargo',
      ...w,
      min: 0,
      max: 50000,
      help: 'Include the driver, the hitch hardware, and everything carried in the vehicle.',
    }),
    tongue: f.percent({
      label: 'Tongue weight share',
      min: 3,
      max: 35,
      default: 12,
      help: 'Usually 10 to 15% for a conventional trailer and 15 to 25% for a fifth wheel.',
    }),
    trailer: f.optional(
      f.number({
        label: 'Loaded trailer weight',
        ...w,
        min: 50,
        max: 100000,
        help: 'Optional. Checks a specific trailer.',
      }),
    ),
    tongueMax: f.optional(
      f.number({ label: 'Hitch tongue weight rating', ...w, min: 10, max: 20000, advanced: true }),
    ),
  },
  outputs: {
    allowable: out('Allowable trailer weight'),
    limitedBy: f.text({ label: 'Limited by' }),
    status: f.optional(f.text({ label: 'Your trailer' })),
    tongueWeight: f.optional(out('Tongue weight')),
    payloadAfter: f.optional(out('Payload left when hitched', 'Negative means over the GVWR.')),
    combined: f.optional(out('Combined weight')),
    combinedLeft: f.optional(out('Margin under GCWR', 'Negative means over the GCWR.')),
    payload: out('Payload capacity'),
    payloadLeft: out('Payload left before hitching'),
    limits: f.table({
      label: 'Each limit on trailer weight',
      columns: { limit: f.text({ label: 'Limit' }), weight: out('Trailer weight') },
    }),
  },
  compute: ({ gvwr, curb, gcwr, towRating, load, tongue, trailer, tongueMax }) => {
    check(gvwr > curb, 'GVWR must be higher than curb weight.', 'gvwr');
    check(gcwr >= gvwr, 'GCWR is normally at least as high as GVWR. Check both ratings.', 'gcwr');
    const share = tongue / 100;
    const payload = gvwr - curb;
    const left = payload - load;
    const vehicle = curb + load;
    const limits = [
      { limit: 'Payload (GVWR)', weight: Math.max(0, left / share) },
      { limit: 'Combined weight (GCWR)', weight: Math.max(0, gcwr - vehicle) },
      { limit: 'Tow rating', weight: towRating },
    ];
    if (tongueMax !== null)
      limits.push({ limit: 'Hitch tongue rating', weight: tongueMax / share });
    const low = limits.reduce((a, b) => (b.weight < a.weight ? b : a));
    const t = trailer;
    const over = t === null ? 0 : t - low.weight;
    return {
      allowable: low.weight,
      limitedBy: low.limit,
      status:
        t === null
          ? null
          : over > 1e-9
            ? `Over the limit set by ${low.limit.toLowerCase().replace(/\(.*\)/, (s) => s.toUpperCase())}`
            : `Within limits, at ${Math.round((t / low.weight) * 100)}% of the allowable weight`,
      tongueWeight: t === null ? null : t * share,
      payloadAfter: t === null ? null : left - t * share,
      combined: t === null ? null : vehicle + t,
      combinedLeft: t === null ? null : gcwr - vehicle - t,
      payload,
      payloadLeft: left,
      limits,
    };
  },
  examples: [
    {
      title: 'Half-ton pickup and travel trailer',
      inputs: {
        gvwr: 7000,
        curb: 5200,
        gcwr: 15000,
        towRating: 9000,
        load: 700,
        tongue: 12,
        trailer: 7000,
      },
      outputs: {
        payload: 1800,
        payloadLeft: 1100,
        tongueWeight: 840,
        payloadAfter: 260,
        combined: 12900,
        combinedLeft: 2100,
        allowable: 9000,
        limitedBy: 'Tow rating',
      },
    },
    {
      title: 'Family load uses up payload',
      inputs: {
        gvwr: 7000,
        curb: 5300,
        gcwr: 15000,
        towRating: 9500,
        load: 1100,
        tongue: 12,
        trailer: 6000,
      },
      outputs: {
        allowable: 5000,
        limitedBy: 'Payload (GVWR)',
        status: 'Over the limit set by payload (GVWR)',
        payloadAfter: -120,
      },
    },
    {
      title: 'Limited by combined weight',
      inputs: { gvwr: 10000, curb: 7000, gcwr: 17000, towRating: 12000, load: 500, tongue: 10 },
      outputs: { allowable: 9500, limitedBy: 'Combined weight (GCWR)' },
    },
    {
      title: 'Hitch tongue rating in kilograms',
      inputs: {
        units: 'kg',
        gvwr: 3000,
        curb: 2200,
        gcwr: 6000,
        towRating: 3000,
        load: 200,
        tongue: 8,
        tongueMax: 200,
      },
      outputs: { allowable: 2500, limitedBy: 'Hitch tongue rating' },
    },
  ],
  refusals: [
    {
      inputs: { gvwr: 5000, curb: 6000, gcwr: 12000, towRating: 5000, load: 300 },
      message: 'higher than curb',
    },
  ],
});
