import { defineFormula, f, refuse } from 'formulast';
import { showTime, wordsOf } from '../_shared/words';

export default defineFormula({
  title: 'Reading time',
  summary: 'Estimates how long a text takes to read silently or to say aloud.',
  about:
    'Give a word count, or paste the text itself. The default silent reading speed of 238 words per minute is the average for adult non-fiction found in a review of 190 studies; fiction averages 260. Speech is slower, and 150 words per minute suits a measured presentation. Dense technical material reads more slowly, and pauses or slides add time to a talk. Set a target length to see how many words fit.',
  tags: [
    'reading time',
    'speaking time',
    'speech length',
    'words per minute',
    'wpm',
    'presentation',
    'script',
    'writing',
    'how long to read this',
  ],
  equation: 'minutes = words ÷ words per minute',
  sources: [
    {
      title:
        'Brysbaert, How many words do we read per minute? A review and meta-analysis of reading rate (2019)',
      url: 'https://doi.org/10.1016/j.jml.2019.104047',
    },
  ],
  inputs: {
    wordCount: f.optional(f.integer({ label: 'Word count', min: 0, max: 1e8, step: 100 })),
    text: f.optional(
      f.text({
        label: 'Or paste text',
        multiline: true,
        maxLength: 10000,
        help: 'Used when the word count is blank.',
      }),
    ),
    readSpeed: f.number({
      label: 'Silent reading speed',
      unit: 'wpm',
      min: 10,
      max: 2000,
      step: 10,
      default: 238,
    }),
    speakSpeed: f.number({
      label: 'Speaking speed',
      unit: 'wpm',
      min: 10,
      max: 500,
      step: 5,
      default: 150,
    }),
    target: f.number({
      label: 'Target length',
      unit: 'min',
      min: 0.1,
      max: 10000,
      default: 5,
      advanced: true,
    }),
  },
  outputs: {
    reading: f.text({ label: 'Reading time' }),
    speaking: f.text({ label: 'Speaking time' }),
    readingMinutes: f.number({ label: 'Reading minutes', unit: 'min', decimals: 2 }),
    speakingMinutes: f.number({ label: 'Speaking minutes', unit: 'min', decimals: 2 }),
    words: f.integer({ label: 'Words counted' }),
    fitReading: f.integer({ label: 'Words read in target length' }),
    fitSpeaking: f.integer({ label: 'Words spoken in target length' }),
  },
  compute: ({ wordCount, text, readSpeed, speakSpeed, target }) => {
    const words = wordCount ?? (text?.trim() ? wordsOf(text).length : null);
    if (words === null) refuse('Enter a word count or paste some text.', 'wordCount');
    const r = words / readSpeed;
    const s = words / speakSpeed;
    return {
      reading: showTime(r * 60),
      speaking: showTime(s * 60),
      readingMinutes: r,
      speakingMinutes: s,
      words,
      fitReading: Math.round(target * readSpeed),
      fitSpeaking: Math.round(target * speakSpeed),
    };
  },
  examples: [
    {
      title: 'Conference talk',
      inputs: { wordCount: 1800, target: 10 },
      outputs: {
        speaking: '12 min',
        reading: '7 min 34 s',
        readingMinutes: 7.56302521,
        fitSpeaking: 1500,
        fitReading: 2380,
      },
    },
    {
      title: 'A novel',
      inputs: { wordCount: 90000, readSpeed: 260 },
      outputs: { reading: '5 h 46 min' },
    },
    {
      title: 'Pasted script',
      inputs: {
        text: 'Thanks for calling. All of our agents are busy right now, so please stay on the line.',
        speakSpeed: 120,
      },
      outputs: { words: 17, speaking: '9 s' },
    },
  ],
  refusals: [{ inputs: {}, message: 'word count' }],
});
