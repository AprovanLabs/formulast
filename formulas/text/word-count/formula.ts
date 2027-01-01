import { defineFormula, f } from 'formulast';
import { utf8 } from '../_shared/bytes';
import { sentencesOf, showTime, tally, wordsOf } from '../_shared/words';

export default defineFormula({
  title: 'Word count',
  summary: 'Counts the words, characters, sentences, and paragraphs in a passage.',
  about:
    'Paste text to check it against a length limit. Hyphenated words, contractions, and numbers such as 1,200 each count as one word, and each Chinese or Japanese character counts as one. Characters are Unicode code points, so some emoji count as more than one. Sentences end at terminal punctuation or a line break, which means abbreviations like “Dr.” can inflate the count. Reading time assumes 238 words per minute.',
  tags: [
    'word count',
    'character count',
    'letter count',
    'sentence count',
    'word frequency',
    'essay length',
    'writing',
    'text length',
    'how many words is this',
  ],
  inputs: {
    text: f.text({ label: 'Text', multiline: true, maxLength: 10000 }),
  },
  outputs: {
    words: f.integer({ label: 'Words' }),
    characters: f.integer({ label: 'Characters' }),
    noSpaces: f.integer({ label: 'Characters without spaces' }),
    sentences: f.integer({ label: 'Sentences' }),
    paragraphs: f.integer({ label: 'Paragraphs' }),
    unique: f.integer({ label: 'Unique words' }),
    averageLength: f.number({ label: 'Average word length', unit: 'characters', decimals: 1 }),
    bytes: f.integer({ label: 'UTF-8 size', unit: 'bytes' }),
    reading: f.text({ label: 'Reading time' }),
    frequent: f.table({
      label: 'Most frequent words',
      columns: { word: f.text({ label: 'Word' }), count: f.integer({ label: 'Count' }) },
    }),
  },
  compute: ({ text }) => {
    const words = wordsOf(text);
    let letters = 0;
    for (const w of words) letters += [...w].length;
    const { keys, counts } = tally(words.map((w) => w.toLowerCase()));
    const chars = [...text];
    const frequent = keys
      .map((word, i) => ({ word, count: counts[i] }))
      .sort((a, b) => b.count - a.count || (a.word < b.word ? -1 : 1))
      .slice(0, 10);
    return {
      words: words.length,
      characters: chars.length,
      noSpaces: chars.filter((c) => !/\s/.test(c)).length,
      sentences: sentencesOf(text).length,
      paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
      unique: keys.length,
      averageLength: words.length ? letters / words.length : 0,
      bytes: utf8(text).length,
      reading: showTime((words.length / 238) * 60),
      frequent,
    };
  },
  examples: [
    {
      title: 'Two short paragraphs',
      inputs: {
        text: "The library opens at nine. Most mornings, a well-worn armchair by the window is taken first.\n\nIt's quiet until noon, when students arrive with 1,200 pages of notes between them. Does anyone read them all? Probably not!",
      },
      outputs: {
        words: 37,
        characters: 218,
        noSpaces: 181,
        sentences: 5,
        paragraphs: 2,
        unique: 35,
        reading: '9 s',
      },
    },
    {
      title: 'Repeated words',
      inputs: { text: 'Red fish blue fish red fish' },
      outputs: {
        words: 6,
        unique: 3,
        frequent: [
          { word: 'fish', count: 3 },
          { word: 'red', count: 2 },
          { word: 'blue', count: 1 },
        ],
      },
    },
    {
      title: 'Accents and emoji',
      inputs: { text: 'Café ☕ naïve' },
      outputs: { words: 2, characters: 12, bytes: 16 },
    },
    { title: 'Empty', inputs: { text: '' }, outputs: { words: 0, sentences: 0, paragraphs: 0 } },
  ],
});
