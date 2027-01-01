import { defineFormula, f } from 'formulast';

const price = (label: string, def?: number) =>
  f.money({ label, min: 0, max: 100000, step: 0.1, decimals: 3, default: def });

export default defineFormula({
  title: 'LLM token cost',
  summary: 'Estimates what calls to a language model API cost per request, per day, and per month.',
  about:
    'Language model APIs bill separately for input and output tokens, usually per million. Copy the current prices from your provider, since they change often. The cached share is the part of the input served from a prompt cache at its discounted rate. Count reasoning tokens as output. The yearly cost is twelve months at the chosen number of active days per month. As a rough guide, 1,000 tokens of English is about 750 words.',
  tags: [
    'llm',
    'token cost',
    'api pricing',
    'gpt',
    'inference cost',
    'prompt caching',
    'tokens',
    'ai cost',
    'language model',
    'how much will llm calls cost',
  ],
  equation: 'cost = (fresh input × p_in + cached input × p_cached + output × p_out) ÷ 1,000,000',
  inputs: {
    inputTokens: f.number({ label: 'Input tokens per request', min: 0, max: 1e9, step: 100 }),
    outputTokens: f.number({ label: 'Output tokens per request', min: 0, max: 1e9, step: 100 }),
    inputPrice: price('Input price per million tokens'),
    outputPrice: price('Output price per million tokens'),
    requests: f.number({ label: 'Requests per day', min: 0, max: 1e12, step: 100, default: 1000 }),
    cached: f.percent({ label: 'Share of input cached', min: 0, max: 100, default: 0 }),
    cachedPrice: f.optional(
      f.money({
        label: 'Cached input price per million',
        min: 0,
        max: 100000,
        step: 0.05,
        decimals: 3,
        help: 'Blank means 10% of the input price.',
      }),
    ),
    days: f.number({
      label: 'Days per month',
      min: 1,
      max: 31,
      default: 30,
      advanced: true,
      help: 'Days the service is in use, such as 22 for weekdays.',
    }),
  },
  outputs: {
    monthly: f.money({ label: 'Monthly cost' }),
    perRequest: f.money({ label: 'Per request', decimals: 5 }),
    perThousand: f.money({ label: 'Per 1,000 requests' }),
    daily: f.money({ label: 'Daily cost' }),
    yearly: f.money({ label: 'Yearly cost', help: 'Twelve times the monthly cost.' }),
    inputCost: f.money({ label: 'Monthly input cost' }),
    cachedCost: f.money({ label: 'Monthly cached input cost' }),
    outputCost: f.money({ label: 'Monthly output cost' }),
    saved: f.money({ label: 'Monthly savings from caching' }),
    tokens: f.number({ label: 'Tokens per month', unit: 'million' }),
  },
  compute: (i) => {
    const c = i.cached / 100;
    const pc = i.cachedPrice ?? i.inputPrice * 0.1;
    const inp = (i.inputTokens * (1 - c) * i.inputPrice) / 1e6;
    const cac = (i.inputTokens * c * pc) / 1e6;
    const out = (i.outputTokens * i.outputPrice) / 1e6;
    const one = inp + cac + out;
    const month = i.requests * i.days;
    return {
      monthly: one * month,
      perRequest: one,
      perThousand: one * 1000,
      daily: one * i.requests,
      yearly: one * month * 12,
      inputCost: inp * month,
      cachedCost: cac * month,
      outputCost: out * month,
      saved: ((i.inputTokens * c * (i.inputPrice - pc)) / 1e6) * month,
      tokens: ((i.inputTokens + i.outputTokens) * month) / 1e6,
    };
  },
  examples: [
    {
      title: 'Support chatbot',
      inputs: {
        inputTokens: 3000,
        outputTokens: 500,
        inputPrice: 3,
        outputPrice: 15,
        requests: 5000,
      },
      outputs: {
        perRequest: 0.0165,
        perThousand: 16.5,
        daily: 82.5,
        monthly: 2475,
        yearly: 29700,
        inputCost: 1350,
        outputCost: 1125,
        tokens: 525,
      },
    },
    {
      title: 'Agent with prompt caching',
      inputs: {
        inputTokens: 40000,
        outputTokens: 1000,
        inputPrice: 2.5,
        outputPrice: 10,
        cached: 75,
        cachedPrice: 0.25,
        requests: 200,
      },
      outputs: { perRequest: 0.0425, monthly: 255, saved: 405 },
    },
    {
      title: 'Default cache discount',
      inputs: {
        inputTokens: 1000000,
        outputTokens: 0,
        inputPrice: 1,
        outputPrice: 4,
        cached: 50,
        requests: 1,
        days: 10,
      },
      outputs: { perRequest: 0.55, monthly: 5.5, yearly: 66 },
    },
    {
      title: 'Weekdays only',
      inputs: {
        inputTokens: 3000,
        outputTokens: 500,
        inputPrice: 3,
        outputPrice: 15,
        requests: 5000,
        days: 22,
      },
      outputs: { monthly: 1815, yearly: 21780 },
    },
  ],
});
