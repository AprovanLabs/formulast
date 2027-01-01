import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const look = (text: string, o: Record<string, unknown> = {}) =>
  run(formula, { text, ...o } as { text: string });
const kinds = (text: string) => look(text).findings.map((f: { kind: string }) => f.kind);

it('classifies hidden characters', () => {
  expect(kinds('a\u0007b\u200bc\u00add\u2066e\u3000f\u2028g\ue000h\ud800i\ufffd')).toEqual([
    'control',
    'invisible',
    'invisible',
    'bidi',
    'space',
    'space',
    'other',
    'other',
    'other',
  ]);
  expect(look('a\tb\r\nc').flagged).toBe(0);
});

it('leaves ordinary joiners and selectors alone', () => {
  for (const t of ['❤️', '👍🏽', '1️⃣', '👩‍💻', '🏳️‍🌈', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', 'می‌خواهم', 'क्\u200dष', '葛\u{e0100}'])
    expect(look(t).flagged, t).toBe(0);
  expect(kinds('a\u200db')).toEqual(['invisible']);
  expect(kinds('a\ufe0f')).toEqual(['invisible']);
  expect(kinds('a\u{e0041}')).toEqual(['invisible']);
});

it('finds look-alikes in context', () => {
  expect(look('привет мир').flagged).toBe(0);
  expect(look('this is \u0441\u043e\u0441\u043e in a sentence').flagged).toBe(4);
  expect(look('the angle α is small').flagged).toBe(0);
  expect(look('p\u0430\u200bypal').mixedCount).toBe(1);
  expect(look('it’s – fine').flagged).toBe(0);
  expect(look('it’s – fine', { typography: true, clean: 'all' }).result).toBe("it's - fine");
  expect(look('日本語のテキストＡ').flagged).toBe(0);
});

it('applies UTS #39 mixed-script detection', () => {
  expect(look('日本語のテキスト').mixedCount).toBe(0);
  expect(look('한국어漢字').mixedCount).toBe(0);
  expect(look('Tシャツ').mixedCount).toBe(0);
  expect(look('한の').mixedCount).toBe(1);
  expect(look('Δx').mixed[0].scripts).toBe('Greek, Latin');
  expect(look('cafe\u0301').mixedCount).toBe(0);
});

it('normalizes after cleaning', () => {
  expect(look('e\u200b\u0301', { clean: 'hidden', form: 'NFC' }).result).toBe('\u00e9');
  expect(look('\u212b', { form: 'NFD' }).result).toBe('A\u030a');
  expect(look('\u2460', { form: 'NFKD' }).result).toBe('1');
  expect(look('a\u00a0b\u2029c', { clean: 'hidden' }).result).toBe('a b\nc');
  expect(look('\u200b', { clean: 'hidden' }).notice).toContain('Nothing is left');
});

it('lists code points and bytes', () => {
  const o = look('é€😀');
  expect(o.characters.map((c: { bytes: string }) => c.bytes)).toEqual([
    'C3 A9',
    'E2 82 AC',
    'F0 9F 98 80',
  ]);
  expect(look('x\n😀\u200b').findings[0]).toMatchObject({ line: 2, column: 2 });
});

it('survives arbitrary code points', () => {
  const r = seeded(3);
  for (let i = 0; i < 40; i++) {
    let t = '';
    for (let j = 0; j < 200; j++)
      t += String.fromCodePoint(Math.floor(r() * (i % 2 ? 0x3000 : 0x110000)));
    look(t, { clean: 'all', form: 'NFKD', typography: true });
  }
  expect(look('\u200b'.repeat(5000)).findings.length).toBe(300);
  expect(refusal(formula, { text: `a${'\u0301'.repeat(201)}` })).toContain('combining');
});

it('flags incomplete or overlong emoji tag sequences', () => {
  const flag = '\u{1f3f4}';
  const tag = '\u{e0067}';
  const end = '\u{e007f}';
  expect(look('\ud83c\udff4\udb40\udc67').findings).toMatchObject([
    { code: 'U+E0067', kind: 'invisible' },
  ]);
  expect(look(`${flag}${tag}x`).flagged).toBe(1);
  expect(look(`${flag}${tag.repeat(7)}${end}`).flagged).toBe(0);
  expect(look(`${flag}${tag.repeat(8)}${end}`).flagged).toBe(9);
  expect(look(`${flag}${end}`).flagged).toBe(1);
  expect(look(`${flag}${tag}${flag}${tag}${end}`).flagged).toBe(1);
  expect(look(`👩${'\u{1f3fd}'.repeat(3)}\u200d💻`).flagged).toBe(1);
});
