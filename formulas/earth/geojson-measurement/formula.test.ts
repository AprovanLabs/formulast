import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const R = 6371008.8;
const box = (w: number, s: number, e: number, n: number) => [
  [w, s],
  [e, s],
  [e, n],
  [w, n],
  [w, s],
];
const poly = (...coordinates: number[][][]) => ({ type: 'Polygon', coordinates });
const exact = (w: number, s: number, e: number, n: number) =>
  R *
  R *
  (((e - w) * Math.PI) / 180) *
  (Math.sin((n * Math.PI) / 180) - Math.sin((s * Math.PI) / 180));
const m = (geojson: any, more: Record<string, any> = {}) => run(formula, { geojson, ...more });

describe('geojson measurement', () => {
  it('matches the closed-form area of a graticule cell in either winding', () => {
    const want = exact(10, 20, 30, 40);
    expect(m(poly(box(10, 20, 30, 40))).data.areaM2 / want).toBeCloseTo(1, 12);
    expect(m(poly(box(10, 20, 30, 40).reverse())).data.areaM2 / want).toBeCloseTo(1, 12);
  });

  it('measures coarse polygons with edges straight in longitude and latitude', () => {
    // Reference: pyproj on the same sphere after densifying each edge.
    const d = m(
      poly([
        [0, 50],
        [10, 50],
        [5, 60],
        [0, 50],
      ]),
    ).data;
    expect(d.areaM2 / 368864747440).toBeCloseTo(1, 8);
    expect(d.perimeterM / 3028495.302).toBeCloseTo(1, 7);
    // Within 0.5% of the WGS 84 ellipsoid.
    expect(Math.abs(d.areaM2 / 370386e6 - 1)).toBeLessThan(0.005);
    expect(d.centroid[0]).toBeCloseTo(5, 9);
    expect(d.centroid[1]).toBeCloseTo(53.1391065, 6);
  });

  it('notes when a long line differs from its straight drawing', () => {
    const line = (x: number) =>
      m({
        type: 'LineString',
        coordinates: [
          [0, 50],
          [x, 50],
        ],
      }).notes;
    expect(line(0.1)).toHaveLength(0);
    expect(line(100)[0]).toContain('great circles');
  });

  it('states the size limit that binds for six-decimal coordinates', () => {
    const circle = (n: number) => {
      const r = Array.from({ length: n }, (_, i) => {
        const t = (i / n) * 2 * Math.PI;
        return [+(-87.6 + Math.cos(t)).toFixed(6), +(41.8 + Math.sin(t)).toFixed(6)];
      });
      return poly([...r, r[0]]);
    };
    expect(refusal(formula, { geojson: circle(2500) })).toContain('50000');
    expect(m(circle(2000)).area).toBeGreaterThan(28000);
  });

  it('refuses a type that is not text', () => {
    const type = { toString: 1 };
    expect(refusal(formula, { geojson: { type } })).toContain('type');
    expect(
      refusal(formula, { geojson: { type: 'Feature', properties: {}, geometry: { type } } }),
    ).toContain('type');
  });

  it('subtracts holes and shifts the centroid away from them', () => {
    const d = m(poly(box(0, 0, 10, 10), box(1, 1, 4, 9))).data;
    expect(d.areaM2 / (exact(0, 0, 10, 10) - exact(1, 1, 4, 9))).toBeCloseTo(1, 12);
    expect(d.centroid[0]).toBeGreaterThan(5.5);
  });

  it('sums multipolygons', () => {
    const d = m({ type: 'MultiPolygon', coordinates: [[box(0, 0, 1, 1)], [box(4, 0, 5, 1)]] }).data;
    expect(d.areaM2 / (2 * exact(0, 0, 1, 1))).toBeCloseTo(1, 12);
    expect(d.centroid[0]).toBeCloseTo(2.5, 9);
  });

  it('measures a quarter meridian', () => {
    const o = m({
      type: 'LineString',
      coordinates: [
        [0, 0],
        [0, 90],
      ],
    });
    expect(o.data.lengthM).toBeCloseTo((Math.PI * R) / 2, 4);
    expect(o.area).toBe(null);
  });

  it('handles the antimeridian', () => {
    const o = m(poly(box(170, 0, -170, 10), box(175, 2, -175, 4)), {
      tests: [
        { lat: 8, lon: -175 },
        { lat: 8, lon: 175 },
        { lat: 3, lon: -179 },
        { lat: 5, lon: 0 },
      ],
    });
    expect(o.data.areaM2 / (exact(0, 0, 20, 10) - exact(0, 2, 10, 4))).toBeCloseTo(1, 12);
    expect(o.data.bbox).toEqual([170, 0, -170, 10]);
    expect(Math.abs(o.data.centroid[0])).toBeCloseTo(180, 6);
    expect(o.tested.map((t: any) => t.inside)).toEqual([true, true, false, false]);
  });

  it('boxes a multipolygon cut at the antimeridian', () => {
    const d = m({
      type: 'MultiPolygon',
      coordinates: [[box(175, 0, 180, 1)], [box(-180, 0, -175, 1)]],
    }).data;
    expect(d.bbox).toEqual([175, 0, -175, 1]);
    expect(Math.abs(d.centroid[0])).toBeCloseTo(180, 6);
  });

  it('measures the whole globe', () => {
    expect(m(poly(box(-180, -90, 180, 90))).data.areaM2 / (4 * Math.PI * R * R)).toBeCloseTo(1, 12);
  });

  it('counts edges and vertices as inside', () => {
    const o = m(poly(box(0, 0, 2, 2)), {
      tests: [
        { lat: 0, lon: 0 },
        { lat: 1, lon: 2 },
        { lat: 2, lon: 1 },
        { lat: 2.0001, lon: 1 },
      ],
    });
    expect(o.tested.map((t: any) => t.inside)).toEqual([true, true, true, false]);
  });

  it('reads collections, empty features, and odd names', () => {
    const o = m({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: null, geometry: null },
        {
          type: 'Feature',
          id: 7,
          properties: { constructor: 1 },
          geometry: { type: 'Point', coordinates: [2, 4, 100] },
        },
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'GeometryCollection',
            geometries: [{ type: 'MultiPoint', coordinates: [[4, 6]] }],
          },
        },
      ],
    });
    expect(o.data.centroid).toEqual([3, 5]);
    expect(o.features[0].name).toBe('7');
    expect(o.notes).toHaveLength(2);
  });

  it('copes with degenerate rings', () => {
    const o = m(
      poly([
        [1, 1],
        [1, 1],
        [1, 1],
        [1, 1],
      ]),
    );
    expect(o.area).toBe(0);
    expect(o.centroidLat).toBeCloseTo(1, 9);
  });

  it.each([
    [{}, 'type'],
    [{ type: 'Circle' }, 'not a GeoJSON'],
    [{ type: 'toString', coordinates: [] }, 'not a GeoJSON'],
    [{ type: 'Point', coordinates: ['1', 2] }, 'numbers'],
    [{ type: 'Point', coordinates: [500000, 20] }, 'longitude'],
    [{ type: 'LineString', coordinates: [[0, 0]] }, 'at least 2'],
    [poly(box(0, 0, 1, 1), box(0, 0, 5, 5)), 'holes'],
    [
      poly([
        [0, 80],
        [120, 80],
        [-120, 80],
        [0, 80],
      ]),
      'pole',
    ],
    [{ type: 'FeatureCollection', features: [] }, 'no coordinates'],
    [
      {
        type: 'Point',
        coordinates: [0, 0],
        crs: { type: 'name', properties: { name: 'EPSG:3857' } },
      },
      'coordinate system',
    ],
  ])('refuses %#', (geojson, msg) =>
    expect(refusal(formula, { geojson: geojson as any })).toContain(msg),
  );
});
