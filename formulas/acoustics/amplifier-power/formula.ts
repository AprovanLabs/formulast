import { defineFormula, f } from 'formulast';
import { impedanceInput, powerDb, powerRatio } from '../_shared/signal';
import { scale, sized, unitsInput } from '../_shared/units';

export default defineFormula({
  title: 'Amplifier power',
  summary: 'Estimates the amplifier watts needed to reach a sound level at the listener.',
  about:
    'This follows Crown Audio’s method: add the loss over distance and some headroom to the gap between the target level and the speaker’s sensitivity. Level falls 6 dB per doubling of distance, as for one point source outdoors. Indoors, reflections usually make it fall less. Crown suggests at least 3 dB of headroom; use more, about 10 dB for typical music, when the target is an average level and peaks must stay clean. Sensitivity quoted at 2.83 V equals 1 W only into 8 Ω, so that option corrects for impedance. Several speakers playing together are assumed to add 3 dB per doubling. Power compression, often 2 to 3 dB at high output and more for small speakers, is left out, as is any difference between half-space and full-space ratings.',
  tags: [
    'amplifier power',
    'speaker sensitivity',
    'spl',
    'watts',
    'headroom',
    'pa system',
    'live sound',
    'speaker',
    'how many watts do i need',
  ],
  equation:
    'S₁ = S − 10·log₁₀(8 ÷ Z) for ratings at 2.83 V\nL = target − S₁ + 20·log₁₀(d ÷ 1 m) − 10·log₁₀(n) + headroom\nP = 10^(L ÷ 10) W per speaker',
  sources: [
    {
      title: 'Crown Audio, Amplifier Power Required calculator',
      url: 'https://www.crownaudio.com/en/tools/calculators',
    },
    {
      title: 'JBL, Control Contractor ceiling loudspeaker application guide (power compression)',
      url: 'https://jblpro.com/en/site_elements/ceiling-speaker-application-guide',
    },
    {
      title: 'Loudspeaker sensitivity (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Loudspeaker',
    },
  ],
  caution:
    'An estimate for planning. Check the speaker’s power and maximum SPL ratings, and limit exposure to loud sound to protect hearing.',
  inputs: {
    units: unitsInput(),
    target: f.number({ label: 'Target level at listener', unit: 'dB SPL', min: 40, max: 140 }),
    sensitivity: f.number({
      label: 'Speaker sensitivity',
      unit: 'dB SPL',
      min: 60,
      max: 130,
      help: 'Level at 1 m from the data sheet.',
    }),
    distance: sized('Distance to listener', 'long', [1, 1000], [3.3, 3000]),
    headroom: f.number({
      label: 'Headroom',
      unit: 'dB',
      min: 0,
      max: 30,
      default: 3,
      help: 'Extra margin above the target. Crown suggests at least 3 dB.',
    }),
    basis: f.choice({
      label: 'Sensitivity rated at',
      options: { watt: '1 W at 1 m', volts: '2.83 V at 1 m' },
      default: 'watt',
    }),
    impedance: impedanceInput('Nominal impedance'),
    speakers: f.integer({
      label: 'Speakers covering the listener',
      min: 1,
      max: 32,
      default: 1,
      help: 'Identical speakers at about the same distance.',
    }),
    rating: f.optional(
      f.number({
        label: 'Speaker power rating',
        unit: 'W',
        min: 1,
        max: 20000,
        help: 'Optional continuous rating of one speaker.',
      }),
    ),
  },
  outputs: {
    power: f.number({ label: 'Power needed per speaker', unit: 'W' }),
    average: f.number({ label: 'Power without headroom', unit: 'W' }),
    total: f.optional(f.number({ label: 'Total for all speakers', unit: 'W' })),
    voltage: f.number({ label: 'Amplifier output voltage, RMS', unit: 'V', decimals: 1 }),
    loss: f.number({ label: 'Loss over distance', unit: 'dB', decimals: 1 }),
    perWatt: f.number({ label: 'Sensitivity at 1 W, 1 m', unit: 'dB SPL', decimals: 1 }),
    atOneMeter: f.number({
      label: 'Peak level of one speaker at 1 m',
      unit: 'dB SPL',
      decimals: 1,
    }),
    verdict: f.optional(f.text({ label: 'Against the speaker rating' })),
    most: f.optional(
      f.number({ label: 'Level at listener at rated power', unit: 'dB SPL', decimals: 1 }),
    ),
  },
  compute: ({
    units,
    target,
    sensitivity,
    distance,
    headroom,
    basis,
    impedance,
    speakers,
    rating,
  }) => {
    const perWatt = basis === 'volts' ? sensitivity - powerDb(8 / impedance) : sensitivity;
    const loss = 20 * Math.log10(scale(units).si('long', distance));
    const one = perWatt - loss + powerDb(speakers);
    const need = target - one;
    const power = powerRatio(need + headroom);
    const average = powerRatio(need);
    return {
      power,
      average,
      total: speakers > 1 ? power * speakers : null,
      voltage: Math.sqrt(power * impedance),
      loss,
      perWatt,
      atOneMeter: perWatt + need + headroom,
      verdict:
        rating === null
          ? null
          : power <= rating
            ? 'Within the rating, headroom included'
            : average <= rating
              ? 'Reaches the target with less headroom than asked'
              : 'Above the rating even without headroom',
      most: rating === null ? null : one + powerDb(rating),
    };
  },
  examples: [
    {
      title: 'Small venue PA',
      inputs: {
        target: 98,
        sensitivity: 99,
        distance: 15,
        headroom: 6,
        rating: 800,
      },
      outputs: {
        power: 711.5124735,
        average: 178.7238528,
        total: null,
        voltage: 75.44600578,
        loss: 23.52182518,
        perWatt: 99,
        atOneMeter: 127.5218252,
        most: 104.5090747,
      },
    },
    {
      title: 'Crown Audio’s 100 m example',
      inputs: {
        target: 85,
        sensitivity: 95,
        distance: 100,
        headroom: 3,
      },
      outputs: {
        power: 1995,
      },
      tolerance: 0.5,
    },
    {
      title: 'Home stereo in feet',
      inputs: {
        units: 'us',
        target: 95,
        sensitivity: 88,
        distance: 10,
        headroom: 10,
        speakers: 2,
      },
      outputs: {
        power: 232.8090881,
        average: 23.28090881,
        total: 465.6181761,
        voltage: 43.15637502,
        loss: 9.680299253,
        perWatt: 88,
        atOneMeter: 111.6699993,
      },
    },
    {
      title: '4 Ω speaker rated at 2.83 V',
      inputs: {
        target: 100,
        sensitivity: 90,
        distance: 4,
        basis: 'volts',
        impedance: 4,
        rating: 150,
      },
      outputs: {
        power: 638.4839408,
        average: 320.0,
        total: null,
        voltage: 50.53647953,
        loss: 12.04119983,
        perWatt: 86.98970004,
        atOneMeter: 115.0411998,
        most: 96.70941281,
      },
    },
  ],
});
