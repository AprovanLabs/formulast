// Message digests: MD5 (RFC 1321) and SHA-1, SHA-256, SHA-384, SHA-512 (FIPS 180-4).

const words = (hex: string) => {
  const out = new Int32Array(hex.length / 8);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 8, i * 8 + 8), 16) | 0;
  return out;
};

const K256 = words(
  '428a2f9871374491b5c0fbcfe9b5dba53956c25b59f111f1923f82a4ab1c5ed5d807aa9812835b01243185be550c7dc372be5d7480deb1fe9bdc06a7c19bf174e49b69c1efbe47860fc19dc6240ca1cc2de92c6f4a7484aa5cb0a9dc76f988da983e5152a831c66db00327c8bf597fc7c6e00bf3d5a7914706ca63511429296727b70a852e1b21384d2c6dfc53380d13650a7354766a0abb81c2c92e92722c85a2bfe8a1a81a664bc24b8b70c76c51a3d192e819d6990624f40e3585106aa07019a4c1161e376c082748774c34b0bcb5391c0cb34ed8aa4a5b9cca4f682e6ff3748f82ee78a5636f84c878148cc7020890befffaa4506cebbef9a3f7c67178f2',
);
const H256 = '6a09e667bb67ae853c6ef372a54ff53a510e527f9b05688c1f83d9ab5be0cd19';
const K512 = words(
  '428a2f98d728ae227137449123ef65cdb5c0fbcfec4d3b2fe9b5dba58189dbbc3956c25bf348b53859f111f1b605d019923f82a4af194f9bab1c5ed5da6d8118d807aa98a303024212835b0145706fbe243185be4ee4b28c550c7dc3d5ffb4e272be5d74f27b896f80deb1fe3b1696b19bdc06a725c71235c19bf174cf692694e49b69c19ef14ad2efbe4786384f25e30fc19dc68b8cd5b5240ca1cc77ac9c652de92c6f592b02754a7484aa6ea6e4835cb0a9dcbd41fbd476f988da831153b5983e5152ee66dfaba831c66d2db43210b00327c898fb213fbf597fc7beef0ee4c6e00bf33da88fc2d5a79147930aa72506ca6351e003826f142929670a0e6e7027b70a8546d22ffc2e1b21385c26c9264d2c6dfc5ac42aed53380d139d95b3df650a73548baf63de766a0abb3c77b2a881c2c92e47edaee692722c851482353ba2bfe8a14cf10364a81a664bbc423001c24b8b70d0f89791c76c51a30654be30d192e819d6ef5218d69906245565a910f40e35855771202a106aa07032bbd1b819a4c116b8d2d0c81e376c085141ab532748774cdf8eeb9934b0bcb5e19b48a8391c0cb3c5c95a634ed8aa4ae3418acb5b9cca4f7763e373682e6ff3d6b2b8a3748f82ee5defb2fc78a5636f43172f6084c87814a1f0ab728cc702081a6439ec90befffa23631e28a4506cebde82bde9bef9a3f7b2c67915c67178f2e372532bca273eceea26619cd186b8c721c0c207eada7dd6cde0eb1ef57d4f7fee6ed17806f067aa72176fba0a637dc5a2c898a6113f9804bef90dae1b710b35131c471b28db77f523047d8432caab7b40c724933c9ebe0a15c9bebc431d67c49c100d4c4cc5d4becb3e42b6597f299cfc657e2a5fcb6fab3ad6faec6c44198c4a475817',
);
const H512 =
  '6a09e667f3bcc908bb67ae8584caa73b3c6ef372fe94f82ba54ff53a5f1d36f1510e527fade682d19b05688c2b3e6c1f1f83d9abfb41bd6b5be0cd19137e2179';
const H384 =
  'cbbb9d5dc1059ed8629a292a367cd5079159015a3070dd17152fecd8f70e593967332667ffc00b318eb44a8768581511db0c2e0d64f98fa747b5481dbefa4fa4';
const TMD5 = words(
  'd76aa478e8c7b756242070dbc1bdceeef57c0faf4787c62aa8304613fd469501698098d88b44f7afffff5bb1895cd7be6b901122fd987193a679438e49b40821f61e2562c040b340265e5a51e9b6c7aad62f105d02441453d8a1e681e7d3fbc821e1cde6c33707d6f4d50d87455a14eda9e3e905fcefa3f8676f02d98d2a4c8afffa39428771f6816d9d6122fde5380ca4beea444bdecfa9f6bb4b60bebfbc70289b7ec6eaa127fad4ef308504881d05d9d4d039e6db99e51fa27cf8c4ac5665f4292244432aff97ab9423a7fc93a039655b59c38f0ccc92ffeff47d85845dd16fa87e4ffe2ce6e0a30143144e0811a1f7537e82bd3af2352ad7d2bbeb86d391',
);
const SMD5 = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

function pad(data: readonly number[], block: number, little = false): Uint8Array {
  const n = data.length;
  const total = Math.ceil((n + 1 + block / 8) / block) * block;
  const m = new Uint8Array(total);
  for (let i = 0; i < n; i++) m[i] = data[i];
  m[n] = 0x80;
  const bits = n * 8;
  for (let i = 0; i < 4; i++) m[little ? total - 8 + i : total - 1 - i] = (bits >>> (8 * i)) & 255;
  return m;
}

function load(m: Uint8Array, at: number, w: Int32Array, count: number, little = false) {
  for (let i = 0, j = at; i < count; i++, j += 4)
    w[i] = little
      ? m[j] | (m[j + 1] << 8) | (m[j + 2] << 16) | (m[j + 3] << 24)
      : (m[j] << 24) | (m[j + 1] << 16) | (m[j + 2] << 8) | m[j + 3];
}

function dump(h: Int32Array, count = h.length, little = false): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++)
    for (let k = 0; k < 4; k++) out.push((h[i] >>> (little ? 8 * k : 24 - 8 * k)) & 255);
  return out;
}

const rotl = (x: number, n: number) => (x << n) | (x >>> (32 - n));
const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function md5(data: readonly number[]): number[] {
  const m = pad(data, 64, true);
  const h = words('67452301efcdab8998badcfe10325476');
  const w = new Int32Array(16);
  for (let at = 0; at < m.length; at += 64) {
    load(m, at, w, 16, true);
    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) & 15;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) & 15;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) & 15;
      }
      f = (f + a + TMD5[i] + w[g]) | 0;
      a = d;
      d = c;
      c = b;
      b = (b + rotl(f, SMD5[((i >> 4) << 2) | (i & 3)])) | 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
  }
  return dump(h, 4, true);
}

export function sha1(data: readonly number[]): number[] {
  const m = pad(data, 64);
  const h = words('67452301efcdab8998badcfe10325476c3d2e1f0');
  const w = new Int32Array(80);
  for (let at = 0; at < m.length; at += 64) {
    load(m, at, w, 16);
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }
    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    let e = h[4];
    for (let i = 0; i < 80; i++) {
      let f: number;
      if (i < 20) f = (((b & c) | (~b & d)) + 0x5a827999) | 0;
      else if (i < 40) f = ((b ^ c ^ d) + 0x6ed9eba1) | 0;
      else if (i < 60) f = (((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc) | 0;
      else f = ((b ^ c ^ d) + 0xca62c1d6) | 0;
      const t = (((a << 5) | (a >>> 27)) + f + e + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = t;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
  }
  return dump(h);
}

export function sha256(data: readonly number[]): number[] {
  const m = pad(data, 64);
  const h = words(H256);
  const w = new Int32Array(64);
  for (let at = 0; at < m.length; at += 64) {
    load(m, at, w, 16);
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15];
      const y = w[i - 2];
      w[i] =
        (w[i - 16] +
          (rotr(x, 7) ^ rotr(x, 18) ^ (x >>> 3)) +
          w[i - 7] +
          (rotr(y, 17) ^ rotr(y, 19) ^ (y >>> 10))) |
        0;
    }
    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    let e = h[4];
    let f = h[5];
    let g = h[6];
    let k = h[7];
    for (let i = 0; i < 64; i++) {
      const t1 =
        (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += k;
  }
  return dump(h);
}

// SHA-512 works on 64-bit words held as pairs of 32-bit halves, high half first.
const TWO32 = 4294967296;

/** High half of a right rotation of the pair (hi, lo). */
function r64(hi: number, lo: number, n: number): number {
  if (n >= 32) {
    const t = hi;
    hi = lo;
    lo = t;
    n -= 32;
  }
  return (hi >>> n) | (lo << (32 - n));
}

function sha512core(data: readonly number[], init: string, count: number): number[] {
  const m = pad(data, 128);
  const h = words(init);
  const w = new Int32Array(160);
  for (let at = 0; at < m.length; at += 128) {
    load(m, at, w, 32);
    for (let i = 32; i < 160; i += 2) {
      const xh = w[i - 30];
      const xl = w[i - 29];
      const yh = w[i - 4];
      const yl = w[i - 3];
      const s0h = r64(xh, xl, 1) ^ r64(xh, xl, 8) ^ (xh >>> 7);
      const s0l = r64(xl, xh, 1) ^ r64(xl, xh, 8) ^ ((xl >>> 7) | (xh << 25));
      const s1h = r64(yh, yl, 19) ^ r64(yh, yl, 61) ^ (yh >>> 6);
      const s1l = r64(yl, yh, 19) ^ r64(yl, yh, 61) ^ ((yl >>> 6) | (yh << 26));
      const lo = (w[i - 31] >>> 0) + (s0l >>> 0) + (w[i - 13] >>> 0) + (s1l >>> 0);
      w[i + 1] = lo | 0;
      w[i] = (w[i - 32] + s0h + w[i - 14] + s1h + Math.floor(lo / TWO32)) | 0;
    }
    let ah = h[0];
    let al = h[1];
    let bh = h[2];
    let bl = h[3];
    let ch = h[4];
    let cl = h[5];
    let dh = h[6];
    let dl = h[7];
    let eh = h[8];
    let el = h[9];
    let fh = h[10];
    let fl = h[11];
    let gh = h[12];
    let gl = h[13];
    let hh = h[14];
    let hl = h[15];
    for (let i = 0; i < 160; i += 2) {
      const s1h = r64(eh, el, 14) ^ r64(eh, el, 18) ^ r64(eh, el, 41);
      const s1l = r64(el, eh, 14) ^ r64(el, eh, 18) ^ r64(el, eh, 41);
      const t1l =
        (hl >>> 0) +
        (s1l >>> 0) +
        (((el & fl) ^ (~el & gl)) >>> 0) +
        (K512[i + 1] >>> 0) +
        (w[i + 1] >>> 0);
      const t1h =
        (hh + s1h + ((eh & fh) ^ (~eh & gh)) + K512[i] + w[i] + Math.floor(t1l / TWO32)) | 0;
      const s0h = r64(ah, al, 28) ^ r64(ah, al, 34) ^ r64(ah, al, 39);
      const s0l = r64(al, ah, 28) ^ r64(al, ah, 34) ^ r64(al, ah, 39);
      const t2l = (s0l >>> 0) + (((al & bl) ^ (al & cl) ^ (bl & cl)) >>> 0);
      const t2h = (s0h + ((ah & bh) ^ (ah & ch) ^ (bh & ch)) + Math.floor(t2l / TWO32)) | 0;
      hh = gh;
      hl = gl;
      gh = fh;
      gl = fl;
      fh = eh;
      fl = el;
      const nel = (dl >>> 0) + ((t1l | 0) >>> 0);
      eh = (dh + t1h + Math.floor(nel / TWO32)) | 0;
      el = nel | 0;
      dh = ch;
      dl = cl;
      ch = bh;
      cl = bl;
      bh = ah;
      bl = al;
      const nal = ((t1l | 0) >>> 0) + ((t2l | 0) >>> 0);
      ah = (t1h + t2h + Math.floor(nal / TWO32)) | 0;
      al = nal | 0;
    }
    const next = [ah, al, bh, bl, ch, cl, dh, dl, eh, el, fh, fl, gh, gl, hh, hl];
    for (let i = 0; i < 16; i += 2) {
      const lo = (h[i + 1] >>> 0) + (next[i + 1] >>> 0);
      h[i] = (h[i] + next[i] + Math.floor(lo / TWO32)) | 0;
      h[i + 1] = lo | 0;
    }
  }
  return dump(h, count);
}

export const sha512 = (data: readonly number[]) => sha512core(data, H512, 16);
export const sha384 = (data: readonly number[]) => sha512core(data, H384, 12);
