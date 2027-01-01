import { check, defineFormula, f } from 'formulast';

const map = (text: string, fn: (x: number) => number) =>
  text.replace(/[A-Za-z]/g, (ch) => {
    const o = ch <= 'Z' ? 65 : 97;
    return String.fromCharCode(o + (((fn(ch.charCodeAt(0) - o) % 26) + 26) % 26));
  });

export default defineFormula({
  title: 'Classical ciphers',
  summary: 'Encodes and decodes messages with the Caesar, ROT13, Vigenère, and Atbash ciphers.',
  about:
    'These historical ciphers swap each letter for another. Caesar shifts the whole alphabet by a fixed amount, and ROT13 is the shift of 13 that undoes itself. Vigenère takes a different shift for each letter from a repeated keyword, where A means no shift. Atbash mirrors the alphabet so A becomes Z. Only the letters A to Z change; case, spaces, digits, and punctuation pass through, and the Vigenère keyword advances only on letters. All of these are easy to break and suit puzzles and teaching only.',
  tags: [
    'caesar cipher',
    'rot13',
    'vigenere cipher',
    'atbash',
    'shift cipher',
    'substitution cipher',
    'cryptography',
    'decode',
    'how to decode a caesar cipher',
  ],
  equation: 'Caesar: c = (p + k) mod 26\nVigenère: cᵢ = (pᵢ + kᵢ) mod 26\nAtbash: c = 25 − p',
  inputs: {
    cipher: f.choice({
      label: 'Cipher',
      default: 'caesar',
      options: { caesar: 'Caesar', rot13: 'ROT13', vigenere: 'Vigenère', atbash: 'Atbash' },
    }),
    input: f.text({ label: 'Message', multiline: true, maxLength: 10000 }),
    direction: f.choice({
      label: 'Direction',
      default: 'encode',
      options: { encode: 'Encode', decode: 'Decode' },
      when: { cipher: ['caesar', 'vigenere'] },
    }),
    shift: f.integer({ label: 'Shift', min: 0, max: 25, default: 3, when: { cipher: 'caesar' } }),
    keyword: f.text({
      label: 'Keyword',
      maxLength: 100,
      default: 'LEMON',
      when: { cipher: 'vigenere' },
    }),
    all: f.boolean({
      label: 'Show all 25 shifts',
      default: false,
      when: { cipher: 'caesar', direction: 'decode' },
      help: 'For breaking a message with an unknown shift.',
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    letters: f.integer({ label: 'Letters transformed' }),
    shifts: f.table({
      label: 'Every shift',
      columns: { by: f.integer({ label: 'Shift' }), text: f.text({ label: 'Decoded' }) },
    }),
  },
  compute: ({ cipher, input, direction, shift, keyword, all }) => {
    check(input.length > 0, 'Enter a message.', 'input');
    const sign = direction === 'decode' ? -1 : 1;
    let letters = 0;
    let ks: number[] = [];
    if (cipher === 'vigenere') {
      check(
        /^[A-Za-z]+$/.test(keyword.trim()),
        'Use only the letters A to Z in the keyword.',
        'keyword',
      );
      ks = Array.from(keyword.trim().toUpperCase(), (ch) => ch.charCodeAt(0) - 65);
    }
    const result = map(input, (x) => {
      const i = letters++;
      if (cipher === 'atbash') return 25 - x;
      if (cipher === 'rot13') return x + 13;
      return x + sign * (cipher === 'caesar' ? shift : ks[i % ks.length]);
    });
    const shifts = [];
    if (all) {
      const head = input.length > 120 ? `${input.slice(0, 120)}…` : input;
      for (let by = 1; by < 26; by++) shifts.push({ by, text: map(head, (x) => x - by) });
    }
    return { result, letters, shifts };
  },
  examples: [
    {
      title: 'Caesar shift of 3',
      inputs: { input: 'Meet me at the old bridge at noon.' },
      outputs: { result: 'Phhw ph dw wkh rog eulgjh dw qrrq.' },
    },
    {
      title: 'Decode Caesar',
      inputs: { input: 'Wkh txlfn eurzq ira', direction: 'decode' },
      outputs: { result: 'The quick brown fox' },
    },
    {
      title: 'Try every shift',
      inputs: { input: 'Haahjr ha khdu', direction: 'decode', all: true },
      outputs: {
        shifts: [
          { by: 1, text: 'Gzzgiq gz jgct' },
          { by: 2, text: 'Fyyfhp fy ifbs' },
          { by: 3, text: 'Exxego ex hear' },
          { by: 4, text: 'Dwwdfn dw gdzq' },
          { by: 5, text: 'Cvvcem cv fcyp' },
          { by: 6, text: 'Buubdl bu ebxo' },
          { by: 7, text: 'Attack at dawn' },
          { by: 8, text: 'Zsszbj zs czvm' },
          { by: 9, text: 'Yrryai yr byul' },
          { by: 10, text: 'Xqqxzh xq axtk' },
          { by: 11, text: 'Wppwyg wp zwsj' },
          { by: 12, text: 'Voovxf vo yvri' },
          { by: 13, text: 'Unnuwe un xuqh' },
          { by: 14, text: 'Tmmtvd tm wtpg' },
          { by: 15, text: 'Sllsuc sl vsof' },
          { by: 16, text: 'Rkkrtb rk urne' },
          { by: 17, text: 'Qjjqsa qj tqmd' },
          { by: 18, text: 'Piiprz pi splc' },
          { by: 19, text: 'Ohhoqy oh rokb' },
          { by: 20, text: 'Nggnpx ng qnja' },
          { by: 21, text: 'Mffmow mf pmiz' },
          { by: 22, text: 'Leelnv le olhy' },
          { by: 23, text: 'Kddkmu kd nkgx' },
          { by: 24, text: 'Jccjlt jc mjfw' },
          { by: 25, text: 'Ibbiks ib liev' },
        ],
      },
    },
    {
      title: 'ROT13',
      inputs: { cipher: 'rot13', input: 'Why did the chicken cross the road?' },
      outputs: { result: 'Jul qvq gur puvpxra pebff gur ebnq?' },
    },
    {
      title: 'Vigenère with LEMON',
      inputs: { cipher: 'vigenere', input: 'ATTACKATDAWN' },
      outputs: { result: 'LXFOPVEFRNHR' },
    },
    {
      title: 'Decode Vigenère',
      inputs: {
        cipher: 'vigenere',
        input: 'Wicd qc kx rri mvh zbmbqi yd rmyr.',
        keyword: 'KEY',
        direction: 'decode',
      },
      outputs: { result: 'Meet me at the old bridge at noon.' },
    },
    {
      title: 'Atbash',
      inputs: { cipher: 'atbash', input: 'Wizard' },
      outputs: { result: 'Draziw' },
    },
  ],
  refusals: [
    { inputs: { cipher: 'vigenere', input: 'abc', keyword: 'k3y' }, message: 'letters A to Z' },
  ],
});
