import { check, refuse } from 'formulast';

export interface Rate {
  /** Frames counted per timecode second. */
  fps: number;
  /** Runs at fps ÷ 1.001. */
  ntsc: boolean;
  /** Frame numbers skipped at the start of most minutes. */
  drop: number;
}

export const RATES: Record<string, [string, Rate]> = {
  r23976: ['23.976 fps', { fps: 24, ntsc: true, drop: 0 }],
  r24: ['24 fps', { fps: 24, ntsc: false, drop: 0 }],
  r25: ['25 fps', { fps: 25, ntsc: false, drop: 0 }],
  r2997df: ['29.97 fps drop frame', { fps: 30, ntsc: true, drop: 2 }],
  r2997ndf: ['29.97 fps non-drop', { fps: 30, ntsc: true, drop: 0 }],
  r30: ['30 fps', { fps: 30, ntsc: false, drop: 0 }],
  r47952: ['47.952 fps', { fps: 48, ntsc: true, drop: 0 }],
  r48: ['48 fps', { fps: 48, ntsc: false, drop: 0 }],
  r50: ['50 fps', { fps: 50, ntsc: false, drop: 0 }],
  r5994df: ['59.94 fps drop frame', { fps: 60, ntsc: true, drop: 4 }],
  r5994ndf: ['59.94 fps non-drop', { fps: 60, ntsc: true, drop: 0 }],
  r60: ['60 fps', { fps: 60, ntsc: false, drop: 0 }],
  r100: ['100 fps', { fps: 100, ntsc: false, drop: 0 }],
  r11988df: ['119.88 fps drop frame', { fps: 120, ntsc: true, drop: 8 }],
  r11988ndf: ['119.88 fps non-drop', { fps: 120, ntsc: true, drop: 0 }],
  r120: ['120 fps', { fps: 120, ntsc: false, drop: 0 }],
};

const perTen = (r: Rate) => r.fps * 600 - r.drop * 9;
export const perDay = (r: Rate) => perTen(r) * 144;
export const seconds = (n: number, r: Rate) => (r.ntsc ? (n * 1001) / (r.fps * 1000) : n / r.fps);

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function writeTimecode(count: number, r: Rate) {
  const n = Math.abs(count);
  const tens = Math.floor(n / perTen(r));
  const rest = n % perTen(r);
  const short = r.fps * 60 - r.drop;
  const extra = rest < r.drop ? 0 : Math.floor((rest - r.drop) / short);
  const label = n + r.drop * (9 * tens + extra);
  const s = Math.floor(label / r.fps);
  const sep = r.drop ? ';' : ':';
  return `${count < 0 ? '-' : ''}${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}${sep}${pad(label % r.fps)}`;
}

const FORM =
  'Enter a timecode such as 01:02:03:04 or a whole number of frames, with + or - between values.';
const MAX_HOURS = 9999;

/** Reads HH:MM:SS:FF (or shorter, filled from the right) or a frame count. */
export function readTimecode(text: string, r: Rate, field: string) {
  const t = text.trim();
  const frames = /^(\d{1,10})\s*f?$/i.exec(t);
  if (frames) {
    const n = +frames[1];
    check(n < perTen(r) * 6 * (MAX_HOURS + 1), `Keep values under ${MAX_HOURS + 1} hours.`, field);
    return n;
  }
  const m = /^((?:\d{1,4}:){1,2}\d{1,4}|\d{1,4})([:;])(\d{1,3})$/.exec(t);
  if (!m) refuse(FORM, field);
  const parts = m[1].split(':').map(Number);
  const [h, min, s] = [0, 0, 0, ...parts].slice(-3);
  const fr = +m[3];
  check(
    m[2] !== ';' || r.drop > 0,
    `“${t}” uses the drop-frame semicolon. Choose a drop-frame rate or use a colon.`,
    field,
  );
  check(min < 60 && s < 60, `Minutes and seconds in “${t}” must be below 60.`, field);
  check(fr < r.fps, `Frames in “${t}” must be from 0 to ${r.fps - 1} at this rate.`, field);
  const minutes = h * 60 + min;
  const n = (minutes * 60 + s) * r.fps + fr - r.drop * (minutes - Math.floor(minutes / 10));
  check(
    !(r.drop && s === 0 && fr < r.drop && min % 10 !== 0),
    `Drop-frame timecode skips “${t}”. The next valid one is ${writeTimecode(n + r.drop - fr, r)}.`,
    field,
  );
  return n;
}

/** Reads a run of signed terms such as "+ 00:01:00:00 - 12". The first sign is optional. */
export function readTerms(text: string, r: Rate, field: string) {
  const t = text.trim().replace(/[−–]/g, '-');
  if (!t) return [];
  const bits = t.split(/([+-])/);
  const terms: number[] = [];
  if (bits[0].trim()) terms.push(readTimecode(bits[0], r, field));
  for (let i = 1; i < bits.length; i += 2) {
    check(bits[i + 1].trim(), 'Enter a value after each + or -.', field);
    const n = readTimecode(bits[i + 1], r, field);
    terms.push(bits[i] === '-' ? -n : n);
  }
  return terms;
}
