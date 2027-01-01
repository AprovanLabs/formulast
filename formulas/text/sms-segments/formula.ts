import { check, defineFormula, f } from 'formulast';

const BASIC = new Set(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà',
);
const EXTENDED = new Set('\f^{}\\[~]|€');
const PLAIN: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '‚': "'",
  '′': "'",
  '“': '"',
  '”': '"',
  '„': '"',
  '″': '"',
  '–': '-',
  '—': '-',
  '−': '-',
  '…': '...',
  '•': '-',
  '\u00a0': ' ',
  '\u2009': ' ',
  '\u202f': ' ',
  '\t': ' ',
};

const gsm = (ch: string) => (BASIC.has(ch) ? 1 : EXTENDED.has(ch) ? 2 : 0);

function pack(chars: string[], toll: boolean) {
  const unicode = chars.some((ch) => !gsm(ch));
  const one = unicode ? 70 : 160;
  const many = (unicode ? 67 : 153) - (toll ? 1 : 0);
  const size = (ch: string) => (unicode ? ch.length : gsm(ch));
  let units = 0;
  for (const ch of chars) units += size(ch);
  const parts: { text: string; used: number }[] = [];
  if (units <= one) parts.push({ text: chars.join(''), used: units });
  else {
    let cur = { text: '', used: 0 };
    for (const ch of chars) {
      const n = size(ch);
      if (cur.used + n > many) {
        parts.push(cur);
        cur = { text: '', used: 0 };
      }
      cur.text += ch;
      cur.used += n;
    }
    parts.push(cur);
  }
  const cap = parts.length > 1 ? many : one;
  return { unicode, units, parts, cap, left: cap - parts[parts.length - 1].used };
}

export default defineFormula({
  title: 'SMS segments',
  summary: 'Finds the encoding of a text message and how many SMS segments it takes to send.',
  about:
    'One SMS carries 140 bytes: 160 characters in the GSM 7-bit alphabet or 70 in 16-bit Unicode. A single character outside the GSM alphabet, such as a curly quote or an emoji, switches the whole message to Unicode. Longer messages are split into segments of 153 or 67, because each part gives up room to a header, and carriers usually bill per segment. Characters like €, [, and { count twice in GSM, and most emoji count twice in Unicode. A two-unit character is never split across segments. Providers that rewrite punctuation or use national language tables may count differently.',
  tags: [
    'sms length',
    'sms character limit',
    'sms segments',
    'gsm-7',
    'ucs-2',
    'text message length',
    'concatenated sms',
    'how many characters in a text',
  ],
  equation:
    'GSM-7: 160 in one segment, 153 per segment when split\nUCS-2: 70 in one segment, 67 per segment when split',
  sources: [
    {
      title: '3GPP TS 23.038, Alphabets and language-specific information',
      url: 'https://www.3gpp.org/DynaReport/23038.htm',
    },
    {
      title: 'Twilio, What is the SMS character limit?',
      url: 'https://www.twilio.com/docs/glossary/what-sms-character-limit',
    },
  ],
  inputs: {
    message: f.text({ label: 'Message', multiline: true, maxLength: 5000 }),
    simplify: f.boolean({
      label: 'Replace curly quotes and dashes',
      default: false,
      help: 'Swaps typographic punctuation for plain equivalents.',
    }),
    price: f.optional(f.money({ label: 'Price per segment', min: 0, max: 100, step: 0.001 })),
    recipients: f.integer({ label: 'Recipients', min: 1, max: 1e9, default: 1, advanced: true }),
    tollFree: f.boolean({
      label: 'US or Canada toll-free sender',
      default: false,
      advanced: true,
      help: 'Split segments hold one character fewer.',
    }),
  },
  outputs: {
    segments: f.integer({ label: 'Segments' }),
    encoding: f.text({ label: 'Encoding' }),
    units: f.integer({ label: 'Length in encoding units' }),
    characters: f.integer({ label: 'Characters' }),
    perSegment: f.integer({ label: 'Capacity per segment' }),
    left: f.integer({ label: 'Room left in last segment' }),
    culprits: f.optional(f.text({ label: 'Characters that force Unicode' })),
    saved: f.optional(f.integer({ label: 'Segments with plain punctuation' })),
    cost: f.optional(f.money({ label: 'Total cost', decimals: 4 })),
    parts: f.table({
      label: 'Segments',
      columns: {
        part: f.integer({ label: 'Part' }),
        used: f.integer({ label: 'Units' }),
        text: f.text({ label: 'Text' }),
      },
    }),
  },
  compute: ({ message, simplify, price, recipients, tollFree }) => {
    check(message.length > 0, 'Enter a message.', 'message');
    const raw = Array.from(message);
    const plain = Array.from(raw.map((ch) => PLAIN[ch] ?? ch).join(''));
    const chars = simplify ? plain : raw;
    const r = pack(chars, tollFree);
    const odd = [...new Set(chars.filter((ch) => !gsm(ch)))];
    const show = (ch: string) =>
      /[\s\p{C}\p{M}]/u.test(ch)
        ? `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`
        : ch;
    const alt = !simplify && r.unicode ? pack(plain, tollFree).parts.length : r.parts.length;
    return {
      segments: r.parts.length,
      encoding: r.unicode ? 'UCS-2 (Unicode)' : 'GSM-7',
      units: r.units,
      characters: chars.length,
      perSegment: r.cap,
      left: r.left,
      culprits: odd.length
        ? odd.slice(0, 20).map(show).join(' ') + (odd.length > 20 ? ' …' : '')
        : null,
      saved: alt < r.parts.length ? alt : null,
      cost: price === null ? null : price * r.parts.length * recipients,
      parts:
        r.parts.length > 1
          ? r.parts.map((p, j) => ({ part: j + 1, used: p.used, text: p.text }))
          : [],
    };
  },
  examples: [
    {
      title: 'Shipping notice',
      inputs: {
        message:
          'Hi Sam, your order #4821 has shipped and should arrive on Thursday between 9am and 1pm. Reply STOP to opt out.',
      },
      outputs: { segments: 1, units: 110, encoding: 'GSM-7', left: 50 },
    },
    {
      title: 'Longer reminder',
      inputs: {
        message:
          'Reminder: your appointment with the design team is confirmed for Friday at 10:30. Please bring your sketches and the signed form. Parking is available behind the building [€5].',
        price: 0.008,
        recipients: 1000,
      },
      outputs: { segments: 2, units: 179, encoding: 'GSM-7', cost: 16 },
    },
    {
      title: 'A curly apostrophe',
      inputs: {
        message:
          'We’re happy to let you know that your table for four is booked for Saturday evening at 7:30.',
      },
      outputs: { segments: 2, units: 92, encoding: 'UCS-2 (Unicode)', saved: 1, culprits: '’' },
    },
    {
      title: 'Same message with plain punctuation',
      inputs: {
        message:
          'We’re happy to let you know that your table for four is booked for Saturday evening at 7:30.',
        simplify: true,
      },
      outputs: { segments: 1, units: 92, encoding: 'GSM-7' },
    },
    {
      title: 'Emoji',
      inputs: { message: 'Happy birthday! 🎉🎂' },
      outputs: { segments: 1, units: 20, encoding: 'UCS-2 (Unicode)' },
    },
    {
      title: 'Toll-free sender',
      inputs: {
        message:
          'Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! Go team! ',
        tollFree: true,
      },
      outputs: { segments: 3, perSegment: 152, units: 306 },
    },
  ],
});
