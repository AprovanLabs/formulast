import { check, refuse } from 'formulast';

type Token = { pins: number } | 'X' | '/';

/** Reads rolls written as scorecard marks (X 7/ 9-) or as pin counts (10 7 3 9 0). */
export function readRolls(text: string): Token[] {
  const out: Token[] = [];
  for (const word of text.split(/[\s,;|]+/)) {
    if (!word) continue;
    if (word === '10') {
      out.push({ pins: 10 });
      continue;
    }
    for (const ch of word) {
      if (ch >= '0' && ch <= '9') out.push({ pins: Number(ch) });
      else if (ch === 'X' || ch === 'x') out.push('X');
      else if (ch === '/') out.push('/');
      else if (ch === '-' || ch === '–' || ch === '—' || ch === 'F' || ch === 'f')
        out.push({ pins: 0 });
      else
        refuse(
          `“${ch}” isn’t a roll. Use X for a strike, / for a spare, - for a miss, and digits for pins.`,
          'rolls',
        );
    }
  }
  check(out.length > 0, 'Enter at least one roll.', 'rolls');
  return out;
}

export interface Frame {
  frame: number;
  marks: string;
  points: number | null;
  total: number | null;
}

export function scoreGame(tokens: Token[]) {
  const pins: number[] = [];
  const starts: number[] = [];
  const marks: string[] = [];
  let frame = 0; // 0-based
  let inFrame = 0;
  let standing = 10;
  let fresh = true;
  let strikes = 0;
  let spares = 0;
  let open = 0;
  let over = false;

  for (const t of tokens) {
    check(!over, 'The game is already over after ten frames. Remove the extra rolls.', 'rolls');
    const where = `Frame ${frame + 1}`;
    let n: number;
    if (t === 'X') {
      check(fresh, `${where}: a strike needs all ten pins standing. Use / for a spare.`, 'rolls');
      n = 10;
    } else if (t === '/') {
      check(!fresh, `${where}: a spare must follow a roll that left pins standing.`, 'rolls');
      n = standing;
    } else {
      n = t.pins;
      check(
        n <= standing,
        `${where}: only ${standing} ${standing === 1 ? 'pin was' : 'pins were'} standing, so ${n} is too many.`,
        'rolls',
      );
    }
    if (inFrame === 0) {
      starts.push(pins.length);
      marks.push('');
    }
    pins.push(n);
    const cleared = n === standing;
    let mark = n === 0 ? '-' : String(n);
    if (cleared) {
      if (fresh) {
        mark = 'X';
        strikes++;
      } else {
        mark = '/';
        spares++;
      }
    }
    marks[frame] += mark;
    inFrame++;
    standing = cleared ? 10 : standing - n;
    fresh = cleared;
    if (frame < 9) {
      if (inFrame === 2 || cleared) {
        if (!cleared) open++;
        frame++;
        inFrame = 0;
        standing = 10;
        fresh = true;
      }
    } else if (inFrame === 2 && pins[starts[9]] + n < 10) {
      open++;
      over = true;
    } else if (inFrame === 3) over = true;
  }

  const frames: Frame[] = [];
  let total = 0;
  let pending = 0;
  for (let i = 0; i < starts.length; i++) {
    const s = starts[i];
    const need =
      pins[s] === 10 || (pins[s + 1] !== undefined && pins[s] + pins[s + 1] === 10) ? 3 : 2;
    if (s + need > pins.length) {
      pending++;
      frames.push({ frame: i + 1, marks: marks[i], points: null, total: null });
      continue;
    }
    let points = 0;
    for (let k = 0; k < need; k++) points += pins[s + k];
    total += points;
    frames.push({ frame: i + 1, marks: marks[i], points, total });
  }

  // Best finish: knock down every standing pin from here on.
  const rest = pins.slice();
  let best = 0;
  let at = 0;
  for (let i = 0; i < 10; i++) {
    const fill = (k: number, up: number) => {
      if (rest[k] === undefined) rest[k] = up;
      return rest[k];
    };
    const a = fill(at, 10);
    const b = fill(at + 1, a === 10 ? 10 : 10 - a);
    best += a + b;
    if (a + b >= 10) best += fill(at + 2, a === 10 && b < 10 ? 10 - b : 10);
    at += a === 10 ? 1 : 2;
  }

  return { frames, total, pending, strikes, spares, open, over, best };
}
