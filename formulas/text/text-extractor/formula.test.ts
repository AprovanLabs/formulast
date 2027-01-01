import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const vals = (find: string, text: string, o = {}) =>
  run(formula, { text, find, dedupe: false, ...o }).items.map((i: any) => i.value);
const norms = (find: string, text: string, o = {}) =>
  run(formula, { text, find, dedupe: false, ...o }).items.map((i: any) => i.normal);
const found = (text: string) => run(formula, { text }).items.map((i: any) => i.normal);

describe('text extractor', () => {
  it('finds emails', () => {
    expect(
      vals('email', "'o.neil+x@Sub.Example.CO.UK', <b@c.io>. no@tld a@b..com x@-y.com"),
    ).toEqual(['o.neil+x@Sub.Example.CO.UK', 'b@c.io']);
    expect(norms('email', 'Bob@Example.COM')).toEqual(['Bob@example.com']);
    expect(vals('email', `${'a'.repeat(65)}@example.com`)).toEqual([]);
  });

  it('finds URLs and trims punctuation', () => {
    expect(
      vals(
        'url',
        'See (https://en.wikipedia.org/wiki/Cat_(Unix)). [www.example.com/a], "http://x.io/?a=1&b=2#c"',
      ),
    ).toEqual([
      'https://en.wikipedia.org/wiki/Cat_(Unix)',
      'www.example.com/a',
      'http://x.io/?a=1&b=2#c',
    ]);
    expect(vals('url', 'http:// www. nothing')).toEqual([]);
    expect(norms('url', 'HTTPS://Example.COM/Path')).toEqual(['https://example.com/Path']);
  });

  it('finds valid IPv4 addresses only', () => {
    expect(
      vals(
        'ipv4',
        '0.0.0.0 255.255.255.255. 256.0.0.1 01.2.3.4 1.2.3.4.5 v1.2.3.4 8.8.8.8:53 203.0.113.55:51544',
      ),
    ).toEqual(['0.0.0.0', '255.255.255.255', '8.8.8.8', '203.0.113.55']);
  });

  it('finds dates', () => {
    expect(
      norms(
        'date',
        '2024-02-29 2023-02-29 2025/1/5 31/12/2025 12/31/2025 24.12.2025 2026-01-02T03:04:05Z',
      ),
    ).toEqual(['2024-02-29', '2025-01-05', '2025-12-31', '2025-12-31', '2025-12-24', '2026-01-02']);
    expect(norms('date', 'Sept. 3, 2025; 5th of May 2026; 15-Mar-2024; december 1 2020')).toEqual([
      '2025-09-03',
      '2026-05-05',
      '2024-03-15',
      '2020-12-01',
    ]);
    expect(norms('date', '03/04/2026')).toEqual(['ambiguous: 2026-03-04 or 2026-04-03']);
    expect(norms('date', '03/04/2026', { dateOrder: 'mdy' })).toEqual(['2026-03-04']);
    expect(norms('date', '05/05/2026')).toEqual(['2026-05-05']);
    expect(vals('date', '13/01/2026', { dateOrder: 'mdy' })).toEqual([]);
  });

  it('finds currency amounts', () => {
    expect(
      norms('currency', '$5 -$6.50 $-7 € 8 9£ 10 EUR CHF 11 US$12 12,50 € 1.234.567,89 €'),
    ).toEqual([
      '$5',
      '-$6.5',
      '-$7',
      '8 EUR',
      '9 GBP',
      '10 EUR',
      '11 CHF',
      '12 USD',
      '12.5 EUR',
      '1234567.89 EUR',
    ]);
    expect(norms('currency', '$1.5k $2bn 3 million USD $4 billion')).toEqual([
      '$1500',
      '$2000000000',
      '3000000 USD',
      '$4000000000',
    ]);
    expect(vals('currency', '100 USD 200')).toEqual(['100 USD']);
  });

  it('finds standalone numbers', () => {
    expect(norms('number', '10-20, -5, .5, 3.50, 1,234.50, 007, 1,2,3 and 45%.')).toEqual([
      '10',
      '20',
      '-5',
      '0.5',
      '3.5',
      '1234.5',
      '7',
      '1',
      '2',
      '3',
      '45',
    ]);
    expect(
      vals('number', 'abc12 12kg 10:30 1.2.3 3/4 555-123-4567 $9 2026-01-01 http://a.io/5 #x1'),
    ).toEqual([]);
  });

  it('finds hashtags and mentions', () => {
    expect(vals('hashtag', '#Launch #2026goals #123 a#b &#x41; #café')).toEqual([
      '#Launch',
      '#2026goals',
      '#café',
    ]);
    expect(vals('mention', 'hi @jane.doe, (@bob_1) me@x.com')).toEqual(['@jane.doe', '@bob_1']);
  });

  it('merges, counts, and orders', () => {
    const text = '#b #a\n#A #a #c #c';
    const o = run(formula, { text, order: 'frequent' });
    expect(o.items.map((i: any) => [i.value, i.count, i.line])).toEqual([
      ['#a', 3, 1],
      ['#c', 2, 2],
      ['#b', 1, 1],
    ]);
    expect(run(formula, { text, order: 'alpha' }).list).toBe('#a\n#b\n#c');
    expect(run(formula, { text: 'nothing here' }).found).toBe(0);
  });

  it('limits output', () => {
    const o = run(formula, { text: '1 '.repeat(600), dedupe: false });
    expect(o.items).toHaveLength(500);
    expect(o.note).toContain('600');
    expect(refusal(formula, { text: '1 '.repeat(1600) })).toContain('1500');
  });

  it('reads scale words in any case', () => {
    expect(found('Startup Raises $5 Million in Seed Funding')).toEqual(['$5000000']);
    expect(
      found(
        '$2 Billion; $1.2 Trillion; $5 MILLION; 5 Million USD; $7b; $8Bn; $3-million; $4\u202fThousand; $6 BN',
      ),
    ).toEqual([
      '$2000000000',
      '$1200000000000',
      '$5000000',
      '5000000 USD',
      '$7000000000',
      '$8000000000',
      '$3000000',
      '$4000',
      '$6000000000',
    ]);
    expect(found('$5 more')).toEqual(['$5']);
  });

  it('separates URLs in Markdown links and lists', () => {
    expect(found('See [https://example.com](https://example.com) for details.')).toEqual([
      'https://example.com',
    ]);
    expect(
      found(
        '[https://a.com/x](https://b.com) (https://c.com),https://d.com/p;www.e.org https://f.com?to=https://g.com&a[]=1',
      ),
    ).toEqual([
      'https://a.com/x',
      'https://b.com',
      'https://c.com',
      'https://d.com/p',
      'www.e.org',
      'https://f.com?to=https://g.com&a[]=1',
    ]);
  });

  it('finds IPv4 addresses with a CIDR prefix or in a range', () => {
    expect(found('Allow traffic from 192.168.0.0/16')).toEqual(['192.168.0.0']);
    expect(found('10.0.0.1-10.0.0.9 and 10.1.0.0/255.255.0.0')).toEqual([
      '10.0.0.1',
      '10.0.0.9',
      '10.1.0.0',
      '255.255.0.0',
    ]);
    expect(found('10.0.0.0/99')).toEqual([]);
  });
});
