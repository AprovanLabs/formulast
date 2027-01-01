import { check, defineFormula, f, refuse } from 'formulast';
import { chunk } from './split';

const MOST = 500;
const SAMPLE =
  'Retrieval works best when documents are split into passages. Each passage should hold one idea.\n\nStart by splitting on blank lines. If a paragraph is still too long, split it into sentences. Words come last.\n\nA little overlap keeps context that falls on a boundary.';

const unit = { unit: 'characters', follows: { measure: { words: { unit: 'words' } } } };

export default defineFormula({
  title: 'Text chunker',
  summary: 'Splits text into overlapping chunks of limited size along natural boundaries.',
  about:
    'Prepares documents for search and retrieval. Text longer than the limit is split at blank lines, then line breaks, then sentence ends, then spaces, and the pieces are packed greedily in order across the whole text. Sentences end at . ! ? … or । before a space, or at 。 ！ ？; abbreviations such as "Dr." also count. Characters are Unicode code points and words are runs of non-space characters. A word too long for one chunk is cut between characters. Each chunk repeats up to the overlap from the end of the one before, starting at the coarsest boundary that fits, so the actual overlap is often smaller. Chunks are exact slices of the input; only whitespace at their edges is dropped. Offsets count UTF-16 units from 0, as JavaScript does. At most 500 chunks.',
  tags: [
    'text chunker',
    'chunking',
    'text splitter',
    'rag',
    'text tools',
    'recursive character splitter',
    'chunk overlap',
    'split text into chunks',
    'llm',
  ],
  sources: [
    {
      title: 'LangChain: Recursively split text by characters (the method adapted here)',
      url: 'https://docs.langchain.com/oss/python/integrations/splitters/recursive_text_splitter',
    },
  ],
  inputs: {
    text: f.bulk({ label: 'Text', maxLength: 20000 }),
    measure: f.choice({
      label: 'Measure in',
      default: 'characters',
      options: { characters: 'Characters', words: 'Words' },
    }),
    size: f.integer({ label: 'Maximum chunk size', min: 1, max: 20000, ...unit }),
    overlap: f.integer({
      label: 'Maximum overlap',
      min: 0,
      max: 10000,
      default: 0,
      help: 'How much of the previous chunk to repeat. At most half the chunk size.',
      ...unit,
    }),
    format: f.choice({
      label: 'Export as',
      default: 'text',
      options: { text: 'Text with separators', json: 'JSON array' },
      advanced: true,
    }),
  },
  outputs: {
    count: f.integer({ label: 'Chunks' }),
    total: f.integer({ label: 'Total size', ...unit }),
    largest: f.integer({ label: 'Largest chunk', ...unit }),
    average: f.number({ label: 'Average chunk', decimals: 1, ...unit }),
    chunks: f.table({
      label: 'Chunk list',
      max: MOST,
      columns: {
        number: f.integer({ label: 'Chunk' }),
        start: f.integer({ label: 'Start', grouping: false }),
        end: f.integer({ label: 'End', grouping: false }),
        length: f.integer({ label: 'Size' }),
        shared: f.integer({ label: 'Overlap' }),
        content: f.text({ label: 'Text' }),
      },
    }),
    exported: f.code({
      label: 'All chunks',
      maxLength: 50000,
      follows: { format: { json: { syntax: 'json' } } },
    }),
  },
  compute: ({ text, measure, size, overlap, format }) => {
    check(overlap * 2 <= size, 'Keep the overlap to at most half the chunk size.', 'overlap');
    const r = chunk(text, size, overlap, measure === 'words', MOST);
    if (!r) refuse(`That makes more than ${MOST} chunks. Choose a larger chunk size.`, 'size');
    check(r.chunks.length, 'Enter some text to split.', 'text');
    let largest = 0;
    let sum = 0;
    const chunks = r.chunks.map((c, i) => {
      if (c.size > largest) largest = c.size;
      sum += c.size;
      return {
        number: i + 1,
        start: c.start,
        end: c.end,
        length: c.size,
        shared: c.shared,
        content: text.slice(c.start, c.end),
      };
    });
    const exported =
      format === 'json'
        ? JSON.stringify(
            chunks.map((c) => c.content),
            null,
            2,
          )
        : chunks.map((c) => `--- Chunk ${c.number} ---\n${c.content}`).join('\n\n');
    check(
      exported.length <= 50000 && JSON.stringify([chunks, exported]).length <= 180000,
      'The chunks are too large to show. Use a shorter text or less overlap.',
      'text',
    );
    return {
      count: chunks.length,
      total: r.total,
      largest,
      average: sum / chunks.length,
      chunks,
      exported,
    };
  },
  checks: {
    'No chunk exceeds the limit': (o, i) =>
      o.chunks.every((c) => c.length > 0 && c.length <= i.size && c.shared <= i.overlap),
    'No content is lost': (o, i) => {
      let at = 0;
      for (const c of o.chunks) {
        if (c.end <= at || (c.start > at && i.text.slice(at, c.start).trim())) return false;
        if (c.content !== i.text.slice(c.start, c.end)) return false;
        at = c.end;
      }
      return !i.text.slice(at).trim();
    },
  },
  probes: [
    { text: 'ab '.repeat(6600), size: 100, overlap: 50 },
    { text: 'a'.repeat(20000), size: 80, overlap: 40 },
    { text: 'One two. Three four!\nFive six?\n\n'.repeat(600), size: 200, overlap: 100 },
    { text: '今日は晴れ。明日は雨。'.repeat(1800), size: 100, overlap: 50 },
    { text: 'a b c d e f g '.repeat(1400), measure: 'words', size: 40, overlap: 20 },
    { text: '😀'.repeat(10000), size: 100, overlap: 50, format: 'json' },
    { text: 'a\n'.repeat(10000), size: 100, overlap: 50 },
  ],
  examples: [
    {
      title: 'Article in 100-character chunks',
      inputs: { text: SAMPLE, size: 100, overlap: 40 },
      outputs: {
        count: 5,
        total: 265,
        largest: 95,
        chunks: [
          { start: 0, end: 95, length: 95, shared: 0 },
          { start: 61, end: 131, length: 70, shared: 34 },
          { start: 97, end: 190, length: 93, shared: 34 },
          { start: 150, end: 207, length: 57, shared: 40 },
          { start: 191, end: 265, length: 74, shared: 16 },
        ],
      },
    },
    {
      title: 'Same article by word count',
      inputs: { text: SAMPLE, measure: 'words', size: 20 },
      outputs: {
        count: 3,
        total: 45,
        chunks: [{ length: 15 }, { length: 20 }, { length: 10 }],
      },
    },
    {
      title: 'Overlapping windows of words',
      inputs: {
        text: 'one two three four five six seven eight nine ten',
        measure: 'words',
        size: 4,
        overlap: 2,
        format: 'json',
      },
      outputs: {
        count: 4,
        chunks: [
          { content: 'one two three four' },
          { content: 'three four five six', shared: 2 },
          { content: 'five six seven eight', shared: 2 },
          { content: 'seven eight nine ten', shared: 2 },
        ],
      },
    },
    {
      title: 'Cutting an overlong word',
      inputs: { text: 'id abcdefghij', size: 4 },
      outputs: {
        chunks: [{ content: 'id' }, { content: 'abcd' }, { content: 'efgh' }, { content: 'ij' }],
      },
    },
  ],
  refusals: [
    { inputs: { text: 'some text', size: 10, overlap: 6 }, message: 'half the chunk size' },
    { inputs: { text: '   \n ', size: 10 }, message: 'Enter some text' },
  ],
});
