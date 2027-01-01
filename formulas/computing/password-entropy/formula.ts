import { defineFormula, f } from 'formulast';
import { ceilSafe, showDuration } from '../_shared/units';

const POOLS = {
  digits: ['Digits only (10)', 10],
  hex: ['Hexadecimal (16)', 16],
  lower: ['Lowercase letters (26)', 26],
  letters: ['Upper and lowercase (52)', 52],
  alnum: ['Letters and digits (62)', 62],
  printable: ['All printable ASCII (94)', 94],
  diceware: ['Diceware words (7,776)', 7776],
  bip39: ['BIP-39 words (2,048)', 2048],
  custom: ['Custom alphabet', 0],
} as const;
type Pool = keyof typeof POOLS;

const YEAR = 365 * 86400;
function span(log2Seconds: number) {
  if (log2Seconds < Math.log2(1e12 * YEAR)) return showDuration(2 ** log2Seconds);
  const log10 = (log2Seconds - Math.log2(YEAR)) * Math.LOG10E * Math.LN2;
  return `about 10^${Math.floor(log10)} y`;
}

export default defineFormula({
  title: 'Password entropy',
  summary: 'Estimates the strength in bits of a randomly generated password or passphrase.',
  about:
    'Entropy measures how unpredictable a secret is. For a password whose characters or words are each drawn independently and uniformly at random, it is the length times the base-2 logarithm of the alphabet size. You describe how the password is generated, so there is no need to type a real one. The average search takes half the possibilities. Guessing speed depends heavily on the attacker’s hardware and on how the password is hashed.',
  tags: [
    'password',
    'entropy',
    'passphrase',
    'diceware',
    'brute force',
    'security',
    'password strength',
    'bits',
    'how strong is my password',
  ],
  equation:
    'entropy = length × log₂(alphabet size)\naverage time = 2^(entropy − 1) ÷ guesses per second',
  sources: [
    {
      title: 'NIST SP 800-63B, Digital Identity Guidelines: Authentication',
      url: 'https://pages.nist.gov/800-63-4/sp800-63b.html',
    },
  ],
  caution:
    'Valid only for secrets generated at random. Passwords people choose themselves are far weaker than this suggests.',
  inputs: {
    length: f.integer({ label: 'Length in characters or words', min: 1, max: 1000 }),
    alphabet: f.choice<Pool>({
      label: 'Drawn from',
      default: 'printable',
      options: Object.fromEntries(Object.entries(POOLS).map(([k, v]) => [k, v[0]])) as Record<
        Pool,
        string
      >,
    }),
    customSize: f.integer({
      label: 'Custom alphabet size',
      min: 2,
      max: 1e9,
      default: 32,
      advanced: true,
    }),
    guessRate: f.number({
      label: 'Guesses per second',
      min: 0.001,
      max: 1e18,
      default: 1e10,
      help: 'Around 10 for a throttled login, 10⁴ for a slow hash, 10¹⁰ or more for a fast hash.',
    }),
    target: f.number({
      label: 'Target entropy',
      unit: 'bits',
      min: 1,
      max: 4096,
      default: 128,
      advanced: true,
    }),
  },
  outputs: {
    entropy: f.number({ label: 'Entropy', unit: 'bits', decimals: 1 }),
    average: f.text({ label: 'Average time to guess' }),
    worst: f.text({ label: 'Time to try every possibility' }),
    combinations: f.text({ label: 'Possible combinations' }),
    perSymbol: f.number({ label: 'Entropy per symbol', unit: 'bits', decimals: 2 }),
    needed: f.integer({ label: 'Length for target entropy' }),
  },
  compute: ({ length, alphabet, customSize, guessRate, target }) => {
    const n = alphabet === 'custom' ? customSize : POOLS[alphabet][1];
    const perSymbol = Math.log2(n);
    const entropy = length * perSymbol;
    const log2Time = entropy - Math.log2(guessRate);
    const log10 = length * Math.log10(n);
    let combinations: string;
    if (log10 < 15)
      combinations = (BigInt(n) ** BigInt(length)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    else {
      let e = Math.floor(log10);
      let m = (10 ** (log10 - e)).toFixed(2);
      if (m === '10.00') {
        m = '1.00';
        e++;
      }
      combinations = `${m} × 10^${e}`;
    }
    return {
      entropy,
      average: span(log2Time - 1),
      worst: span(log2Time),
      combinations,
      perSymbol,
      needed: ceilSafe(target / perSymbol),
    };
  },
  examples: [
    {
      title: '16 random printable characters',
      inputs: { length: 16 },
      outputs: { entropy: 104.8734216, needed: 20, combinations: '3.72 × 10^31' },
    },
    {
      title: 'Six-word diceware passphrase',
      inputs: { length: 6, alphabet: 'diceware', guessRate: 1e12 },
      outputs: { entropy: 77.54887502, needed: 10, worst: '7,010 y' },
    },
    {
      title: 'Eight lowercase letters',
      inputs: { length: 8, alphabet: 'lower', guessRate: 1e9 },
      outputs: {
        entropy: 37.60351775,
        combinations: '208,827,064,576',
        worst: '3 min 29 s',
        average: '1 min 44 s',
      },
    },
    {
      title: 'Four-digit PIN, throttled',
      inputs: { length: 4, alphabet: 'digits', guessRate: 0.1 },
      outputs: { combinations: '10,000', worst: '1 d 4 h' },
    },
    {
      title: '256 random bits',
      inputs: { length: 256, alphabet: 'custom', customSize: 2 },
      outputs: { entropy: 256, worst: 'about 10^59 y' },
    },
  ],
});
