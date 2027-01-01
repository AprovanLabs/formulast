import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { zoneOf } from './proj';

const one = (points: string, more: Record<string, any> = {}) => run(formula, { points, ...more });

describe('geographic coordinates', () => {
  it.each([
    '40.5, -75.25',
    '40.5 -75.25',
    `40°30'0"N 75°15'0"W`,
    '40° 30′ 00″ N, 75° 15′ 00″ W',
    '40 30.0 N 75 15.0 W',
    'N40 30 W75 15',
    `75°15'W 40°30'N`,
    '40:30:00, -75:15:00',
  ])('reads %s', (s) => {
    const r = one(s).table[0];
    expect(r.lat).toBeCloseTo(40.5, 10);
    expect(r.lon).toBeCloseTo(-75.25, 10);
  });

  it('keeps the sign of negative zero degrees', () => {
    expect(one(`-0 30 0, 10 0 0`).table[0].lat).toBeCloseTo(-0.5, 10);
  });

  it('honors longitude-first order', () => {
    expect(one('10, 50', { order: 'lonLat', to: 'decimal', precision: 1 }).result).toBe(
      '10.0, 50.0',
    );
    expect(one('10, 50', { order: 'lonLat' }).table[0].lat).toBe(50);
  });

  it('carries rounding into the next degree', () => {
    expect(one('10.9999999, 0').result).toBe(`11°00'00.00"N 0°00'00.00"E`);
  });

  // Reference values from PROJ via pyproj.
  it.each([
    [48.858222, 2.2945, 31, 448251.818, 5411935.123],
    [41.8781, -87.6298, 16, 447741.92, 4636433.68],
  ])('projects %f, %f', (lat, lon, zone, e, n) => {
    const u = one(`${lat}, ${lon}`).data[0].utm;
    expect(u.zone).toBe(zone);
    expect(Math.abs(u.easting - e)).toBeLessThan(0.01);
    expect(Math.abs(u.northing - n)).toBeLessThan(0.01);
    const back = one(`${zone}N ${e} ${n}`, { from: 'utm' }).table[0];
    expect(back.lat).toBeCloseTo(lat, 6);
    expect(back.lon).toBeCloseTo(lon, 6);
  });

  it('applies zone exceptions', () => {
    expect(zoneOf(60, 2.9)).toBe(31);
    expect(zoneOf(60, 3)).toBe(32);
    expect(zoneOf(64, 4)).toBe(31);
    expect([0, 8.9, 9, 21, 33, 41.9, 42].map((l) => zoneOf(75, l))).toEqual([
      31, 31, 33, 35, 37, 37, 38,
    ]);
    expect(zoneOf(0, 180)).toBe(60);
    expect(zoneOf(0, -180)).toBe(1);
  });

  it('leaves UTM out near the poles', () => {
    const o = one('85, 0\n-80.5, 0', { to: 'utm' });
    expect(o.data[0].utm).toBe(null);
    expect(o.note).toContain('2 points');
  });

  it('tells hemisphere S from band S', () => {
    expect(one('33S 500000 4000000', { from: 'utm' }).table[0].lat).toBeLessThan(0);
    expect(one('33S 500000 4000000', { from: 'utmBand' }).table[0].lat).toBeGreaterThan(32);
    expect(refusal(formula, { from: 'utmBand', points: '33S 500000 6000000' })).toContain(
      'outside band S',
    );
    expect(refusal(formula, { from: 'utm', points: '33T 500000 5000000' })).toContain('band');
  });

  it('matches known geohashes', () => {
    expect(one('57.64911, 10.40744', { to: 'geohash', hashLength: 11 }).result).toBe('u4pruydqqvj');
    expect(one('42.6, -5.6', { to: 'geohash', hashLength: 5 }).result).toBe('ezs42');
    const d = one('EZS42', { from: 'geohash' }).data[0];
    expect(d.lat).toBeCloseTo(42.60498, 5);
    expect(d.cell.north - d.cell.south).toBeCloseTo(180 / 4096, 10);
  });

  it.each([
    '91, 0',
    '0, 181',
    '40 61 N 10 0 E',
    '-40N 10E',
    '40N 10S',
    '1, 2, 3',
    '40.5 10 0, 3 0 0',
    'hello',
    '40 30 10',
  ])('refuses %s', (points) => expect(refusal(formula, { points })).toContain('Line 1'));
});
