import { check, defineFormula, f } from 'formulast';

const KINDS: Record<number, string> = {
  8: 'GTIN-8 (EAN-8)',
  12: 'GTIN-12 (UPC-A)',
  13: 'GTIN-13 (EAN-13)',
  14: 'GTIN-14',
};

function digit(body: string) {
  let s = 0;
  for (let i = 0; i < body.length; i++) s += Number(body[body.length - 1 - i]) * (i % 2 ? 1 : 3);
  return String((10 - (s % 10)) % 10);
}

export default defineFormula({
  title: 'GTIN check digit',
  summary: 'Validates the check digit of a UPC, EAN, or GTIN barcode number, or works it out.',
  about:
    'Product barcodes carry a Global Trade Item Number whose last digit catches typing and scanning mistakes. From the right, the digits before it are weighted 3, 1, 3, 1 and so on, and the check digit brings the sum up to a multiple of ten. The same rule covers 8-digit EAN, 12-digit UPC, 13-digit EAN, and 14-digit case codes. To compute a digit, choose that mode and enter the number without its last digit. A valid check digit says only that the number is well formed. Compressed 8-digit UPC-E codes must be expanded to 12 digits first.',
  tags: [
    'gtin',
    'upc',
    'ean',
    'ean-13',
    'upc-a',
    'gtin-14',
    'barcode',
    'check digit',
    'checksum',
    'is this barcode number valid',
  ],
  equation: 'check digit = (10 − (Σ wᵢdᵢ mod 10)) mod 10\nwᵢ = 3, 1, 3, 1, … from the right',
  sources: [
    {
      title: 'GS1, How to calculate a check digit manually',
      url: 'https://www.gs1.org/services/how-calculate-check-digit-manually',
    },
  ],
  inputs: {
    code: f.text({
      label: 'Barcode number',
      maxLength: 40,
      help: 'Spaces and hyphens are ignored.',
    }),
    mode: f.choice({
      label: 'Action',
      default: 'validate',
      options: { validate: 'Validate a full number', complete: 'Compute the missing check digit' },
    }),
  },
  outputs: {
    verdict: f.text({ label: 'Result' }),
    valid: f.optional(f.boolean({ label: 'Valid' })),
    checkDigit: f.text({ label: 'Correct check digit' }),
    full: f.text({ label: 'Number with correct check digit' }),
    kind: f.text({ label: 'Format' }),
    gtin14: f.text({ label: 'As 14 digits' }),
  },
  compute: ({ code, mode }) => {
    const d = code
      .trim()
      .replace(/^\(01\)/, '')
      .replace(/[\s-]/g, '');
    check(/^\d+$/.test(d), 'Use digits only.', 'code');
    const add = mode === 'complete';
    const len = d.length + (add ? 1 : 0);
    check(
      KINDS[len],
      add ? 'Enter 7, 11, 12, or 13 digits to complete.' : 'Enter 8, 12, 13, or 14 digits.',
      'code',
    );
    const body = d.slice(0, len - 1);
    const c = digit(body);
    const full = body + c;
    const valid = add ? null : d === full;
    return {
      verdict: add ? full : valid ? 'Valid' : 'Invalid',
      valid,
      checkDigit: c,
      full,
      kind: KINDS[len],
      gtin14: full.padStart(14, '0'),
    };
  },
  examples: [
    {
      title: 'EAN-13',
      inputs: { code: '4006381333931' },
      outputs: { valid: true, kind: 'GTIN-13 (EAN-13)', gtin14: '04006381333931' },
    },
    {
      title: 'UPC-A',
      inputs: { code: '036000291452' },
      outputs: { valid: true, kind: 'GTIN-12 (UPC-A)' },
    },
    {
      title: 'Mistyped digit',
      inputs: { code: '4006381333932' },
      outputs: { valid: false, checkDigit: '1' },
    },
    {
      title: 'Complete an EAN-13',
      inputs: { code: '629104150021', mode: 'complete' },
      outputs: { full: '6291041500213', checkDigit: '3' },
    },
    {
      title: 'EAN-8',
      inputs: { code: '9638507', mode: 'complete' },
      outputs: { full: '96385074' },
    },
    {
      title: 'GTIN-14 case code',
      inputs: { code: '10614141000415' },
      outputs: { valid: true, kind: 'GTIN-14' },
    },
  ],
  refusals: [{ inputs: { code: '12345' }, message: 'Enter 8, 12, 13, or 14' }],
});
