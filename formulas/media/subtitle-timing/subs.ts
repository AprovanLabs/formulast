import { check, refuse } from 'formulast';
import { C1, entity } from './entities';

export type Format = 'srt' | 'vtt';
export interface Cue {
  name: string;
  start: number;
  end: number;
  extra: string;
  text: string;
  /** Comment blocks that precede this cue. */
  before: string[];
}
export interface Doc {
  format: Format;
  head: string;
  cues: Cue[];
  after: string[];
}

export const MAX_MS = 100 * 3600 * 1000 - 1;
const STAMP = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/;
const TIMING = /^\s*([\d:.,]+)\s*-+>\s*([\d:.,]+)(?:[ \t]+(.*))?$/;

/** Milliseconds in "01:02:03,456", "02:03.456", or "02:03". */
export function readStamp(s: string): number | null {
  const m = STAMP.exec(s.trim());
  if (!m || +m[2] > 59 || +m[3] > 59) return null;
  const ms = m[4] ? +m[4].padEnd(3, '0') : 0;
  return ((+(m[1] ?? 0) * 60 + +m[2]) * 60 + +m[3]) * 1000 + ms;
}

const p2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
export function stamp(ms: number, sep = '.'): string {
  const s = Math.floor(ms / 1000);
  return `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}${sep}${String(ms % 1000).padStart(3, '0')}`;
}

const clip = (s: string) => (s.length > 50 ? `${s.slice(0, 49)}…` : s);

export function parse(src: string): Doc {
  const lines = (src.charCodeAt(0) === 0xfeff ? src.slice(1) : src).split(/\r\n|\r|\n/);
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  const vtt = i < lines.length && /^WEBVTT(?:[ \t]|$)/.test(lines[i]);
  const doc: Doc = { format: vtt ? 'vtt' : 'srt', head: 'WEBVTT', cues: [], after: [] };
  const blank = (k: number) => !lines[k].trim();
  const aside = (l: string) => vtt && /^(NOTE|STYLE|REGION)(?:[ \t]|$)/.test(l);
  /** Whether a new block plainly begins at line k. */
  const opens = (k: number) =>
    k < lines.length &&
    (aside(lines[k]) ||
      lines[k].includes('-->') ||
      (!blank(k) && k + 1 < lines.length && lines[k + 1].includes('-->')));
  if (vtt) {
    const head = [lines[i++].trimEnd()];
    while (i < lines.length && !blank(i) && !lines[i].includes('-->')) head.push(lines[i++]);
    // A cue glued to the header keeps its identifier.
    if (i < lines.length && !blank(i) && head.length > 1 && !head[head.length - 1].includes(':')) {
      head.pop();
      i--;
    }
    doc.head = head.join('\n');
  }
  /** Where the block starting at line k ends. */
  const endOf = (k: number) => {
    let e = k;
    while (e < lines.length) {
      if (!blank(e)) {
        e++;
        continue;
      }
      // WebVTT ends a block only at an empty line, so a line of spaces belongs to the cue.
      // Hand-edited files also use such lines between cues, which is honored when a cue follows.
      let n = e;
      while (n < lines.length && lines[n] !== '' && blank(n)) n++;
      const ended = n === lines.length || lines[n] === '';
      if (ended) return vtt ? n : e;
      if (opens(n)) return e;
      e = n;
    }
    return e;
  };
  let pending: string[] = [];
  while (i < lines.length) {
    if (blank(i)) {
      i++;
      continue;
    }
    const at = i;
    i = endOf(at);
    const block = lines.slice(at, i);
    if (aside(block[0]) && !block.some((l) => l.includes('-->'))) {
      pending.push(block.join('\n').trimEnd());
      continue;
    }
    let k = 0;
    while (k < block.length) {
      let t = k;
      if (!block[k].includes('-->') && k + 1 < block.length && block[k + 1].includes('-->')) t++;
      const m = TIMING.exec(block[t]);
      const start = m ? readStamp(m[1]) : null;
      const end = m ? readStamp(m[2]) : null;
      if (!m || start === null || end === null)
        refuse(
          `Line ${at + t + 1}: expected a timing line such as "00:01:02,500 --> 00:01:04,000", found "${clip(block[t].trim())}".`,
          'subtitles',
        );
      let e = t + 1;
      // A timing line ends the cue before it, in WebVTT by rule and in SRT by habit.
      while (e < block.length) {
        if (TIMING.test(block[e])) break;
        if (
          !vtt &&
          /^\s*\d+\s*$/.test(block[e]) &&
          e + 1 < block.length &&
          TIMING.test(block[e + 1])
        )
          break;
        e++;
      }
      const body = block.slice(t + 1, e);
      doc.cues.push({
        name: t > k ? block[k].trim() : '',
        start,
        end,
        extra: (m[3] ?? '').trim(),
        text: (vtt
          ? body.map((l) => l.trimEnd() || l)
          : body.filter((l) => l.trim()).map((l) => l.trimEnd())
        ).join('\n'),
        before: pending,
      });
      pending = [];
      k = e;
    }
  }
  doc.after = pending;
  check(doc.cues.length, 'No subtitles found. Paste SRT or WebVTT text.', 'subtitles');
  return doc;
}

export const decode = (s: string) =>
  s.includes('&')
    ? s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]{1,31});/gi, (all, e: string) => {
        if (e[0] !== '#') return entity(e) ?? all;
        let n = /x/i.test(e[1]) ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
        if (!(n > 0 && n <= 0x10ffff) || (n >= 0xd800 && n <= 0xdfff)) return '\ufffd';
        if (n >= 128 && n < 160) n = C1[n - 128];
        return n < 32 && n !== 9 && n !== 10 && n !== 13 ? all : String.fromCodePoint(n);
      })
    : s;
const encode = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[.\s][^<>]*)?)>|<\d[\d:.]*>/g;
const ASS = /\{\\[^{}]*\}/g;
const basic = (tag: string) => tag === 'b' || tag === 'i' || tag === 'u';

/** Rewrites text between formats, keeping bold, italic, and underline. */
export function convert(text: string, from: Format, to: Format): string {
  if (from === to) return text;
  const src = from === 'srt' ? text.replace(ASS, '') : text;
  const plain = from === 'srt' ? (s: string) => encode(decode(s)) : decode;
  let out = '';
  let at = 0;
  for (const m of src.matchAll(TAG)) {
    out += plain(src.slice(at, m.index));
    const tag = (m[2] ?? '').toLowerCase();
    if (basic(tag)) out += `<${m[1]}${tag}>`;
    at = m.index + m[0].length;
  }
  out += plain(src.slice(at));
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

/** The characters a viewer reads, line by line. */
export function visible(text: string, from: Format): string[] {
  let s = text.includes('<') ? text.replace(TAG, '') : text;
  if (from === 'srt' && s.includes('{\\')) s = s.replace(ASS, '');
  s = decode(s);
  return s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

export const length = (s: string) => {
  let n = s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xdc00 && c <= 0xdfff) n--;
  }
  return n;
};

export function retimeInline(text: string, map: (ms: number) => number, c: Cue): string {
  if (!text.includes('<')) return text;
  return text.replace(/<(\d[\d:.]*)>/g, (all, t: string) => {
    const ms = readStamp(t);
    if (ms === null) return all;
    const to = map(ms);
    return to > c.start && to < c.end ? `<${stamp(to)}>` : '';
  });
}

export function write(doc: Doc, cues: Cue[], to: Format): string {
  const same = doc.format === to;
  const out: string[] = [];
  if (to === 'vtt') out.push(same ? doc.head : 'WEBVTT');
  cues.forEach((c, i) => {
    if (same) for (const b of c.before) out.push(b);
    const sep = to === 'srt' ? ',' : '.';
    const time = `${stamp(c.start, sep)} --> ${stamp(c.end, sep)}${same && c.extra ? ` ${c.extra}` : ''}`;
    const text = convert(c.text, doc.format, to);
    const head = to === 'srt' ? `${i + 1}\n${time}` : same && c.name ? `${c.name}\n${time}` : time;
    out.push(text ? `${head}\n${text}` : head);
  });
  if (same) for (const b of doc.after) out.push(b);
  return `${out.join('\n\n')}\n`;
}
