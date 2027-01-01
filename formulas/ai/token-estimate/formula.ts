import { check, defineFormula, f } from 'formulast';
import { up } from '../_shared/evalkit';

export default defineFormula({
  title: 'Token estimate',
  summary: 'Estimates how many tokens a text uses and whether it fits in a model’s context window.',
  about:
    'Language models read text in tokens, pieces that are often shorter than a word. For ordinary English, one token is about four characters or three quarters of a word. This gives a quick size estimate for a pasted passage or for a long document known only by its word, character, or page count. Code, numbers, and many languages other than English need more tokens, so adjust the ratios or use the provider’s tokenizer when the exact count matters. System prompts, tool definitions, and reasoning also take room in the window.',
  tags: [
    'token count',
    'tokens',
    'words to tokens',
    'context window',
    'context length',
    'llm',
    'prompt length',
    'tokenizer',
    'how many tokens is 1000 words',
  ],
  equation:
    'tokens ≈ characters ÷ 4\ntokens ≈ words ÷ 0.75\nwindows needed = ⌈tokens ÷ (window − reserved)⌉',
  sources: [
    {
      title: 'OpenAI Help Center, Understanding and counting tokens',
      url: 'https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens',
    },
    {
      title: 'Gemini API, Understand and count tokens',
      url: 'https://aistudio.google.com/docs/tokens',
    },
  ],
  inputs: {
    from: f.choice({
      label: 'Estimate from',
      default: 'text',
      options: {
        text: 'Pasted text',
        words: 'Word count',
        chars: 'Character count',
        pages: 'Page count',
      },
    }),
    text: f.text({
      label: 'Text',
      multiline: true,
      maxLength: 10000,
      default: '',
      when: { from: 'text' },
    }),
    amount: f.number({
      label: 'Amount',
      min: 1,
      max: 1e12,
      default: 10000,
      when: { from: ['words', 'chars', 'pages'] },
      follows: {
        from: {
          words: { label: 'Words', unit: 'words' },
          chars: { label: 'Characters', unit: 'characters', default: 50000 },
          pages: { label: 'Pages', unit: 'pages', default: 100 },
        },
      },
    }),
    perPage: f.integer({
      label: 'Words per page',
      min: 1,
      max: 10000,
      default: 500,
      when: { from: 'pages' },
      help: 'About 500 for a single-spaced page and 250 for double-spaced.',
    }),
    contextWindow: f.integer({
      label: 'Context window',
      unit: 'tokens',
      min: 16,
      max: 1e10,
      default: 128000,
    }),
    reserved: f.integer({
      label: 'Tokens kept free',
      unit: 'tokens',
      min: 0,
      max: 1e10,
      default: 0,
      help: 'Room for instructions and the reply.',
    }),
    charsPerToken: f.number({
      label: 'Characters per token',
      min: 0.2,
      max: 20,
      step: 0.1,
      default: 4,
      advanced: true,
      when: { from: ['text', 'chars'] },
    }),
    wordsPerToken: f.number({
      label: 'Words per token',
      min: 0.05,
      max: 5,
      step: 0.05,
      default: 0.75,
      advanced: true,
      when: { from: ['words', 'pages'] },
    }),
  },
  outputs: {
    tokens: f.integer({ label: 'Estimated tokens', unit: 'tokens' }),
    fits: f.boolean({ label: 'Fits in the context window' }),
    used: f.percent({ label: 'Share of available window', decimals: 1 }),
    left: f.optional(f.integer({ label: 'Tokens left over', unit: 'tokens' })),
    windows: f.integer({ label: 'Windows needed' }),
    capacity: f.integer({
      label: 'Words that fit',
      unit: 'words',
      follows: {
        from: {
          text: { label: 'Characters that fit', unit: 'characters' },
          chars: { label: 'Characters that fit', unit: 'characters' },
        },
      },
    }),
    characters: f.optional(f.integer({ label: 'Characters counted' })),
    words: f.optional(f.number({ label: 'Words counted', decimals: 0 })),
  },
  compute: (i) => {
    const room = i.contextWindow - i.reserved;
    check(room > 0, 'Keep fewer tokens free than the context window holds.', 'reserved');
    let characters: number | null = null;
    let words: number | null = null;
    const byChars = i.from === 'text' || i.from === 'chars';
    if (i.from === 'text') {
      check(i.text.trim() !== '', 'Paste some text to estimate.', 'text');
      characters = Array.from(i.text).length;
      words = i.text.trim().split(/\s+/).length;
    } else if (i.from === 'chars') characters = Math.round(i.amount);
    else words = i.from === 'pages' ? i.amount * i.perPage : i.amount;
    const ratio = byChars ? i.charsPerToken : i.wordsPerToken;
    const size = i.from === 'chars' ? i.amount : byChars ? characters! : words!;
    const tokens = up(size / ratio);
    const fits = tokens <= room;
    return {
      tokens,
      fits,
      used: (tokens / room) * 100,
      left: fits ? room - tokens : null,
      windows: up(tokens / room),
      capacity: Math.floor(room * ratio + 1e-9),
      characters,
      words,
    };
  },
  examples: [
    {
      title: 'A short paragraph',
      inputs: {
        text: 'The committee met on Tuesday to review the budget for next year. Members agreed to fund two new reading rooms and to extend weekend opening hours at every branch library.',
      },
      outputs: { tokens: 43, characters: 170, words: 30, fits: true, left: 127957 },
    },
    {
      title: '1,500 words',
      inputs: { from: 'words', amount: 1500 },
      outputs: { tokens: 2000, capacity: 96000 },
    },
    {
      title: 'A 300-page book',
      inputs: { from: 'pages', amount: 300, perPage: 300, reserved: 8000 },
      outputs: { tokens: 120000, fits: true, left: 0, windows: 1 },
    },
    {
      title: 'Too long for one window',
      inputs: { from: 'chars', amount: 100000, contextWindow: 8192 },
      outputs: { tokens: 25000, fits: false, windows: 4, left: null },
    },
  ],
  refusals: [{ inputs: { from: 'text', text: ' ' }, message: 'Paste some text' }],
});
