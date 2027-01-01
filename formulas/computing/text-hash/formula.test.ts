import { createHash } from 'node:crypto';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const ALGOS = ['sha256', 'sha512', 'sha384', 'sha1', 'md5'];
const ref = (a: string, d: string | Buffer) => createHash(a).update(d).digest();

describe('text hash', () => {
  it('matches RFC 1321 vectors', () => {
    const v: [string, string][] = [
      ['', 'd41d8cd98f00b204e9800998ecf8427e'],
      ['a', '0cc175b9c0f1b6a831c399e269772661'],
      ['abc', '900150983cd24fb0d6963f7d28e17f72'],
      ['message digest', 'f96b697d7cb7938d525a2f31aaf161d0'],
      ['abcdefghijklmnopqrstuvwxyz', 'c3fcd3d76192e4007dfb496cca67e13b'],
      [
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
        'd174ab98d277d9f5a5611c2c9f419d9f',
      ],
      ['1234567890'.repeat(8), '57edf4a22be3c955ac49da2e2107b67a'],
    ];
    for (const [input, want] of v)
      expect(run(formula, { input, algorithm: 'md5' }).digest).toBe(want);
  });

  it('matches FIPS 180-4 vectors', () => {
    const two = 'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq';
    const long =
      'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu';
    const v: [string, string, string][] = [
      ['sha1', 'abc', 'a9993e364706816aba3e25717850c26c9cd0d89d'],
      ['sha1', two, '84983e441c3bd26ebaae4aa1f95129e5e54670f1'],
      ['sha256', two, '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
      [
        'sha384',
        'abc',
        'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
      ],
      [
        'sha384',
        long,
        '09330c33f71147e83d192fc782cd1b4753111b173b3b05d22fa08086e3b0f712fcc7c71a557e2db966c3e9fa91746039',
      ],
      [
        'sha512',
        'abc',
        'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
      ],
    ];
    for (const [algorithm, input, want] of v)
      expect(run(formula, { input, algorithm }).digest).toBe(want);
  });

  it('agrees with node crypto across block boundaries', () => {
    for (let n = 0; n <= 260; n++) {
      const buf = Buffer.from(Array.from({ length: n }, (_, i) => (i * 131 + n * 7) & 255));
      const o = run(formula, { input: buf.toString('hex'), encoding: 'hex' });
      ALGOS.forEach((a, i) => {
        expect(o.all[i].hex).toBe(ref(a, buf).toString('hex'));
        expect(o.all[i].base64).toBe(ref(a, buf).toString('base64'));
      });
    }
  });

  it('hashes UTF-8 and keeps whitespace', () => {
    for (const input of ['héllo wörld', '日本語\r\n', '😀 ', '\u0000﻿'])
      expect(run(formula, { input }).digest).toBe(ref('sha256', input).toString('hex'));
  });

  it('reads hex input forms', () => {
    const want = ref('sha256', Buffer.from([0xde, 0xad])).toString('hex');
    for (const input of ['dead', 'DE AD', 'de:ad', '0xde, 0xAD', '0xdead'])
      expect(run(formula, { input, encoding: 'hex' }).digest).toBe(want);
    expect(refusal(formula, { input: 'zz', encoding: 'hex' })).toContain('hexadecimal');
    expect(refusal(formula, { input: '1 2', encoding: 'hex' })).toContain('odd');
  });

  it('checks expected digests', () => {
    const d = ref('sha256', 'abc');
    const hex = d.toString('hex');
    for (const expected of [
      hex,
      ` ${hex.toUpperCase()}\n`,
      d.toString('base64'),
      d.toString('base64url'),
      `sha256-${d.toString('base64')}`,
      `SHA-256:${hex}`,
      hex.match(/../g)!.join(':'),
    ])
      expect(run(formula, { input: 'abc', expected }).matches).toBe(true);
    expect(run(formula, { input: 'abd', expected: hex }).matches).toBe(false);
    expect(run(formula, { input: 'abc', expected: '  ' }).matches).toBe(null);
    expect(refusal(formula, { input: 'abc', expected: `md5:${hex}` })).toContain('MD5');
    expect(refusal(formula, { input: 'abc', expected: 'nope!' })).toContain('64 hex digits');
    expect(refusal(formula, { input: 'abc', expected: hex.slice(2) })).toContain('64 hex digits');
  });

  it('formats output and enforces limits', () => {
    const d = ref('sha512', 'x');
    expect(run(formula, { input: 'x', algorithm: 'sha512', output: 'upper' }).digest).toBe(
      d.toString('hex').toUpperCase(),
    );
    expect(run(formula, { input: 'a'.repeat(5000) }).bytes).toBe(5000);
    expect(refusal(formula, { input: 'é'.repeat(2501) })).toContain('limit');
    expect(refusal(formula, { input: '\ud800' })).toContain('surrogate');
  });
});
