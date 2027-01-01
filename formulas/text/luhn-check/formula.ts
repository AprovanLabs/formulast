import { check, defineFormula, f } from 'formulast';

/** Sum of digits, doubling every second one from the right when `shift` is 1. */
function luhnSum(d: string, shift: number) {
  let s = 0;
  for (let i = 0; i < d.length; i++) {
    let v = d.charCodeAt(d.length - 1 - i) - 48;
    if ((i + shift) % 2 === 1) {
      v *= 2;
      if (v > 9) v -= 9;
    }
    s += v;
  }
  return s;
}

export default defineFormula({
  title: 'Luhn checksum',
  summary:
    'Checks a number’s final digit with the Luhn algorithm, or works out the digit to append.',
  about:
    'The Luhn mod-10 algorithm guards identification numbers such as payment card numbers, IMEI device codes, and many account numbers against typing mistakes. It catches every single-digit error and most swaps of neighboring digits. A passing result means only that the number is well formed. It does not show that the number was issued or is active.',
  tags: [
    'luhn',
    'mod 10',
    'check digit',
    'checksum',
    'imei',
    'validation',
    'credit card check',
    'is this number valid',
  ],
  equation:
    'From the right, double every second digit and subtract 9 if over 9.\nvalid when the sum of all digits mod 10 = 0',
  sources: [
    {
      title: 'ISO/IEC 7812-1, Identification cards: Identification of issuers',
      url: 'https://www.iso.org/standard/70484.html',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Task',
      default: 'validate',
      options: {
        validate: 'Validate the whole number',
        generate: 'Compute a check digit to append',
      },
    }),
    number: f.text({
      label: 'Number',
      maxLength: 100,
      help: 'Spaces and dashes are ignored.',
      follows: {
        mode: {
          generate: {
            label: 'Number without its check digit',
            help: 'The check digit is appended to these. Spaces and dashes are ignored.',
          },
        },
      },
    }),
  },
  outputs: {
    verdict: f.text({ label: 'Result' }),
    valid: f.optional(f.boolean({ label: 'Valid' })),
    checkDigit: f.integer({ label: 'Correct check digit' }),
    complete: f.text({ label: 'Number with correct check digit' }),
    digits: f.integer({ label: 'Digits' }),
  },
  compute: ({ number, mode }) => {
    const d = number.replace(/[\s-]/g, '');
    check(/^\d+$/.test(d), 'Enter digits only.', 'number');
    check(mode === 'generate' || d.length >= 2, 'Enter at least two digits.', 'number');
    const body = mode === 'generate' ? d : d.slice(0, -1);
    const c = (10 - (luhnSum(body, 1) % 10)) % 10;
    const complete = body + c;
    const valid = mode === 'generate' || complete === d;
    return {
      verdict: mode === 'generate' ? `Check digit ${c}` : valid ? 'Valid' : 'Invalid',
      valid: mode === 'generate' ? null : valid,
      checkDigit: c,
      complete,
      digits: complete.length,
    };
  },
  examples: [
    {
      title: 'Classic valid example',
      inputs: { number: '79927398713' },
      outputs: { valid: true, checkDigit: 3, verdict: 'Valid' },
    },
    {
      title: 'One mistyped digit',
      inputs: { number: '79927398710' },
      outputs: { valid: false, checkDigit: 3 },
    },
    {
      title: 'Generate the digit',
      inputs: { number: '7992739871', mode: 'generate' },
      outputs: { complete: '79927398713' },
    },
    {
      title: 'IMEI',
      inputs: { number: '49-015420-323751-8' },
      outputs: { valid: true, digits: 15 },
    },
    {
      title: 'Another payload',
      inputs: { number: '123456781234567', mode: 'generate' },
      outputs: { complete: '1234567812345670' },
    },
  ],
  refusals: [{ inputs: { number: '12a4' }, message: 'digits only' }],
});
