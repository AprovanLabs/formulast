import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Typing speed',
  summary: 'Works out gross and net typing speed in words per minute and typing accuracy.',
  about:
    'Typing tests count every five keystrokes, spaces included, as one standard word. Gross speed is those words divided by the minutes spent. Net speed subtracts one word per minute for each uncorrected error, the convention of many employment tests. Some tests instead count only correctly typed characters, which gives a gentler penalty. Accuracy is the share of keystrokes typed correctly.',
  tags: [
    'wpm',
    'words per minute',
    'typing speed',
    'net wpm',
    'gross wpm',
    'typing test',
    'keystrokes per hour',
    'cpm',
    'how is wpm calculated',
  ],
  equation:
    'gross WPM = (characters ÷ 5) ÷ minutes\nnet WPM = gross WPM − errors ÷ minutes\nor net WPM = ((characters − errors) ÷ 5) ÷ minutes\naccuracy = (characters − errors) ÷ characters',
  sources: [
    {
      title: 'Arif and Stuerzlinger, Analysis of Text Entry Performance Metrics (2009)',
      url: 'https://doi.org/10.1109/TIC-STH.2009.5444533',
    },
  ],
  inputs: {
    characters: f.integer({
      label: 'Characters typed',
      min: 1,
      max: 1e7,
      help: 'Include spaces and punctuation.',
    }),
    minutes: f.number({ label: 'Minutes', unit: 'min', min: 0, max: 10000 }),
    seconds: f.number({ label: 'Seconds', unit: 's', min: 0, max: 1e6, default: 0 }),
    errors: f.integer({ label: 'Errors', min: 0, max: 1e7, default: 0 }),
    method: f.choice({
      label: 'Net speed method',
      default: 'penalty',
      advanced: true,
      options: {
        penalty: 'Subtract one WPM per error each minute',
        correct: 'Count only correct characters',
      },
    }),
  },
  outputs: {
    net: f.number({ label: 'Net speed', unit: 'WPM', decimals: 1 }),
    gross: f.number({ label: 'Gross speed', unit: 'WPM', decimals: 1 }),
    accuracy: f.percent({ label: 'Accuracy', decimals: 1 }),
    words: f.number({ label: 'Standard words typed', decimals: 1 }),
    cpm: f.number({ label: 'Characters per minute', decimals: 0 }),
    kph: f.number({ label: 'Keystrokes per hour', decimals: 0 }),
  },
  compute: ({ characters, minutes, seconds, errors, method }) => {
    const t = minutes + seconds / 60;
    check(t >= 1 / 60 - 1e-12, 'Enter a time of at least one second.', 'minutes');
    check(errors <= characters, 'There can’t be more errors than characters.', 'errors');
    const words = characters / 5;
    const gross = words / t;
    const good = characters - errors;
    return {
      net: method === 'penalty' ? Math.max(0, gross - errors / t) : good / 5 / t,
      gross,
      accuracy: (good / characters) * 100,
      words,
      cpm: characters / t,
      kph: (characters / t) * 60,
    };
  },
  examples: [
    {
      title: 'Five-minute test',
      inputs: { characters: 1500, minutes: 5, errors: 10 },
      outputs: { gross: 60, net: 58, accuracy: 99.33333333, kph: 18000 },
    },
    {
      title: 'One-minute sprint',
      inputs: { characters: 420, minutes: 1, errors: 4, method: 'correct' },
      outputs: { gross: 84, net: 83.2 },
    },
    {
      title: 'Ninety seconds',
      inputs: { characters: 300, minutes: 1, seconds: 30 },
      outputs: { gross: 40, net: 40, cpm: 200 },
    },
  ],
  refusals: [{ inputs: { characters: 100, minutes: 0 }, message: 'at least one second' }],
});
