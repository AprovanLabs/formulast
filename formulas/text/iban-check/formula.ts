import { check, defineFormula, f } from 'formulast';
import data from './countries.json';

const COUNTRIES = data as unknown as Record<string, [string, number]>;

function mod97(s: string) {
  let r = 0;
  for (const ch of s) {
    const v = parseInt(ch, 36);
    r = (r * (v > 9 ? 100 : 10) + v) % 97;
  }
  return r;
}

export default defineFormula({
  title: 'IBAN check',
  summary:
    'Checks that an International Bank Account Number has the right length and check digits.',
  about:
    'An IBAN begins with a two-letter country code and two check digits, followed by the domestic account number. This verifies the length registered for that country and the mod-97 checksum, which catches nearly all typing errors. Lengths come from the SWIFT IBAN registry as of December 2024. A valid result shows the number is well formed; it cannot confirm that the account exists or who owns it. National check digits inside the account number are not tested.',
  tags: [
    'iban',
    'bank account',
    'sepa',
    'mod 97',
    'check digit',
    'checksum',
    'validation',
    'is this iban valid',
  ],
  equation:
    'Move the first four characters to the end and replace A–Z with 10–35.\nvalid when that number mod 97 = 1',
  sources: [
    {
      title: 'SWIFT, IBAN Registry (ISO 13616)',
      url: 'https://www.swift.com/standards/data-standards/iban-international-bank-account-number',
    },
    { title: 'ISO/IEC 7064, Check character systems' },
  ],
  inputs: {
    iban: f.text({ label: 'IBAN', maxLength: 60, help: 'Spaces are ignored.' }),
  },
  outputs: {
    verdict: f.text({ label: 'Result' }),
    valid: f.boolean({ label: 'Valid' }),
    reason: f.text({ label: 'Details' }),
    country: f.optional(f.text({ label: 'Country' })),
    formatted: f.text({ label: 'Print format' }),
    electronic: f.text({ label: 'Electronic format' }),
    bban: f.text({ label: 'Domestic part (BBAN)' }),
  },
  compute: ({ iban }) => {
    const s = iban
      .trim()
      .replace(/^iban[:\s]*/i, '')
      .replace(/[\s-]/g, '')
      .toUpperCase();
    check(
      /^[A-Z]{2}\d{2}[A-Z0-9]{1,30}$/.test(s),
      'An IBAN starts with two letters and two digits, followed by letters and digits.',
      'iban',
    );
    const cc = s.slice(0, 2);
    const entry = Object.hasOwn(COUNTRIES, cc) ? COUNTRIES[cc] : null;
    const kk = Number(s.slice(2, 4));
    let reason = 'Length and check digits are correct.';
    let valid = false;
    if (!entry) reason = `${cc} is not a country code in the IBAN registry.`;
    else if (s.length !== entry[1])
      reason = `The IBAN length for ${entry[0]} is ${entry[1]} characters, but this one has ${s.length}.`;
    else if (kk < 2 || kk > 98 || mod97(s.slice(4) + s.slice(0, 4)) !== 1)
      reason = 'The check digits do not match. Look for a mistyped character.';
    else valid = true;
    return {
      verdict: valid ? 'Valid' : 'Invalid',
      valid,
      reason,
      country: entry ? entry[0] : null,
      formatted: s.replace(/(.{4})(?=.)/g, '$1 '),
      electronic: s,
      bban: s.slice(4),
    };
  },
  examples: [
    {
      title: 'United Kingdom',
      inputs: { iban: 'GB82 WEST 1234 5698 7654 32' },
      outputs: {
        valid: true,
        country: 'United Kingdom',
        electronic: 'GB82WEST12345698765432',
        bban: 'WEST12345698765432',
      },
    },
    {
      title: 'Germany, lowercase',
      inputs: { iban: 'de89370400440532013000' },
      outputs: { valid: true, formatted: 'DE89 3704 0044 0532 0130 00' },
    },
    {
      title: 'Swapped digits',
      inputs: { iban: 'GB82 WEST 1234 5689 7654 32' },
      outputs: {
        valid: false,
        reason: 'The check digits do not match. Look for a mistyped character.',
      },
    },
    {
      title: 'Too short',
      inputs: { iban: 'NL91 ABNA 0417 1643 0' },
      outputs: {
        valid: false,
        reason: 'The IBAN length for Netherlands is 18 characters, but this one has 17.',
      },
    },
    {
      title: 'Country without IBANs',
      inputs: { iban: 'US64 SVBK US6S 3300 9588 79' },
      outputs: { valid: false, country: null },
    },
  ],
  refusals: [{ inputs: { iban: '12345' }, message: 'two letters' }],
});
