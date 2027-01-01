import { runInNewContext } from 'node:vm';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const esc = (format: string, input: string, o = {}) => run(formula, { input, format, ...o }).result;
const un = (format: string, input: string, o = {}) =>
  run(formula, { input, format, direction: 'unescape', ...o }).result;
const no = (format: string, input: string, direction = 'unescape') =>
  refusal(formula, { input, format, direction });

const ALL = ['json', 'javascript', 'csv', 'html', 'xml', 'sql', 'regex', 'shell'];
const SAMPLES = [
  'plain',
  'He said "it\'s $5.00 (a+b)*[c]?"',
  'tab\there\nnew\r\nline\\back',
  '<a href="x">&amp; café 😀</a>',
  "'quoted'",
  '`tick` $\u007bx}',
  ' padded ',
  'a,b;c|d',
  '#~*?^|{}',
];

describe('string escaping', () => {
  it('round-trips every format', () => {
    for (const format of ALL)
      for (const s of SAMPLES)
        for (const quotes of [true, false])
          for (const asciiOnly of [false, true])
            expect(
              un(format, esc(format, s, { quotes, asciiOnly }), {
                form: quotes ? 'quoted' : 'bare',
              }),
            ).toBe(s);
  });

  it('agrees with JSON', () => {
    const ctl = `${Array.from({ length: 128 }, (_, i) => String.fromCharCode(i)).join('')}\ud800x`;
    for (const s of [...SAMPLES, ctl]) {
      expect(esc('json', s)).toBe(JSON.stringify(s));
      expect(un('json', ` ${JSON.stringify(s)}\n`)).toBe(s);
    }
    expect(esc('json', 'é', { asciiOnly: true })).toBe('"\\u00e9"');
    expect(un('json', 'a\\/b')).toBe('a/b');
    expect(no('json', '"a\nb"')).toContain('control');
    expect(no('json', '\\u12')).toContain('four hex');
    expect(no('json', '"abc')).toContain('does not end');
  });

  it('agrees with JavaScript', () => {
    const ctl = `${Array.from({ length: 160 }, (_, i) => String.fromCharCode(i)).join('')}\u2028`;
    for (const s of [...SAMPLES, ctl]) expect(runInNewContext(esc('javascript', s))).toBe(s);
    for (const lit of [
      "'a\\'b\\x41\\v\\0\\q'",
      '"line\\\ncont"',
      '`t\r\nu\\`\\$\u007bx}`',
      "'\\u{1F600}'",
    ])
      expect(un('javascript', lit)).toBe(runInNewContext(lit));
    expect(no('javascript', "'\\101'")).toContain('octal');
    expect(no('javascript', '`$\u007bx}`')).toContain('substitutions');
    expect(no('javascript', '\\u{110000}')).toContain('10FFFF');
  });

  it('handles CSV', () => {
    expect(esc('csv', 'abc', { quotes: false })).toBe('abc');
    expect(esc('csv', 'a;b', { quotes: false, delimiter: 'semicolon' })).toBe('"a;b"');
    expect(un('csv', '"a,""b"""')).toBe('a,"b"');
    expect(no('csv', 'a,b')).toContain('one CSV field');
    expect(no('csv', '"a",b')).toContain('after the closing');
    expect(no('csv', '"a')).toContain('no closing');
    expect(run(formula, { input: '=1+1', format: 'csv' }).note).toContain('formula');
  });

  it('handles HTML', () => {
    expect(esc('html', `<a href='x'>&</a>`)).toBe('&lt;a href=&#39;x&#39;&gt;&amp;&lt;/a&gt;');
    expect(un('html', '&NotEqualTilde;&nbsp;&#x1F600;&#150;&copy 2020 &notit;')).toBe(
      '\u2242\u0338\u00a0😀–© 2020 ¬it;',
    );
    expect(un('html', '&#0;&#xD800;&#x110000;')).toBe('\ufffd\ufffd\ufffd');
    const o = run(formula, {
      input: '&constructor; &bogus;',
      format: 'html',
      direction: 'unescape',
    });
    expect(o.result).toBe('&constructor; &bogus;');
    expect(o.note).toContain('&bogus;');
  });

  it('handles XML', () => {
    expect(esc('xml', `'<"&>'\r`)).toBe('&apos;&lt;&quot;&amp;&gt;&apos;&#13;');
    expect(un('xml', '&#65;&#x42;\r\n')).toBe('AB\n');
    expect(no('xml', '&nbsp;')).toContain('predefined');
    expect(no('xml', '&#1;')).toContain('does not allow');
    expect(no('xml', 'a & b')).toContain('Malformed');
    expect(no('xml', '\u0001', 'escape')).toContain('U+0001');
  });

  it('handles SQL', () => {
    expect(un('sql', "'it''s'")).toBe("it's");
    expect(un('sql', "''x''", { form: 'bare' })).toBe("'x'");
    expect(no('sql', "E'a\\nb'")).toContain('Prefixed');
    expect(no('sql', "'a'b'")).toContain('Lone');
    expect(run(formula, { input: 'a\\b', format: 'sql' }).note).toContain('MySQL');
  });

  it('handles regex', () => {
    const ctl = Array.from({ length: 128 }, (_, i) => String.fromCharCode(i)).join('');
    for (const s of [...SAMPLES, ctl])
      for (const flags of ['', 'u'])
        expect(new RegExp(`^(?:${esc('regex', s)})$`, flags).test(s)).toBe(true);
    expect(un('regex', 'a\\-b\\ \\#\\x41')).toBe('a-b #A');
    expect(no('regex', 'a.c')).toContain('special meaning');
    expect(no('regex', '\\d+')).toContain('not a supported');
  });

  it('handles shell', () => {
    expect(esc('shell', 'file-1.txt')).toBe('file-1.txt');
    expect(esc('shell', '')).toBe("''");
    expect(un('shell', `a'b c'"d\\$e\\n"f\\ g`)).toBe('ab cd$e\\nf g');
    expect(un('shell', '"it\'s"')).toBe("it's");
    expect(un('shell', "''")).toBe('');
    expect(no('shell', 'a b')).toContain('more than one');
    expect(no('shell', '*.txt')).toContain('glob');
    expect(no('shell', 'a;b')).toContain('operator');
    expect(no('shell', "$'a'")).toContain('not supported');
    expect(no('shell', "'abc")).toContain('never closed');
  });

  it('tallies replacements', () => {
    const o = run(formula, { input: 'a\nb\n"' });
    expect(o.changes[0]).toEqual({ from: 'line feed', to: '\\n', count: 2 });
    expect(o.quoted).toBe(true);
  });

  it('uses only regex escapes that JavaScript, PCRE, and Python share', () => {
    expect(esc('regex', 'a\u2028b')).toBe('a\u2028b');
    expect(esc('regex', 'a\vb')).toBe('a\\x0bb');
    const all = `${Array.from({ length: 128 }, (_, i) => String.fromCharCode(i)).join('')}\u0085\u2028\u2029`;
    const pattern = esc('regex', all);
    expect(pattern).not.toMatch(/(?<!\\)(?:\\\\)*\\[vub]/);
    expect(new RegExp(`^(?:${pattern})$`, 'u').test(all)).toBe(true);
    expect(un('regex', pattern)).toBe(all);
  });

  it('keeps unquoted JavaScript output literal inside a template literal', () => {
    const s = '$\u007bprocess.exit(1)}';
    const body = esc('javascript', s, { quotes: false });
    expect(body).toBe('\\$\u007bprocess.exit(1)}');
    expect(runInNewContext(`\`${body}\``)).toBe(s);
    expect(runInNewContext(`\`${esc('javascript', 'cost $', { quotes: false })}{x}\``)).toBe(
      'cost $\u007bx}',
    );
  });
});
