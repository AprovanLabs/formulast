import { createHash } from 'node:crypto';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const dec = (identifier: string, format = 'auto') => run(formula, { identifier, format });
const iso = (ms: number) => new Date(ms).toISOString();

function refUuid(algo: string, ver: number, space: string, name: string) {
  const b = createHash(algo)
    .update(Buffer.from(space.replace(/-/g, ''), 'hex'))
    .update(name)
    .digest()
    .subarray(0, 16);
  b[6] = (b[6] & 15) | (ver << 4);
  b[8] = (b[8] & 63) | 128;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

describe('identifier inspector', () => {
  it('decodes RFC 9562 vectors', () => {
    for (const [u, v] of [
      ['C232AB00-9414-11EC-B3C8-9F6BDECED846', 1],
      ['1EC9414C-232A-6B00-B3C8-9F6BDECED846', 6],
    ] as const) {
      const o = dec(u);
      expect(o.timestamp).toBe('2022-02-22T19:22:22.0000000Z');
      expect(o.decoded).toMatchObject({
        version: v,
        clock_seq: 0x33c8,
        node: '0x9f6bdeced846',
        gregorianTicks: '138648505420000000',
      });
    }
    expect(dec('017F22E2-79B0-7CC3-98C4-DC0C0C07398F').decoded).toMatchObject({
      version: 7,
      unix_ts_ms: 1645557742000,
      rand_a: '0xcc3',
      rand_b: '0x18c4dc0c0c07398f',
    });
    expect(dec('919108f7-52d1-4320-9bac-f847db4148a8').decoded).toMatchObject({
      version: 4,
      random_a: '0x919108f752d1',
      random_b: '0x320',
      timestamp: null,
    });
    expect(dec('2489E9AD-2EE2-8E00-8EC9-32D5F69181C0').decoded).toMatchObject({
      version: 8,
      custom_a: '0x2489e9ad2ee2',
      custom_b: '0xe00',
    });
    expect(dec('5df41881-3aed-3515-88a7-2f4a814cf09e').decoded.version).toBe(3);
    expect(dec('2ed6657d-e927-568b-95e1-2665a8aea6a2').decoded.version).toBe(5);
    expect(dec('000003e8-9414-21ec-b300-9f6bdeced846').kind).toContain('v2');
  });

  it('handles variants, special values, and spellings', () => {
    const u = '017f22e2-79b0-7cc3-98c4-dc0c0c07398f';
    for (const s of [u.replace(/-/g, ''), `{${u}}`, `urn:uuid:${u}`, ` ${u.toUpperCase()} `])
      expect(dec(s).canonical).toBe(u);
    expect(dec('00000000-0000-0000-0000-000000000000').kind).toBe('Nil UUID');
    expect(dec('FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF').kind).toBe('Max UUID');
    const at = (c: string) => dec(`017f22e2-79b0-7cc3-${c}8c4-dc0c0c07398f`).decoded;
    expect(at('1').variant).toContain('NCS');
    expect(at('c').variant).toContain('Microsoft');
    expect(at('e')).toMatchObject({ variant: 'Future (reserved)', version: null, timestamp: null });
    expect(dec('017f22e2-79b0-9cc3-98c4-dc0c0c07398f').kind).toContain('unused');
  });

  it('handles time extremes', () => {
    expect(dec('00000000-0000-1000-8000-000000000000').timestamp).toBe(
      '1582-10-15T00:00:00.0000000Z',
    );
    expect(dec('00000001-0000-1000-8000-000000000000')).toMatchObject({
      timestamp: '1582-10-15T00:00:00.0000001Z',
      unixMs: -12219292800000,
    });
    expect(dec('ffffffff-ffff-7000-8000-000000000000').timestamp).toBe(iso(2 ** 48 - 1));
    expect(dec('7ZZZZZZZZZZZZZZZZZZZZZZZZZ').unixMs).toBe(281474976710655);
  });

  it('decodes ULID, ObjectId, and Snowflake', () => {
    expect(dec('01arz3ndektsv4rrffq69g5fav').unixMs).toBe(1469922850259);
    expect(dec('00000000000000000000000000').decoded.asUuid).toBe(
      '00000000-0000-0000-0000-000000000000',
    );
    const o = dec('ObjectId("507f1f77bcf86cd799439011")');
    expect(o.timestamp).toBe('2012-10-17T21:13:27.000Z');
    expect(o.decoded).toMatchObject({ random: '0xbcf86cd799', counter: 0x439011 });
    const tw = ((1000n << 22n) | (3n << 17n) | (5n << 12n) | 9n).toString();
    expect(dec(tw, 'twitter').decoded).toMatchObject({
      unixMs: 1288834975657,
      datacenter_id: 3,
      worker_id: 5,
      sequence: 9,
    });
    expect(dec('0', 'discord').timestamp).toBe('2015-01-01T00:00:00.000Z');
  });

  it('makes name-based UUIDs', () => {
    const spaces: Record<string, string> = { dns: '0', url: '1', oid: '2', x500: '4' };
    for (const [namespace, k] of Object.entries(spaces)) {
      const space = `6ba7b81${k}-9dad-11d1-80b4-00c04fd430c8`;
      for (const name of ['python.org', ' Ünïcode 😀 ', 'x'.repeat(300)]) {
        expect(run(formula, { mode: 'v5', name, namespace }).generated).toBe(
          refUuid('sha1', 5, space, name),
        );
        expect(run(formula, { mode: 'v3', name, namespace }).generated).toBe(
          refUuid('md5', 3, space, name),
        );
      }
    }
  });

  it('refuses bad input', () => {
    expect(refusal(formula, {})).toContain('Enter');
    expect(refusal(formula, { identifier: '01ARZ3NDEKTSV4RRFFQ69G5FAU' })).toContain('alphabet');
    expect(refusal(formula, { identifier: '{017f22e279b07cc398c4dc0c0c07398f}' })).toContain(
      'not a UUID',
    );
    expect(refusal(formula, { identifier: 'ObjectId(nope)' })).toContain('24 hex');
    expect(refusal(formula, { identifier: '9223372036854775808', format: 'twitter' })).toContain(
      'too large',
    );
    expect(refusal(formula, { mode: 'v5' })).toContain('name');
    expect(refusal(formula, { mode: 'v5', name: 'a', namespace: 'custom' })).toContain('namespace');
  });
});
