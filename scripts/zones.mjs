// Regenerates the bundled time zone rules from a system zoneinfo folder.
// node scripts/zones.mjs [/usr/share/zoneinfo]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? '/usr/share/zoneinfo';
const FROM = Date.UTC(2025, 0, 1) / 1000 - 2 * 86400;
const TO = Date.UTC(2036, 0, 1) / 1000 + 2 * 86400;
const zi = readFileSync(join(dir, 'tzdata.zi'), 'utf8');
const version = /^# version (\S+)/.exec(zi)[1];
const names = readFileSync(join(dir, 'zone.tab'), 'utf8')
  .split('\n')
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split('\t')[2])
  .sort();
// Zones tied to no place, such as `Etc/GMT+5` and `EST5EDT`, and older names for zones.
const entries = zi.split('\n').map((l) => l.split(' '));
const placed = new Set(names);
const others = entries
  .filter(([k, n]) => k === 'Z' && !placed.has(n) && !['Factory', 'Etc/UTC', 'Etc/GMT'].includes(n))
  .map(([, n]) => n)
  .sort();
const links = entries
  .filter(([k, , n]) => k === 'L' && !placed.has(n) && n !== 'UTC')
  .map(([, to, n]) => [n, to === 'Etc/UTC' || to === 'Etc/GMT' ? 'UTC' : to])
  .concat([
    ['Etc/UTC', 'UTC'],
    ['Etc/GMT', 'UTC'],
  ])
  .sort((a, b) => (a[0] < b[0] ? -1 : 1));

function tzif(b) {
  const counts = (o) => [20, 24, 28, 32, 36, 40].map((k) => b.readUInt32BE(o + k));
  const [g, s, l, t, y, c] = counts(0);
  const o = 44 + t * 5 + y * 6 + c + l * 8 + s + g;
  const [, , , nt, ny, nc] = counts(o);
  let p = o + 44;
  const times = Array.from({ length: nt }, (_, i) => Number(b.readBigInt64BE(p + i * 8)));
  p += nt * 8;
  const idx = [...b.subarray(p, p + nt)];
  p += nt;
  const types = Array.from({ length: ny }, (_, i) => ({
    off: b.readInt32BE(p + i * 6),
    at: b[p + i * 6 + 5],
  }));
  p += ny * 6;
  const chars = b.subarray(p, p + nc);
  for (const ty of types) ty.name = chars.subarray(ty.at, chars.indexOf(0, ty.at)).toString();
  const rule = b.subarray(b.lastIndexOf(10, b.length - 2) + 1, b.length - 1).toString();
  return { rule, list: times.map((at, i) => ({ ...types[idx[i]], at })) };
}

const clock = (t) => {
  const m = /^([+-]?)(\d+)(?::(\d+))?(?::(\d+))?$/.exec(t);
  return (m[1] === '-' ? -1 : 1) * (+m[2] * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0));
};
function posix(src) {
  const [head, a, b] = src.split(',');
  const N = '(<[^>]+>|[A-Za-z]+)';
  const O = '([+-]?[\\d:]+)';
  const m = new RegExp(`^${N}${O}(?:${N}${O}?)?$`).exec(head);
  const std = -clock(m[2]) || 0;
  if (!m[3]) return Object.assign(() => std, { at: () => [] });
  const dst = m[4] ? -clock(m[4]) || 0 : std + 3600;
  const when = (t, y) => {
    const [d, at = '2'] = t.split('/');
    const [mo, w, wd] = d.slice(1).split('.').map(Number);
    const first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
    let day = 1 + ((wd - first + 7) % 7) + (w - 1) * 7;
    if (day > new Date(Date.UTC(y, mo, 0)).getUTCDate()) day -= 7;
    return Date.UTC(y, mo - 1, day) / 1000 + clock(at);
  };
  const at = (y) => [when(a, y) - std, when(b, y) - dst];
  const f = (u) => {
    const y = new Date((u + std) * 1000).getUTCFullYear();
    const [s, e] = at(y);
    return (s < e ? u >= s && u < e : u >= s || u < e) ? dst : std;
  };
  return Object.assign(f, { at });
}

const byRule = new Map();
const otherRules = [];
const history = new Map();
for (const n of [...names, ...others]) {
  const { rule, list } = tzif(readFileSync(join(dir, n)));
  if (!rule) throw new Error(`No rule for ${n}`);
  if (placed.has(n)) byRule.set(rule, [...(byRule.get(rule) ?? []), n]);
  else otherRules.push(`${n} ${rule}`);
  const f = posix(rule);
  const start = list.findLast((x) => x.at <= FROM);
  const inside = list.filter((x) => x.at > FROM && x.at < TO);
  // The listed changes hold up to the last of them. A change the rule makes before then
  // that the list leaves out is a mismatch too.
  const last = list.length ? list[list.length - 1].at : FROM;
  const listed = (u) => list.findLast((x) => x.at <= u)?.off;
  const invented = [];
  for (let y = 2024; y <= 2036; y++)
    for (const u of f.at(y)) if (u > FROM && u < Math.min(TO, last)) invented.push(u);
  const off =
    (start && f(FROM) !== start.off) ||
    inside.some((x, i) => f(x.at) !== x.off || f(x.at - 1) !== (i ? inside[i - 1] : start).off) ||
    invented.some((u) => f(u) !== listed(u));
  if (!off) continue;
  const key = [start, ...inside]
    .map((x, i) => `${i ? Math.round(x.at / 60) : 0}:${x.off / 60}:${x.name}`)
    .join(',');
  history.set(key, [...(history.get(key) ?? []), n]);
}

// One line per rule: `rule Region/City,City Region2/City`.
const lines = [...byRule]
  .sort((a, b) => (a[1][0] < b[1][0] ? -1 : 1))
  .map(([rule, zs]) => {
    const regions = new Map();
    for (const z of zs) {
      const i = z.indexOf('/');
      const r = z.slice(0, i);
      regions.set(r, [...(regions.get(r) ?? []), z.slice(i + 1)]);
    }
    return `${rule} ${[...regions].map(([r, c]) => `${r}/${c.join(',')}`).join(' ')}`;
  });
const past = [...history].map(([k, zs]) => `${zs.join(',')} ${k}`);

writeFileSync(
  'packages/kit/src/lib/zones-data.ts',
  `// Generated by scripts/zones.mjs from the public-domain IANA time zone database.
export const TZ_VERSION = '${version}';
export const TZ_RULES = ${JSON.stringify(lines.join('\n'))};
// Explicit changes, in minutes, for zones the rules above don't describe throughout.
export const TZ_CHANGES = ${JSON.stringify(past.join('\n'))};
// Zones tied to no place: "name rule".
export const TZ_OTHERS = ${JSON.stringify(otherRules.join('\n'))};
// Other names for the zones above: "name=zone".
export const TZ_LINKS = ${JSON.stringify(links.map((l) => l.join('=')).join(' '))};
`,
);
console.log(
  `${names.length} zones, ${others.length} others, ${links.length} links, ${lines.length} rules, ${past.length} with explicit changes`,
);
