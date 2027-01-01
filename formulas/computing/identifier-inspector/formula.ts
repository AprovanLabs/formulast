import { check, defineFormula, f, fromDayNumber, type JsonObject, refuse } from 'formulast';
import { parseHex, toHex, utf8 } from 'formulast/lib/bytes';
import { md5, sha1 } from '../_shared/w1-enc-hash';

type Part = { field: string; bits: number; value: string };
interface Decoded {
  kind: string;
  canonical: string;
  ms: number | null;
  time: string | null;
  parts: Part[];
  data: JsonObject;
  note: string | null;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** ISO 8601 UTC time. `extra` holds further fraction digits after the milliseconds. */
function isoTime(ms: number, extra = ''): string {
  const day = Math.floor(ms / 86400000);
  const rest = ms - day * 86400000;
  let date = fromDayNumber(day);
  if (date.length > 10) date = `+${date.padStart(12, '0')}`;
  const s = Math.floor(rest / 1000);
  return `${date}T${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}.${pad(rest % 1000, 3)}${extra}Z`;
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const DASHED = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The 32 lowercase hex digits of a UUID, or null. */
function readUuid(text: string): string | null {
  let t = text.trim();
  if (/^urn:uuid:/i.test(t)) {
    t = t.slice(9);
    if (!DASHED.test(t)) return null;
  } else if (t.startsWith('{') && t.endsWith('}')) {
    t = t.slice(1, -1);
    if (!DASHED.test(t)) return null;
  } else if (!DASHED.test(t) && !/^[0-9a-f]{32}$/i.test(t)) return null;
  return t.replace(/-/g, '').toLowerCase();
}

const dash = (h: string) =>
  `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;

function toUlid(n: bigint): string {
  let out = '';
  for (let i = 0; i < 26; i++) {
    out = CROCKFORD[Number(n & 31n)] + out;
    n >>= 5n;
  }
  return out;
}

const VERSIONS = [
  '',
  'time-based',
  'DCE Security',
  'name-based, MD5',
  'random',
  'name-based, SHA-1',
  'reordered time',
  'Unix time',
  'custom',
];

const hexOf = (n: bigint, bits: number) => `0x${n.toString(16).padStart(Math.ceil(bits / 4), '0')}`;

function decodeUuid(h: string): Decoded {
  const n = BigInt(`0x${h}`);
  const bits = (from: number, len: number) =>
    (n >> BigInt(128 - from - len)) & ((1n << BigInt(len)) - 1n);
  const canonical = dash(h);
  const out: Decoded = {
    kind: 'UUID',
    canonical,
    ms: null,
    time: null,
    parts: [],
    data: { format: 'uuid', canonical, integer: n.toString(), asUlid: toUlid(n) },
    note: null,
  };
  const v = Number(bits(64, 4));
  const variant =
    v < 8
      ? 'NCS (reserved)'
      : v < 12
        ? 'RFC 9562'
        : v < 14
          ? 'Microsoft (reserved)'
          : 'Future (reserved)';
  out.data.variant = variant;
  out.data.version = null;
  if (h === '0'.repeat(32) || h === 'f'.repeat(32)) {
    const nil = h[0] === '0';
    out.kind = nil ? 'Nil UUID' : 'Max UUID';
    out.note = `The ${out.kind} has every bit set to ${nil ? 0 : 1} and carries no version or time.`;
    out.parts.push({ field: 'All bits', bits: 128, value: nil ? '0' : '1' });
    return out;
  }
  if (v < 8 || v > 11) {
    out.kind = `UUID, ${variant} variant`;
    out.note =
      'RFC 9562 defines versions and timestamps only for its own variant, so no further fields are read.';
    const w = v < 8 ? 1 : 3;
    out.parts.push({ field: 'Variant', bits: w, value: variant });
    return out;
  }
  const ver = Number(bits(48, 4));
  out.data.version = ver;
  const add = (field: string, from: number, len: number, decimal = false) => {
    const x = bits(from, len);
    out.parts.push({ field, bits: len, value: decimal ? x.toString() : hexOf(x, len) });
    out.data[field] = decimal ? Number(x) : hexOf(x, len);
    return x;
  };
  const version = () => out.parts.push({ field: 'ver', bits: 4, value: String(ver) });
  const mark = () => out.parts.push({ field: 'var', bits: 2, value: '0b10' });
  if (ver < 1 || ver > 8) {
    out.kind = `UUID, unused version ${ver}`;
    out.note = `RFC 9562 leaves version ${ver} unused, so no fields are read.`;
    version();
    mark();
    return out;
  }
  out.kind = `UUID v${ver} (${VERSIONS[ver]})`;
  const gregorian = (t: bigint) => {
    const u = t - 122192928000000000n;
    let ms = u / 10000n;
    let rem = u % 10000n;
    if (rem < 0n) {
      rem += 10000n;
      ms -= 1n;
    }
    out.ms = Number(ms);
    out.time = isoTime(out.ms, pad(Number(rem), 4));
    out.data.gregorianTicks = t.toString();
    mark();
    add('clock_seq', 66, 14, true);
    const node = add('node', 80, 48);
    const random = (node >> 40n) & 1n;
    out.data.nodeIsRandom = random === 1n;
    out.note = random
      ? 'The multicast bit of the node is set, which marks a randomly generated node.'
      : 'The multicast bit of the node is clear, so the node may be a MAC address.';
  };
  const three = (a: string, b: string, c: string) => {
    add(a, 0, 48);
    version();
    add(b, 52, 12);
    mark();
    add(c, 66, 62);
  };
  if (ver === 1) {
    const lo = add('time_low', 0, 32);
    const mid = add('time_mid', 32, 16);
    version();
    gregorian((add('time_high', 52, 12) << 48n) | (mid << 32n) | lo);
  } else if (ver === 6) {
    const hi = add('time_high', 0, 32);
    const mid = add('time_mid', 32, 16);
    version();
    gregorian((hi << 28n) | (mid << 12n) | add('time_low', 52, 12));
  } else if (ver === 7) {
    out.ms = Number(add('unix_ts_ms', 0, 48, true));
    out.time = isoTime(out.ms);
    version();
    add('rand_a', 52, 12);
    mark();
    add('rand_b', 66, 62);
  } else if (ver === 2) {
    version();
    mark();
    out.note =
      'Version 2 is reserved for DCE Security UUIDs, whose layout RFC 9562 does not define.';
  } else if (ver === 3) three('md5_high', 'md5_mid', 'md5_low');
  else if (ver === 4) three('random_a', 'random_b', 'random_c');
  else if (ver === 5) three('sha1_high', 'sha1_mid', 'sha1_low');
  else {
    three('custom_a', 'custom_b', 'custom_c');
    out.note = 'Version 8 fields are defined by whoever made the UUID.';
  }
  if (ver >= 3 && ver <= 5) out.note = `Version ${ver} UUIDs carry no timestamp.`;
  return out;
}

function decodeUlid(t: string): Decoded {
  const s = t.toUpperCase();
  check(/^[0-9a-z]{26}$/i.test(t), 'A ULID is 26 characters long.', 'identifier');
  let n = 0n;
  for (const c of s) {
    const d = CROCKFORD.indexOf(c);
    check(
      d >= 0,
      `"${c}" is not in the ULID alphabet, which leaves out I, L, O, and U.`,
      'identifier',
    );
    n = (n << 5n) | BigInt(d);
  }
  check(
    n < 1n << 128n,
    'A ULID must start with a digit from 0 to 7 to fit in 128 bits.',
    'identifier',
  );
  const ms = Number(n >> 80n);
  const rand = hexOf(n & ((1n << 80n) - 1n), 80);
  const asUuid = dash(n.toString(16).padStart(32, '0'));
  return {
    kind: 'ULID',
    canonical: s,
    ms,
    time: isoTime(ms),
    parts: [
      { field: 'timestamp', bits: 48, value: String(ms) },
      { field: 'randomness', bits: 80, value: rand },
    ],
    data: { format: 'ulid', canonical: s, integer: n.toString(), asUuid, randomness: rand },
    note: null,
  };
}

function decodeObjectId(t: string): Decoded {
  const wrapped = /^ObjectId\((["'])([0-9a-f]{24})\1\)$/.exec(t);
  const s = (wrapped ? wrapped[2] : t).toLowerCase();
  check(/^[0-9a-f]{24}$/.test(s), 'An ObjectId is 24 hex digits.', 'identifier');
  const secs = parseInt(s.slice(0, 8), 16);
  const rand = `0x${s.slice(8, 18)}`;
  const counter = parseInt(s.slice(18), 16);
  return {
    kind: 'MongoDB ObjectId',
    canonical: s,
    ms: secs * 1000,
    time: isoTime(secs * 1000),
    parts: [
      { field: 'timestamp', bits: 32, value: String(secs) },
      { field: 'random', bits: 40, value: rand },
      { field: 'counter', bits: 24, value: String(counter) },
    ],
    data: { format: 'objectid', canonical: s, seconds: secs, random: rand, counter },
    note: 'Older drivers stored a machine and process number where the random value sits.',
  };
}

function decodeSnowflake(t: string, discord: boolean): Decoded {
  check(/^\d{1,20}$/.test(t), 'A Snowflake ID is a decimal whole number.', 'identifier');
  const n = BigInt(t);
  check(
    n < 1n << (discord ? 64n : 63n),
    `That number is too large for a ${discord ? '64-bit Discord' : '63-bit Twitter'} Snowflake ID.`,
    'identifier',
  );
  const offset = Number(n >> 22n);
  const ms = offset + (discord ? 1420070400000 : 1288834974657);
  const names = discord
    ? ['worker_id', 'process_id', 'increment']
    : ['datacenter_id', 'worker_id', 'sequence'];
  const vals = [Number((n >> 17n) & 31n), Number((n >> 12n) & 31n), Number(n & 4095n)];
  const format = discord ? 'discord' : 'twitter';
  const data: JsonObject = { format, canonical: n.toString(), offsetMs: offset };
  names.forEach((k, i) => {
    data[k] = vals[i];
  });
  return {
    kind: `${discord ? 'Discord' : 'Twitter'} Snowflake`,
    canonical: n.toString(),
    ms,
    time: isoTime(ms),
    parts: [
      { field: 'timestamp', bits: discord ? 42 : 41, value: String(offset) },
      { field: names[0], bits: 5, value: String(vals[0]) },
      { field: names[1], bits: 5, value: String(vals[1]) },
      { field: names[2], bits: 12, value: String(vals[2]) },
    ],
    data,
    note: null,
  };
}

const SPACES = { dns: '0', url: '1', oid: '2', x500: '4' };

function nameUuid(space: string, name: string, ver: 3 | 5): string {
  for (const ch of name) {
    const c = ch.charCodeAt(0);
    check(
      ch.length === 2 || c < 0xd800 || c > 0xdfff,
      'The name holds an unpaired surrogate, which has no UTF-8 form.',
      'name',
    );
  }
  const data = [...parseHex(space), ...utf8(name)];
  const b = (ver === 3 ? md5(data) : sha1(data)).slice(0, 16);
  b[6] = (b[6] & 0x0f) | (ver << 4);
  b[8] = (b[8] & 0x3f) | 0x80;
  return toHex(b);
}

const MAKING = { mode: ['v5', 'v3'] };

export default defineFormula({
  title: 'Identifier inspector',
  summary:
    'Decodes the type, fields, and timestamp of a UUID, ULID, ObjectId, or Snowflake, and makes name-based UUIDs.',
  about:
    'Reads one identifier. UUIDs follow RFC 9562 and may be written with hyphens, as 32 bare hex digits, in braces, or as urn:uuid:. Timestamps are decoded for versions 1, 6, and 7 of the RFC 9562 variant. Version 2 is identified but its layout lies outside RFC 9562. ULIDs use the strict Crockford alphabet, and ObjectIds use the current MongoDB layout. Snowflake IDs look like any integer, so choose the Twitter or Discord layout yourself. Times are UTC, and years past 9999 use the expanded ISO 8601 form. Name-based UUIDs (v3 with MD5, v5 with SHA-1) hash the namespace and the exact UTF-8 bytes of the name, without lowercasing or trimming. Random identifiers are not generated.',
  tags: [
    'uuid decoder',
    'uuid timestamp',
    'uuid v7',
    'uuid v5',
    'guid',
    'ulid',
    'objectid',
    'snowflake id',
    'identifiers',
    'when was this uuid created',
  ],
  sources: [
    {
      title: 'RFC 9562, Universally Unique IDentifiers (UUIDs)',
      url: 'https://www.rfc-editor.org/rfc/rfc9562',
    },
    { title: 'ULID specification', url: 'https://github.com/ulid/spec' },
    {
      title: 'MongoDB manual, ObjectId()',
      url: 'https://www.mongodb.com/docs/manual/reference/method/objectid/',
    },
    {
      title: 'Twitter Snowflake IdWorker',
      url: 'https://github.com/twitter-archive/snowflake/tree/snowflake-2010',
    },
    {
      title: 'Discord developer docs, Snowflakes',
      url: 'https://docs.discord.com/developers/reference#snowflakes',
    },
  ],
  headline: { mode: { v5: 'generated', v3: 'generated' } },
  inputs: {
    mode: f.choice({
      label: 'Action',
      default: 'decode',
      options: {
        decode: 'Decode an identifier',
        v5: 'Make a name-based UUID v5 (SHA-1)',
        v3: 'Make a name-based UUID v3 (MD5)',
      },
    }),
    identifier: f.text({
      label: 'Identifier',
      default: '',
      maxLength: 100,
      when: { mode: 'decode' },
    }),
    format: f.choice({
      label: 'Format',
      default: 'auto',
      when: { mode: 'decode' },
      help: 'Detection recognizes UUID, ULID, and ObjectId. Pick a Snowflake layout to decode one.',
      options: {
        auto: 'Detect',
        uuid: 'UUID',
        ulid: 'ULID',
        objectid: 'MongoDB ObjectId',
        twitter: 'Snowflake (Twitter)',
        discord: 'Snowflake (Discord)',
      },
    }),
    name: f.text({
      label: 'Name',
      default: '',
      maxLength: 2000,
      when: MAKING,
      help: 'Hashed exactly as typed, including case and spaces.',
    }),
    namespace: f.choice({
      label: 'Namespace',
      default: 'dns',
      when: MAKING,
      options: { dns: 'DNS', url: 'URL', oid: 'OID', x500: 'X.500 DN', custom: 'Custom UUID' },
    }),
    customNamespace: f.text({
      label: 'Custom namespace UUID',
      default: '',
      maxLength: 100,
      when: { ...MAKING, namespace: 'custom' },
    }),
  },
  outputs: {
    kind: f.text({ label: 'Type' }),
    generated: f.optional(f.text({ label: 'Generated UUID' })),
    timestamp: f.optional(f.text({ label: 'Timestamp (UTC)' })),
    unixMs: f.optional(
      f.integer({
        label: 'Unix time',
        unit: 'ms',
        grouping: false,
        help: 'Milliseconds since 1970, rounded down for versions 1 and 6.',
      }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
    canonical: f.code({ label: 'Canonical form' }),
    fields: f.table({
      label: 'Fields',
      columns: {
        field: f.text({ label: 'Field' }),
        bits: f.integer({ label: 'Bits' }),
        value: f.text({ label: 'Value' }),
      },
    }),
    decoded: f.json({ label: 'Decoded data', shape: 'object' }),
  },
  compute: ({ mode, identifier, format, name, namespace, customNamespace }) => {
    let d: Decoded;
    if (mode === 'decode') {
      const t = identifier.trim();
      check(t, 'Enter an identifier to decode.', 'identifier');
      const uuid = readUuid(t);
      let kind = format;
      if (kind === 'auto') {
        if (uuid) kind = 'uuid';
        else if (/^([0-9a-f]{24}|ObjectId\(.*\))$/i.test(t)) kind = 'objectid';
        else if (/^[0-9a-z]{26}$/i.test(t)) kind = 'ulid';
        else if (/^\d{1,20}$/.test(t))
          refuse(
            'That looks like a plain number. If it is a Snowflake ID, choose its layout under Format.',
            'format',
          );
        else
          refuse(
            'That is not a UUID, ULID, or ObjectId. Check for missing or extra characters.',
            'identifier',
          );
      }
      if (kind === 'uuid') {
        check(
          uuid,
          'A UUID is 32 hex digits, usually grouped 8-4-4-4-12 with hyphens.',
          'identifier',
        );
        d = decodeUuid(uuid);
      } else if (kind === 'ulid') d = decodeUlid(t);
      else if (kind === 'objectid') d = decodeObjectId(t);
      else d = decodeSnowflake(t, kind === 'discord');
    } else {
      check(name.length > 0, 'Enter a name to derive the UUID from.', 'name');
      const space =
        namespace === 'custom'
          ? readUuid(customNamespace)
          : readUuid(`6ba7b81${SPACES[namespace]}-9dad-11d1-80b4-00c04fd430c8`);
      check(space, 'Enter the namespace as a UUID.', 'customNamespace');
      d = decodeUuid(nameUuid(space, name, mode === 'v3' ? 3 : 5));
      d.data.namespace = dash(space);
      d.note = null;
    }
    return {
      kind: d.kind,
      generated: mode === 'decode' ? null : d.canonical,
      timestamp: d.time,
      unixMs: d.ms,
      note: d.note,
      canonical: d.canonical,
      fields: d.parts,
      decoded: { ...d.data, timestamp: d.time, unixMs: d.ms },
    };
  },
  checks: {
    'Fields fit in 128 bits': (o) => o.fields.reduce((s, p) => s + p.bits, 0) <= 128,
  },
  probes: [
    { identifier: '7ZZZZZZZZZZZZZZZZZZZZZZZZZ' },
    { identifier: '00000000-0000-1000-8000-000000000000' },
    { identifier: 'ffffffff-ffff-1fff-bfff-ffffffffffff' },
    { identifier: '18446744073709551615', format: 'discord' },
    { mode: 'v5', name: 'é'.repeat(2000) },
  ],
  examples: [
    {
      title: 'UUID v7 from RFC 9562',
      inputs: { identifier: '017F22E2-79B0-7CC3-98C4-DC0C0C07398F' },
      outputs: {
        timestamp: '2022-02-22T19:22:22.000Z',
        unixMs: 1645557742000,
        decoded: { version: 7, rand_a: '0xcc3' },
      },
    },
    {
      title: 'UUID v1 from RFC 9562',
      inputs: { identifier: 'C232AB00-9414-11EC-B3C8-9F6BDECED846' },
      outputs: {
        timestamp: '2022-02-22T19:22:22.0000000Z',
        decoded: { version: 1, clock_seq: 0x33c8, gregorianTicks: '138648505420000000' },
      },
    },
    {
      title: 'ULID from its specification',
      inputs: { identifier: '01ARZ3NDEKTSV4RRFFQ69G5FAV' },
      outputs: { kind: 'ULID', timestamp: '2016-07-30T23:54:10.259Z', unixMs: 1469922850259 },
    },
    {
      title: 'Discord Snowflake',
      inputs: { identifier: '175928847299117063', format: 'discord' },
      outputs: {
        timestamp: '2016-04-30T11:18:25.796Z',
        decoded: { worker_id: 1, process_id: 0, increment: 7 },
      },
    },
    {
      title: 'UUID v5 for a domain',
      inputs: { mode: 'v5', name: 'www.example.com' },
      outputs: { generated: '2ed6657d-e927-568b-95e1-2665a8aea6a2' },
    },
    {
      title: 'UUID v3 for a domain',
      inputs: { mode: 'v3', name: 'www.example.com' },
      outputs: { generated: '5df41881-3aed-3515-88a7-2f4a814cf09e' },
    },
    {
      title: 'UUID v5 in a custom namespace',
      inputs: {
        mode: 'v5',
        name: 'order-1042',
        namespace: 'custom',
        customNamespace: '017f22e2-79b0-7cc3-98c4-dc0c0c07398f',
      },
      outputs: { generated: '9d1bd1c9-ff10-5944-837c-e6ae0238f40d' },
    },
  ],
  refusals: [
    { inputs: { identifier: '8ZZZZZZZZZZZZZZZZZZZZZZZZZ' }, message: '128 bits' },
    { inputs: { identifier: '175928847299117063' }, message: 'Snowflake' },
  ],
});
