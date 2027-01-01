import { check, defineFormula, f } from 'formulast';

function digit10(body: string) {
  let s = 0;
  for (let i = 0; i < 9; i++) s += (10 - i) * Number(body[i]);
  const c = (11 - (s % 11)) % 11;
  return c === 10 ? 'X' : String(c);
}
function digit13(body: string) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += (i % 2 ? 3 : 1) * Number(body[i]);
  return String((10 - (s % 10)) % 10);
}

const GROUPS: Record<string, string> = {
  '0': 'English language',
  '1': 'English language',
  '2': 'French language',
  '3': 'German language',
  '4': 'Japan',
  '5': 'Former USSR',
  '7': 'China',
  '81': 'India',
  '82': 'Norway',
  '83': 'Poland',
  '84': 'Spain',
  '85': 'Brazil',
  '87': 'Denmark',
  '88': 'Italy',
  '89': 'South Korea',
  '90': 'Netherlands and Flanders',
  '91': 'Sweden',
  '950': 'Argentina',
  '951': 'Finland',
  '952': 'Finland',
  '957': 'Taiwan',
  '960': 'Greece',
  '963': 'Hungary',
  '968': 'Mexico',
  '970': 'Mexico',
  '972': 'Portugal',
  '981': 'Singapore',
};

function group(isbn: string): string | null {
  const rest = isbn.slice(3);
  if (isbn.startsWith('979')) {
    if (rest.startsWith('8')) return 'United States';
    if (rest.startsWith('10')) return 'France';
    if (rest.startsWith('11')) return 'South Korea';
    if (rest.startsWith('12')) return 'Italy';
    return null;
  }
  for (const len of [1, 2, 3]) {
    const g = GROUPS[rest.slice(0, len)];
    if (g) return g;
  }
  return null;
}

export default defineFormula({
  title: 'ISBN check',
  summary: 'Validates an ISBN-10 or ISBN-13 and converts between the two forms.',
  about:
    'Every published book carries an International Standard Book Number whose last character is a check digit. Older ten-digit ISBNs use a mod-11 check in which X stands for 10; the thirteen-digit form in use since 2007 starts with 978 or 979 and uses alternating weights of 1 and 3. Leave off the final character (9 or 12 digits) to compute it. Only 978 numbers have a ten-digit equivalent. The registration group is shown for some common prefixes.',
  tags: [
    'isbn',
    'isbn-13',
    'isbn-10',
    'book',
    'check digit',
    'checksum',
    'ean',
    'is this isbn valid',
  ],
  equation: 'ISBN-10: Σ (10 − i) × dᵢ ≡ 0 mod 11\nISBN-13: Σ (1 or 3) × dᵢ ≡ 0 mod 10',
  sources: [
    {
      title: 'International ISBN Agency, ISBN Users’ Manual',
      url: 'https://www.isbn-international.org/content/isbn-users-manual',
    },
  ],
  inputs: {
    isbn: f.text({ label: 'ISBN', maxLength: 40, help: 'Hyphens and spaces are ignored.' }),
  },
  outputs: {
    verdict: f.text({ label: 'Result' }),
    valid: f.optional(f.boolean({ label: 'Valid' })),
    kind: f.text({ label: 'Format' }),
    checkDigit: f.text({ label: 'Correct check digit' }),
    isbn13: f.optional(f.text({ label: 'ISBN-13' })),
    isbn10: f.optional(f.text({ label: 'ISBN-10' })),
    region: f.optional(f.text({ label: 'Registration group' })),
  },
  compute: ({ isbn }) => {
    const d = isbn
      .trim()
      .replace(/^isbn(?:-1[03])?:?\s*/i, '')
      .replace(/[\s\-‐–]/g, '')
      .toUpperCase();
    check(
      /^(?:\d{9}[\dX]?|\d{12,13})$/.test(d),
      'Enter 10 or 13 characters, or 9 or 12 to compute the check digit.',
      'isbn',
    );
    const ten = d.length <= 10;
    check(ten || /^97[89]/.test(d), 'An ISBN-13 starts with 978 or 979.', 'isbn');
    check(ten || !d.startsWith('9790'), '979-0 is reserved for printed music (ISMN).', 'isbn');
    const body = d.slice(0, ten ? 9 : 12);
    const c = ten ? digit10(body) : digit13(body);
    const valid = d.length === body.length ? null : d === body + c;
    const ok = valid !== false;
    const b13 = ten ? `978${body}` : body;
    return {
      verdict: valid === null ? `Check digit ${c}` : valid ? 'Valid' : 'Invalid',
      valid,
      kind: ten ? 'ISBN-10' : 'ISBN-13',
      checkDigit: c,
      isbn13: ok ? b13 + digit13(b13) : null,
      isbn10: ok && b13.startsWith('978') ? b13.slice(3) + digit10(b13.slice(3)) : null,
      region: group(b13),
    };
  },
  examples: [
    {
      title: 'ISBN-13',
      inputs: { isbn: '978-0-306-40615-7' },
      outputs: { valid: true, isbn10: '0306406152', region: 'English language' },
    },
    {
      title: 'ISBN-10 ending in X',
      inputs: { isbn: '0-8044-2957-X' },
      outputs: { valid: true, isbn13: '9780804429573' },
    },
    {
      title: 'Wrong check digit',
      inputs: { isbn: '9780306406158' },
      outputs: { valid: false, checkDigit: '7', isbn13: null },
    },
    {
      title: 'Compute the digit',
      inputs: { isbn: '316148410' },
      outputs: { valid: null, checkDigit: 'X', region: 'German language' },
    },
    {
      title: '979 prefix',
      inputs: { isbn: '979-10-90636-07-1' },
      outputs: { valid: true, isbn10: null, region: 'France' },
    },
  ],
  refusals: [{ inputs: { isbn: '1234567890128' }, message: '978 or 979' }],
});
