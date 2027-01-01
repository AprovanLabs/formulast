import { check, defineFormula, f, type JsonObject, plural, round } from 'formulast';
import { EARTH_RADIUS } from 'formulast/lib/geo';
import { contains, measure, near, type Run, read, type Shape, type Totals, wrap } from './measure';

const UNITS = {
  km: { a: 1e6, l: 1000, au: 'km²', lu: 'km' },
  m: { a: 1, l: 1, au: 'm²', lu: 'm' },
  ha: { a: 1e4, l: 1, au: 'ha', lu: 'm' },
  mi: { a: 2589988.110336, l: 1609.344, au: 'mi²', lu: 'mi' },
  acres: { a: 4046.8564224, l: 0.3048, au: 'acres', lu: 'ft' },
};
type U = keyof typeof UNITS;
const follow = (k: 'au' | 'lu') => ({
  units: Object.fromEntries(
    (Object.keys(UNITS) as U[]).filter((u) => u !== 'km').map((u) => [u, { unit: UNITS[u][k] }]),
  ),
});
const areaF = (label: string, help?: string) =>
  f.number({ label, unit: 'km²', decimals: 4, help, follows: follow('au') });
const lenF = (label: string, help?: string) =>
  f.number({ label, unit: 'km', decimals: 3, help, follows: follow('lu') });

const box = (w: number, s: number, e: number, n: number) => [
  [w, s],
  [e, s],
  [e, n],
  [w, n],
  [w, s],
];
const BASIS = {
  area: 'Area-weighted center of the polygons',
  length: 'Length-weighted center of the lines',
  points: 'Mean of the points',
  none: '',
};

function bbox(t: Totals): number[] | null {
  if (!t.box) return null;
  const [w, s, e, n] = t.box;
  return [wrap(w), s, wrap(e), n];
}

function outline(shapes: Shape[], t: Totals, tests: { lat: number; lon: number }[]): string {
  const [w, s, e, n] = t.box!;
  const mid = (w + e) / 2;
  const full = e - w >= 360;
  const kx = Math.max(0.05, Math.cos((((s + n) / 2) * Math.PI) / 180));
  const W = 480;
  const H = 320;
  const pad = 16;
  const gw = Math.max((e - w) * kx, 1e-9);
  const gh = Math.max(n - s, 1e-9);
  const k = Math.min((W - 2 * pad) / gw, (H - 2 * pad) / gh);
  const X = (x: number) => round(W / 2 + (x - mid) * kx * k, 1);
  const Y = (y: number) => round(H / 2 - (y - (s + n) / 2) * k, 1);
  const shift = (r: Run) => (full ? 0 : near((r.w + r.e) / 2, mid));
  const path = (r: Run, d: number) =>
    r.x.map((x, i) => `${i ? 'L' : 'M'}${X(x + d)} ${Y(r.y[i])}`).join('');
  let fill = '';
  let stroke = '';
  let dots = '';
  let nd = 0;
  for (const sh of shapes) {
    for (const p of sh.polys) {
      const d = shift(p.rings[0]);
      for (const r of p.rings) fill += `${path(r, d)}Z`;
    }
    for (const r of sh.lines) stroke += path(r, shift(r));
    for (const [x, y] of sh.points)
      if (nd++ < 300)
        dots += `<circle cx="${X(x + (full ? 0 : near(x, mid)))}" cy="${Y(y)}" r="3"/>`;
  }
  let marks = '';
  for (const p of tests) {
    const x = X(p.lon + (full ? 0 : near(p.lon, mid)));
    const y = Y(p.lat);
    if (x >= 0 && x <= W && y >= 0 && y <= H) marks += `<circle cx="${x}" cy="${y}" r="4"/>`;
  }
  const [cx, cy] = t.center!;
  const mx = X(cx + (full ? 0 : near(cx, mid)));
  const my = Y(cy);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<rect width="${W}" height="${H}" fill="#f6f7f9"/>` +
    (fill
      ? `<path d="${fill}" fill="#c9d6f2" fill-rule="evenodd" stroke="#2f55a4" stroke-width="1.5"/>`
      : '') +
    (stroke ? `<path d="${stroke}" fill="none" stroke="#2f55a4" stroke-width="2"/>` : '') +
    (dots ? `<g fill="#2f55a4">${dots}</g>` : '') +
    (marks ? `<g fill="#d9480f" stroke="#ffffff">${marks}</g>` : '') +
    `<path d="M${mx - 6} ${my}H${mx + 6}M${mx} ${my - 6}V${my + 6}" stroke="#222222" stroke-width="1.5"/></svg>`
  );
}

export default defineFormula({
  title: 'GeoJSON measurement',
  summary:
    'Measures the area, perimeter, length, centroid, and bounds of GeoJSON and tests whether points fall inside it.',
  about:
    'Reads any GeoJSON in WGS 84. Earth is a sphere of radius 6,371,008.8 m, usually within 0.5% of the ellipsoid. Polygon edges are straight in longitude and latitude, as RFC 7946 defines them, for area, perimeter, and point tests. Tools using great-circle edges differ on long edges. Line length follows the great circle between points. The first ring is the outside and later rings are holes, whatever their winding; perimeter includes hole edges. Overlaps count twice and self-intersections are not checked. The centroid weights polygons by area, else lines by length, else averages points. An edge jumping over 180° of longitude crosses the antimeridian, and west can exceed east in the bounding box. Rings around a pole are refused. Points on a boundary count as inside. Up to 50,000 characters of JSON (about 2,000 positions at six decimals, 4,000 at most) and 200 features.',
  tags: [
    'geojson',
    'polygon area',
    'spherical area',
    'point in polygon',
    'centroid',
    'bounding box',
    'gis',
    'maps',
    'geography',
    'how to measure geojson area',
  ],
  equation:
    'area = R² · |∮ sin φ dλ|\nperimeter = R · ∫ √(dφ² + cos² φ dλ²)\nline length = 2R · asin √(sin²(Δφ/2) + cos φ₁ cos φ₂ sin²(Δλ/2))\nR = 6,371,008.8 m',
  sources: [
    {
      title: 'RFC 7946, The GeoJSON Format (section 3.1.1 on straight lines between positions)',
      url: 'https://www.rfc-editor.org/rfc/rfc7946#section-3.1.1',
    },
    { title: 'Moritz, Geodetic Reference System 1980 (mean Earth radius 6,371,008.8 m)' },
  ],
  inputs: {
    geojson: f.json({
      label: 'GeoJSON',
      shape: 'object',
      help: 'A geometry, Feature, or collection with [longitude, latitude] positions. Up to 50,000 characters of JSON, about 2,000 positions at six decimals. Altitudes are ignored.',
    }),
    tests: f.table({
      label: 'Points to test',
      max: 50,
      default: [],
      help: 'Optional. Each point is checked against every polygon.',
      columns: {
        lat: f.number({ label: 'Latitude', unit: '°', min: -90, max: 90 }),
        lon: f.number({ label: 'Longitude', unit: '°', min: -180, max: 180 }),
      },
    }),
    units: f.choice({
      label: 'Units',
      default: 'km',
      options: {
        km: 'km² and km',
        m: 'm² and m',
        ha: 'Hectares and m',
        mi: 'mi² and mi',
        acres: 'Acres and ft',
      },
    }),
  },
  outputs: {
    area: f.optional(areaF('Area', 'On a sphere, with edges straight in longitude and latitude.')),
    perimeter: f.optional(
      lenF(
        'Perimeter',
        'Total length of all polygon rings, holes included, with edges straight in longitude and latitude.',
      ),
    ),
    length: f.optional(lenF('Line length', 'Great-circle distance between consecutive points.')),
    inside: f.optional(f.text({ label: 'Points inside' })),
    centroidLat: f.number({ label: 'Centroid latitude', unit: '°', decimals: 6 }),
    centroidLon: f.number({ label: 'Centroid longitude', unit: '°', decimals: 6 }),
    centroidBasis: f.text({ label: 'Centroid method' }),
    bounds: f.text({
      label: 'Bounding box',
      help: 'West, south, east, north in degrees, as GeoJSON writes bbox.',
    }),
    notes: f.list({ label: 'Notes', of: f.text({ label: 'Note' }) }),
    tested: f.table({
      label: 'Point tests',
      columns: {
        lat: f.number({ label: 'Latitude', unit: '°', decimals: 6 }),
        lon: f.number({ label: 'Longitude', unit: '°', decimals: 6 }),
        inside: f.boolean({ label: 'Inside' }),
        where: f.text({ label: 'Found in' }),
      },
    }),
    features: f.table({
      label: 'By feature',
      columns: {
        name: f.text({ label: 'Feature' }),
        type: f.text({ label: 'Type' }),
        area: areaF('Area'),
        perimeter: lenF('Perimeter'),
        length: lenF('Line length'),
        lat: f.number({ label: 'Centroid lat', unit: '°', decimals: 5 }),
        lon: f.number({ label: 'Centroid lon', unit: '°', decimals: 5 }),
      },
    }),
    picture: f.code({
      label: 'Outline',
      syntax: 'svg',
      maxLength: 50000,
      help: 'North is up. The cross marks the centroid and orange dots mark tested points.',
    }),
    data: f.hidden(
      f.json({
        label: 'Measurements in SI units',
        shape: 'object',
        help: 'Square meters and meters. bbox and centroid are [longitude, latitude] order.',
      }),
    ),
    lead: f.text({ label: 'Leading result' }),
  },
  headline: 'lead',
  compute: ({ geojson, tests, units }) => {
    const doc = read(geojson);
    const shapes = doc.items.map((i) => i.shape);
    const t = measure(shapes);
    check(t.center && t.box, 'This GeoJSON has no coordinates to measure.', 'geojson');
    const u = UNITS[units];
    const R = EARTH_RADIUS;
    const hasPoly = shapes.some((s) => s.polys.length);
    const hasLine = shapes.some((s) => s.lines.length);
    check(
      !tests.length || hasPoly,
      'Point tests need at least one polygon in the GeoJSON.',
      'tests',
    );
    let edges = 0;
    for (const s of shapes) for (const p of s.polys) for (const r of p.rings) edges += r.x.length;
    check(
      edges * tests.length <= 60000,
      'Too many point tests for this much geometry. Test fewer points at a time.',
      'tests',
    );

    const si = (m: Totals): JsonObject => ({
      areaM2: m.area * R * R,
      perimeterM: m.perimeter * R,
      lengthM: m.length * R,
      centroid: m.center,
      centroidBasis: m.basis,
      bbox: bbox(m),
    });
    const each = doc.items.map((it) => ({
      it,
      m: doc.items.length === 1 ? t : measure([it.shape]),
    }));

    let hits = 0;
    const tested = tests.map(({ lat, lon }) => {
      const where: string[] = [];
      for (const it of doc.items)
        for (const p of it.shape.polys) {
          const c = contains(p, lon, lat);
          if (c) {
            where.push(c === 'edge' ? `${it.name} (on boundary)` : it.name);
            break;
          }
        }
      if (where.length) hits++;
      const more = where.length > 5 ? ` and ${where.length - 5} more` : '';
      return {
        lat,
        lon,
        inside: where.length > 0,
        where: where.length ? where.slice(0, 5).join(', ') + more : 'Outside',
      };
    });

    const b = bbox(t)!;
    const notes: string[] = [];
    if (doc.crossed)
      notes.push(
        `${plural(doc.crossed, 'edge')} spanning over 180° of longitude ${doc.crossed === 1 ? 'was' : 'were'} taken across the antimeridian.`,
      );
    if (b[0] > b[2])
      notes.push(
        'The bounding box crosses the antimeridian, so its west edge is greater than its east edge.',
      );
    if (t.length > 0 && t.flat > t.length * 1.001)
      notes.push(
        `Line length follows great circles. Drawn straight in longitude and latitude, the lines would be ${round((t.flat / t.length - 1) * 100, 1)}% longer.`,
      );
    if (doc.altitude) notes.push('Altitudes were ignored.');
    if (doc.empty)
      notes.push(`${plural(doc.empty, 'empty geometry', 'empty geometries')} skipped.`);
    if (hasPoly && (hasLine || shapes.some((s) => s.points.length)))
      notes.push('The centroid reflects only the polygons.');
    let picture = outline(shapes, t, tests);
    if (picture.length > 50000) {
      picture = '';
      notes.push('The outline is too detailed to draw.');
    }
    const A = (m: Totals) => (m.area * R * R) / u.a;
    return {
      area: hasPoly ? A(t) : null,
      perimeter: hasPoly ? (t.perimeter * R) / u.l : null,
      length: hasLine ? (t.length * R) / u.l : null,
      inside: tests.length ? `${hits} of ${tests.length} inside` : null,
      centroidLat: t.center[1],
      centroidLon: t.center[0],
      centroidBasis: BASIS[t.basis],
      bounds: b.map((v) => round(v, 6)).join(', '),
      notes,
      tested,
      features:
        each.length > 1
          ? each
              .filter((x) => x.m.center)
              .map(({ it, m }) => ({
                name: it.name,
                type: it.type,
                area: A(m),
                perimeter: (m.perimeter * R) / u.l,
                length: (m.length * R) / u.l,
                lat: m.center![1],
                lon: m.center![0],
              }))
          : [],
      picture,
      data: {
        radiusM: R,
        ...si(t),
        features: each.map(({ it, m }) => ({ name: it.name, type: it.type, ...si(m) })),
      },
      lead: tests.length ? 'inside' : hasPoly ? 'area' : hasLine ? 'length' : 'centroidLat',
    };
  },
  checks: {
    'Measures are not negative': (o) =>
      (o.area ?? 0) >= 0 && (o.perimeter ?? 0) >= 0 && (o.length ?? 0) >= 0,
    'Centroid is on the globe': (o) =>
      Math.abs(o.centroidLat) <= 90 && Math.abs(o.centroidLon) <= 180,
  },
  probes: [
    {
      geojson: {
        type: 'Polygon',
        coordinates: [
          Array.from({ length: 401 }, (_, i) =>
            i === 400
              ? [10, 0]
              : [
                  round(10 * Math.cos((i / 400) * 2 * Math.PI), 4),
                  round(10 * Math.sin((i / 400) * 2 * Math.PI), 4),
                ],
          ),
        ],
      },
      tests: Array.from({ length: 30 }, (_, i) => ({ lat: i / 10, lon: 1 })),
    },
    {
      geojson: {
        type: 'FeatureCollection',
        features: Array.from({ length: 40 }, (_, i) => ({
          type: 'Feature',
          properties: {},
          geometry: { type: 'Polygon', coordinates: [box(i * 8 - 170, 0, i * 8 - 169, 1)] },
        })),
      },
    },
    { geojson: { type: 'Polygon', coordinates: [box(-180, -90, 180, 90)] } },
    {
      geojson: {
        type: 'Polygon',
        coordinates: [
          Array.from({ length: 601 }, (_, i) => (i % 2 ? [100, 89] : [-100 + (i % 4), -89])),
        ],
      },
    },
  ],
  examples: [
    {
      title: 'Park with a pond cut out',
      inputs: {
        geojson: {
          type: 'Feature',
          properties: { name: 'Park' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              box(-87.64, 41.87, -87.62, 41.89),
              box(-87.635, 41.875, -87.63, 41.88).reverse(),
            ],
          },
        },
        units: 'ha',
      },
      outputs: {
        area: 345.2168668922197,
        perimeter: 9699.27127809093,
        bounds: '-87.64, 41.87, -87.62, 41.89',
      },
    },
    {
      title: 'Route through three cities',
      inputs: {
        geojson: {
          type: 'LineString',
          coordinates: [
            [-0.1276, 51.5072],
            [2.3522, 48.8566],
            [4.9041, 52.3676],
          ],
        },
        units: 'mi',
      },
      outputs: { length: 480.5637100863168 },
    },
    {
      title: 'Which zone holds each point',
      inputs: {
        geojson: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { name: 'West zone' },
              geometry: { type: 'Polygon', coordinates: [box(10, 10, 11, 11)] },
            },
            {
              type: 'Feature',
              properties: { name: 'East zone' },
              geometry: {
                type: 'MultiPolygon',
                coordinates: [[box(12, 10, 13, 11)], [box(13.5, 10, 14, 11)]],
              },
            },
          ],
        },
        tests: [
          { lat: 10.5, lon: 10.5 },
          { lat: 10.5, lon: 13.7 },
          { lat: 10.5, lon: 11.5 },
        ],
      },
      outputs: {
        inside: '2 of 3 inside',
        tested: [{ where: 'West zone' }, { where: 'East zone' }, { where: 'Outside' }],
      },
    },
    {
      title: 'One-degree square on the equator',
      inputs: { geojson: { type: 'Polygon', coordinates: [box(0, 0, 1, 1)] }, units: 'm' },
      outputs: { area: 12363718145.180046, perimeter: 444763.38538482715, centroidLon: 0.5 },
    },
    {
      title: 'Across the antimeridian',
      inputs: {
        geojson: { type: 'Polygon', coordinates: [box(178, -18, -178, -16)] },
        units: 'acres',
      },
      outputs: { area: 23373169.155549556, bounds: '178, -18, -178, -16' },
    },
  ],
  refusals: [
    {
      inputs: {
        geojson: {
          type: 'Polygon',
          coordinates: [
            [
              [0, 0],
              [1, 0],
              [1, 1],
              [0, 1],
            ],
          ],
        },
      },
      message: 'not closed',
    },
    { inputs: { geojson: { type: 'Point', coordinates: [10, 120] } }, message: 'longitude first' },
  ],
});
