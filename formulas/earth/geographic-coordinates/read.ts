type Fail = (m: string) => never;

interface Angle {
  value: number;
  axis: 'lat' | 'lon' | null;
}

interface Num {
  v: number;
  neg: boolean;
  signed: boolean;
  frac: boolean;
  /** 0 degrees, 1 minutes, 2 seconds, or -1 unmarked. */
  unit: number;
  text: string;
}

const isHemi = (c: string) => c === 'N' || c === 'S' || c === 'E' || c === 'W';

function normalize(s: string): string {
  return s
    .toUpperCase()
    .replace(/[−–]/g, '-')
    .replace(/[º˚]/g, '°')
    .replace(/''|′′|[”“″]/g, '"')
    .replace(/[‘’′´`]/g, "'");
}

type Tok = { t: 'n'; s: string } | { t: 'u'; u: number } | { t: 'h'; h: string } | { t: 'sep' };

function tokens(src: string, fail: Fail): Tok[] {
  const s = normalize(src);
  const out: Tok[] = [];
  const re = /\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)|[°'":,;/|NSEW]|DEG(?![A-Z]))/y;
  let i = 0;
  const end = s.trimEnd().length;
  while (i < end) {
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) {
      const rest = s.slice(i).trim();
      return fail(
        `has unexpected text “${rest.slice(0, 12)}”. Write coordinates like 40.7128, -74.0060 or 40°42'46"N 74°0'22"W.`,
      );
    }
    i = re.lastIndex;
    const g = m[1];
    if (g === '°' || g === 'DEG') out.push({ t: 'u', u: 0 });
    else if (g === "'") out.push({ t: 'u', u: 1 });
    else if (g === '"') out.push({ t: 'u', u: 2 });
    else if (g === ':') out.push({ t: 'u', u: -1 });
    else if (',;/|'.includes(g)) out.push({ t: 'sep' });
    else if (isHemi(g)) out.push({ t: 'h', h: g });
    else out.push({ t: 'n', s: g });
  }
  return out;
}

function angle(ts: Tok[], fail: Fail): Angle {
  let hemi = '';
  const nums: Num[] = [];
  for (let i = 0; i < ts.length; i++) {
    const t = ts[i];
    if (t.t === 'h') {
      if (hemi || (i !== 0 && i !== ts.length - 1)) fail('has a misplaced N, S, E, or W.');
      hemi = t.h;
    } else if (t.t === 'n') {
      if (nums.length === 3) fail('has more than three numbers in one angle.');
      const signed = t.s[0] === '-' || t.s[0] === '+';
      if (signed && nums.length) fail('has a sign on minutes or seconds.');
      nums.push({
        v: Math.abs(Number(t.s)),
        neg: t.s[0] === '-',
        signed,
        frac: t.s.includes('.'),
        unit: -1,
        text: t.s,
      });
    } else if (t.t === 'u') {
      const prev = nums[nums.length - 1];
      if (!prev || ts[i - 1].t !== 'n') fail('has a misplaced degree, minute, or second mark.');
      if (t.u === -1) {
        if (ts[i + 1]?.t !== 'n') fail('has a misplaced colon.');
        continue;
      }
      if (t.u !== nums.length - 1) fail('has degree, minute, and second marks out of order.');
      prev.unit = t.u;
    }
  }
  if (!nums.length) fail('is missing an angle.');
  let v = 0;
  nums.forEach((n, k) => {
    if (n.text.length > 30) fail('has a number that is too long.');
    if (k < nums.length - 1 && n.frac)
      fail('puts a decimal point before the last part of an angle.');
    if (k > 0 && n.v >= 60)
      fail(`has ${n.text} ${k === 1 ? 'minutes' : 'seconds'}; use less than 60.`);
    v += n.v / 60 ** k;
  });
  if (hemi && nums[0].signed) fail('uses both a sign and a hemisphere letter on one angle.');
  const neg = nums[0].neg || hemi === 'S' || hemi === 'W';
  return {
    value: neg ? -v : v,
    axis: hemi ? (hemi === 'N' || hemi === 'S' ? 'lat' : 'lon') : null,
  };
}

/** Splits unmarked or marked numbers into two angles without separators. */
function halves(ts: Tok[], fail: Fail): [Tok[], Tok[]] {
  const starts: number[] = [];
  ts.forEach((t, i) => {
    if (t.t === 'n') starts.push(i);
  });
  const deg = starts.filter((i) => {
    const u = ts[i + 1];
    return u?.t === 'u' && u.u === 0;
  });
  let cut = -1;
  if (deg.length === 2 && deg[0] === starts[0]) cut = deg[1];
  else if (!deg.length && (starts.length === 2 || starts.length === 4 || starts.length === 6))
    cut = starts[starts.length / 2];
  if (cut < 0) return fail('needs two angles. Separate latitude and longitude with a comma.');
  return [ts.slice(0, cut), ts.slice(cut)];
}

export function readPair(src: string, lonFirst: boolean, fail: Fail): [number, number] {
  const ts = tokens(src, fail);
  const seps = ts.filter((t) => t.t === 'sep').length;
  const hs: number[] = [];
  ts.forEach((t, i) => {
    if (t.t === 'h') hs.push(i);
  });
  let parts: [Tok[], Tok[]];
  if (seps > 1)
    return fail(
      'has too many separators. Use one comma between the two angles and a point for decimals.',
    );
  if (seps === 1) {
    const k = ts.findIndex((t) => t.t === 'sep');
    parts = [ts.slice(0, k), ts.slice(k + 1)];
  } else if (hs.length === 2) {
    if (hs[0] === 0) parts = [ts.slice(0, hs[1]), ts.slice(hs[1])];
    else if (hs[1] === ts.length - 1) parts = [ts.slice(0, hs[0] + 1), ts.slice(hs[0] + 1)];
    else return fail('mixes hemisphere letters before and after the angles.');
  } else if (hs.length) return fail('needs a hemisphere letter on both angles or on neither.');
  else parts = halves(ts, fail);
  const a = angle(parts[0], fail);
  const b = angle(parts[1], fail);
  let lat: number;
  let lon: number;
  if (a.axis || b.axis) {
    if (!a.axis || !b.axis) return fail('needs a hemisphere letter on both angles or on neither.');
    if (a.axis === b.axis) return fail('gives two latitudes or two longitudes.');
    [lat, lon] = a.axis === 'lat' ? [a.value, b.value] : [b.value, a.value];
  } else [lat, lon] = lonFirst ? [b.value, a.value] : [a.value, b.value];
  if (Math.abs(lat) > 90)
    fail(
      `has latitude ${Number(lat.toFixed(6))}, outside -90 to 90.${a.axis ? '' : ' Check the order of the pair.'}`,
    );
  if (Math.abs(lon) > 180) fail(`has longitude ${Number(lon.toFixed(6))}, outside -180 to 180.`);
  return [lat, lon];
}

const pad = (s: string, w: number) => s.padStart(w, '0');
const side = (v: number, axis: 0 | 1) => (v < 0 ? 'SW' : 'NE')[axis];

export function fixed(v: number, d: number): string {
  const s = v.toFixed(d);
  return Number(s) === 0 ? (0).toFixed(d) : s;
}

/** d decimals on the seconds. */
export function toDms(v: number, axis: 0 | 1, d: number): string {
  const k = 10 ** d;
  const t = Math.round(Math.abs(v) * 3600 * k);
  const deg = Math.floor(t / (3600 * k));
  const min = Math.floor(t / (60 * k)) % 60;
  const sec = ((t % (60 * k)) / k).toFixed(d);
  return `${deg}°${pad(String(min), 2)}'${pad(sec, d ? d + 3 : 2)}"${side(t ? v : 0, axis)}`;
}

/** d decimals on the minutes. */
export function toDdm(v: number, axis: 0 | 1, d: number): string {
  const k = 10 ** d;
  const t = Math.round(Math.abs(v) * 60 * k);
  const deg = Math.floor(t / (60 * k));
  const min = ((t % (60 * k)) / k).toFixed(d);
  return `${deg}°${pad(min, d ? d + 3 : 2)}'${side(t ? v : 0, axis)}`;
}
