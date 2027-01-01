import { check, defineFormula, f } from 'formulast';
import {
  airTemperature,
  SPEED_SOURCE,
  scale,
  sized,
  sizedOut,
  speedOfSound,
  unitsInput,
} from '../_shared/units';

export default defineFormula({
  title: 'Speaker delay alignment',
  summary: 'Works out how long to delay a fill speaker so its sound lines up with the mains.',
  about:
    'Measure from one listening position in the fill speaker’s coverage to the main speaker and to the fill. The fill waits for the difference in travel time. An extra offset lets the mains arrive first, so listeners still hear the sound coming from the stage (the precedence or Haas effect). NTi Audio gives 10 to 35 ms as the window to use; the default of 0 ms gives exact alignment. The offset only works while the fill is no more than about 10 dB louder than the mains there. Alignment is exact at one spot only. The speed of sound is for dry air and ignores humidity and wind. If the fill’s processor adds latency of its own, enter it to subtract it.',
  tags: [
    'speaker delay',
    'delay tower',
    'time alignment',
    'haas effect',
    'precedence effect',
    'fill speaker',
    'live sound',
    'speed of sound',
    'how much delay for speakers',
  ],
  equation:
    'c = 331.3 × √(1 + T ÷ 273.15) m/s\ntravel difference = (d main − d fill) ÷ c\ndelay = travel difference + offset − latency\nsamples = delay × sample rate',
  sources: [
    {
      title: 'NTi Audio, Delay Measurements (application note)',
      url: 'https://www.nti-audio.com/wp-content/uploads/download-manager-files/NTi_Audio_AppNote_Delay_Measurement.pdf',
    },
    SPEED_SOURCE,
  ],
  inputs: {
    units: unitsInput(),
    main: sized('Main speaker to listener', 'long', [0.1, 1000], [0.5, 3000]),
    fill: sized('Fill speaker to listener', 'long', [0, 1000], [0, 3000], {
      help: 'Use 0 when the first distance is measured between the two speakers.',
    }),
    offset: f.number({
      label: 'Extra offset (Haas)',
      unit: 'ms',
      min: 0,
      max: 50,
      default: 0,
      help: '0 aligns exactly. About 10 ms keeps the sound image on the stage.',
    }),
    temperature: airTemperature(),
    latency: f.number({
      label: 'Latency already in the fill path',
      unit: 'ms',
      min: 0,
      max: 200,
      default: 0,
      advanced: true,
      help: 'Processing delay the fill has and the mains do not.',
    }),
    rate: f.choice({
      label: 'Sample rate',
      options: { r44100: '44.1 kHz', r48000: '48 kHz', r96000: '96 kHz' },
      default: 'r48000',
      advanced: true,
    }),
  },
  outputs: {
    delay: f.number({ label: 'Delay for the fill speaker', unit: 'ms', decimals: 2 }),
    travel: f.number({ label: 'Travel time difference', unit: 'ms', decimals: 2 }),
    path: sizedOut('Path difference', 'long'),
    samples: f.integer({ label: 'Delay in samples' }),
    equivalent: sizedOut('Delay as a distance', 'long', 2, 'At the speed of sound shown here.'),
    speed: sizedOut('Speed of sound', 'speed', 1),
    perUnit: f.number({
      label: 'Travel time per unit of distance',
      unit: 'ms/m',
      decimals: 3,
      follows: { units: { us: { unit: 'ms/ft' } } },
    }),
    note: f.text({ label: 'What to expect' }),
  },
  compute: ({ units, main, fill, offset, temperature, latency, rate }) => {
    check(
      main > fill,
      'The fill speaker must be closer to the listener than the main speaker.',
      'fill',
    );
    const s = scale(units);
    const c = speedOfSound(s.celsius(temperature));
    const path = s.si('long', main - fill);
    const travel = (path / c) * 1000;
    const delay = travel + offset - latency;
    check(
      delay >= 0,
      'The fill path’s latency is longer than the delay needed. Delay the mains instead.',
      'latency',
    );
    return {
      delay,
      travel,
      path: main - fill,
      samples: Math.round((delay * Number(rate.slice(1))) / 1000),
      equivalent: s.out('long', (delay / 1000) * c),
      speed: s.out('speed', c),
      perUnit: (s.si('long', 1) / c) * 1000,
      note:
        offset === 0
          ? 'Both arrive together at this spot'
          : offset < 10
            ? 'Below the usual 10 to 35 ms window'
            : offset <= 35
              ? 'Likely heard as one sound from the mains'
              : 'The fill may be heard as an echo',
    };
  },
  examples: [
    {
      title: 'Under-balcony fill',
      inputs: {
        main: 30,
        fill: 8,
        offset: 10,
      },
      outputs: {
        delay: 74.09983301,
        travel: 64.09983301,
        path: 22,
        samples: 3557,
        equivalent: 25.43214623,
        speed: 343.2146227,
        perUnit: 2.913628773,
      },
    },
    {
      title: 'Festival delay tower in feet',
      inputs: {
        units: 'us',
        main: 250,
        fill: 50,
        offset: 15,
        temperature: 86,
      },
      outputs: {
        delay: 189.6607572,
        travel: 174.6607572,
        path: 200,
        samples: 9104,
        equivalent: 217.1761536,
        speed: 1145.076909,
        perUnit: 0.873303786,
      },
    },
    {
      title: 'Measured between speakers',
      inputs: {
        main: 20,
        fill: 0,
        temperature: 0,
      },
      outputs: {
        delay: 60.3682463,
        travel: 60.3682463,
        path: 20,
        samples: 2898,
        equivalent: 20.0,
        speed: 331.3,
        perUnit: 3.018412315,
      },
    },
    {
      title: 'Allowing for processor latency',
      inputs: {
        main: 18,
        fill: 6,
        offset: 10,
        latency: 2.5,
        rate: 'r96000',
      },
      outputs: {
        delay: 42.46354528,
        travel: 34.96354528,
        path: 12,
        samples: 4077,
        equivalent: 14.57410967,
        speed: 343.2146227,
        perUnit: 2.913628773,
      },
    },
  ],
  refusals: [
    { inputs: { main: 10, fill: 12 }, message: 'closer' },
    { inputs: { main: 10, fill: 9, latency: 20 }, message: 'latency' },
  ],
});
