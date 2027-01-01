import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { readStamp, stamp } from './subs';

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
