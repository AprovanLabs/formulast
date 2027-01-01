import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { decode, parse, readStamp, stamp } from './subs';

const two =
  '1\r\n00:00:01,000 --> 00:00:03,000\r\nHello\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\nBye\r\n';

describe('subtitle timing', () => {
  it('reads and writes timestamps', () => {
    expect(readStamp('01:02:03,004')).toBe(3723004);
    expect(readStamp('02:03.5')).toBe(123500);
    expect(readStamp('00:61:00.000')).toBeNull();
    expect(stamp(3723004, ',')).toBe('01:02:03,004');
  });

  it('matches webvtt-py for a two-point resync', () => {
    const at = [
      ['01', '10', '13'],
      ['07', '21', '24'],
      ['23', '40', '43'],
      ['41', '05', '08'],
      ['58', '30', '33'],
    ];
    const subtitles = `WEBVTT\n\n${at.map(([m, a, b]) => `00:${m}:${a}.137 --> 00:${m}:${b}.911\nLine`).join('\n\n')}`;
    const o = run(formula, {
      subtitles,
      mode: 'resync',
      firstTo: '72.5',
      secondTo: '00:56:06.250',
    });
    expect(o.cues.map((c: any) => [Math.round(c.start * 1000), Math.round(c.end * 1000)])).toEqual([
      [72500, 76114],
      [427727, 431341],
      [1365105, 1368719],
      [2365678, 2369291],
      [3366250, 3369864],
    ]);
  });

  it('clips and drops subtitles moved before zero', () => {
    const o = run(formula, { subtitles: two, offset: -2 });
    expect(o.cues[0]).toMatchObject({ start: 0, end: 1 });
    const p = run(formula, { subtitles: two, offset: -3.5 });
    expect(p.dropped).toBe(1);
    expect(p.srt).toBe('1\n00:00:00,500 --> 00:00:02,500\nBye\n');
  });

  it('keeps WebVTT extras and moves inline timestamps', () => {
    const subtitles =
      '\ufeffWEBVTT - demo\nKind: captions\n\nSTYLE\n::cue { color: red }\n\na1\n00:01.000 --> 00:04.000 line:0\nOne <00:02.000>two\n\nNOTE end';
    const o = run(formula, { subtitles, offset: 1 });
    expect(o.vtt).toBe(
      'WEBVTT - demo\nKind: captions\n\nSTYLE\n::cue { color: red }\n\na1\n00:00:02.000 --> 00:00:05.000 line:0\nOne <00:00:03.000>two\n\nNOTE end\n',
    );
    const s = run(formula, { subtitles, mode: 'keep', output: 'srt' });
    expect(s.srt).toBe('1\n00:00:01,000 --> 00:00:04,000\nOne two\n');
    expect(s.notes).toContain('do not carry over');
  });

  it('converts markup safely', () => {
    const o = run(formula, {
      subtitles: '1\n00:00:01,000 --> 00:00:03,000\n{\\an8}<font color="red"><B>a < b</B></font>',
      output: 'vtt',
    });
    expect(o.vtt).toContain('<b>a &lt; b</b>');
    expect(o.cues[0].chars).toBe(5);
  });

  it('flags fast, brief, long, and overlapping lines', () => {
    const o = run(formula, {
      subtitles:
        '1\n00:00:05,000 --> 00:00:05,500\nThis line is far too long to read in half a second\n2\n00:00:01,000 --> 00:00:06,000\nSlow',
    });
    expect(o.tooFast).toBe(1);
    expect(o.flagged).toHaveLength(1);
    expect(o.flagged[0].issue).toBe('Too fast, needs 2.5 s; Too brief; Line of 50 chars; Overlaps');
    expect(o.notes).toContain('time order');
  });

  it('splits SRT cues missing a blank line and drops empty spans', () => {
    const o = run(formula, {
      subtitles: `${two.replace('\r\n\r\n', '\r\n')}\n3\n00:00:07,000 --> 00:00:07,000\nGone`,
    });
    expect([o.cueCount, o.dropped]).toEqual([2, 1]);
  });

  const vtt = (body: string) => `WEBVTT\n\n${body}`;
  const texts = (src: string) => parse(src).cues.map((c) => c.text);

  it('keeps lines of spaces inside WebVTT cues', () => {
    const subtitles = 'WEBVTT\n\n00:01.000 --> 00:03.000\n \nhello\n';
    const o = run(formula, { subtitles });
    expect(o.cues).toMatchObject([{ start: 1, end: 3, chars: 5 }]);
    expect(o.vtt).toBe('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n \nhello\n');
    expect(run(formula, { subtitles, output: 'srt' }).srt).toBe(
      '1\n00:00:01,000 --> 00:00:03,000\nhello\n',
    );
  });

  it('round-trips rolling auto-captions', () => {
    const subtitles =
      'WEBVTT\nKind: captions\nLanguage: en\n\n' +
      '00:00:14.330 --> 00:00:17.890 align:start position:0%\n \non<00:00:15.290><c> the</c><00:00:15.470><c> left</c>\n\n' +
      '00:00:17.890 --> 00:00:17.900 align:start position:0%\non the left\n \n\n' +
      '00:00:17.900 --> 00:00:21.040 align:start position:0%\non the left\nwe<00:00:18.080><c> see</c>\n';
    expect(run(formula, { subtitles, mode: 'keep' }).vtt).toBe(subtitles);
    expect(run(formula, { subtitles, offset: 2 }).vtt).toContain('on<00:00:17.290><c> the</c>');
    const s = run(formula, { subtitles, mode: 'keep', output: 'srt' });
    expect(texts(s.srt)).toEqual(['on the left', 'on the left', 'on the left\nwe see']);
  });

  it('reads cues across many arrangements of blank lines', () => {
    for (const gap of [' ', '   ', '\t'])
      for (const eol of ['\n', '\r\n'])
        for (const sep of ['', gap])
          for (const named of [false, true]) {
            const bodies = [
              [gap, 'one'],
              ['two', gap, 'three'],
              ['four', gap, gap, 'five'],
              ['six'],
            ];
            const src = ['WEBVTT', 'Kind: captions', sep, 'NOTE a', gap, 'b', '']
              .concat(
                bodies.flatMap((b, k) => [
                  ...(named ? [`c${k}`] : []),
                  `00:0${k}.000 --> 00:0${k}.500`,
                  ...b,
                  sep,
                ]),
              )
              .concat('NOTE end')
              .join(eol);
            const doc = parse(src);
            expect(doc.cues.map((c) => c.text)).toEqual(bodies.map((b) => b.join('\n')));
            expect(doc.cues.map((c) => c.name)).toEqual(
              named ? ['c0', 'c1', 'c2', 'c3'] : ['', '', '', ''],
            );
            expect(doc.cues[0].before).toEqual([`NOTE a\n${gap}\nb`]);
            const back = run(formula, { subtitles: src, mode: 'keep' }).vtt;
            expect(texts(back)).toEqual(bodies.map((b) => b.join('\n')));
          }
    expect(texts(vtt('00:01.000 --> 00:02.000\na\n00:03.000 --> 00:04.000\nb'))).toEqual([
      'a',
      'b',
    ]);
    expect(texts(vtt('00:01.000 --> 00:02.000\na\n \nNOTE end'))).toEqual(['a']);
    expect(
      texts('1\n00:00:01,000 --> 00:00:02,000\na\n \nb\n \n2\n00:00:03,000 --> 00:00:04,000\nc'),
    ).toEqual(['a\nb', 'c']);
  });

  it('decodes common named character references', () => {
    const o = run(formula, {
      subtitles: 'WEBVTT\n\n00:01.000 --> 00:03.000\nWait&hellip;\n',
      mode: 'keep',
      output: 'srt',
    });
    expect(o.srt).toBe('1\n00:00:01,000 --> 00:00:03,000\nWait…\n');
    expect(o.cues[0].chars).toBe(5);
    // Expected characters from Python's html.unescape.
    const want: Record<string, string> = {
      mdash: '—',
      ndash: '–',
      rsquo: '’',
      ldquo: '“',
      bdquo: '„',
      laquo: '«',
      bull: '•',
      nbsp: '\u00a0',
      eacute: 'é',
      Eacute: 'É',
      szlig: 'ß',
      yuml: 'ÿ',
      frac12: '½',
      sup2: '²',
      copy: '©',
      COPY: '©',
      deg: '°',
      euro: '€',
      pound: '£',
      yen: '¥',
      cent: '¢',
      dollar: '$',
      alpha: 'α',
      Omega: 'Ω',
      sigmaf: 'ς',
      infin: '∞',
      le: '≤',
      ne: '≠',
      minus: '−',
      sum: '∑',
      rarr: '→',
      larr: '←',
      hArr: '⇔',
      trade: '™',
      hearts: '♥',
      amp: '&',
      lt: '<',
      apos: "'",
      lrm: '\u200e',
      rlm: '\u200f',
      scaron: 'š',
    };
    for (const [k, v] of Object.entries(want)) expect(decode(`&${k};`), k).toBe(v);
    expect(decode('&#8212;&#x2014;&#X2014;&#00008212;&#151;&#x1F600;')).toBe('—————😀');
    expect(decode('&#0;&#xD800;&#99999999;')).toBe('\ufffd\ufffd\ufffd');
    expect(decode('&bogus; &constructor; &toString; AT&T &amp;mdash;')).toBe(
      '&bogus; &constructor; &toString; AT&T &mdash;',
    );
  });

  it('carries references between formats', () => {
    const o = run(formula, {
      subtitles: '1\n00:00:01,000 --> 00:00:03,000\nA&nbsp;&mdash;&nbsp;B &amp; C',
      output: 'vtt',
    });
    expect(o.vtt).toContain('A\u00a0—\u00a0B &amp; C');
    expect(o.cues[0].chars).toBe(9);
    const s = run(formula, {
      subtitles: vtt('00:01.000 --> 00:03.000\na&#10;&#10;b'),
      output: 'srt',
    });
    expect(texts(s.srt)).toEqual(['a\nb']);
  });

  it('refuses bad input', () => {
    expect(refusal(formula, { subtitles: 'WEBVTT\n' })).toContain('No subtitles');
    expect(refusal(formula, { subtitles: '1\n00:99:00,000 --> 00:00:01,000\nx' })).toContain(
      'Line 2',
    );
    const idle = run(formula, { subtitles: two, mode: 'resync' });
    expect(idle.stretch).toBe(1);
    expect(idle.notes).toContain('should appear');
    const sync = { subtitles: two, mode: 'resync', firstTo: '2' };
    expect(refusal(formula, { ...sync, secondTo: 'soon' })).toContain('Write the time');
    expect(refusal(formula, { ...sync, secondTo: '1' })).toContain('after the early');
    expect(refusal(formula, { ...sync, secondTo: '100' })).toContain('stretch');
  });
});
