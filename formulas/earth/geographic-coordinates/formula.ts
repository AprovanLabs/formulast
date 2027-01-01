import { check, defineFormula, f, type JsonObject, plural, refuse, round } from 'formulast';
import { BANDS, bandOf, central, forward, geohash, inUtm, inverse, unhash, zoneOf } from './proj';
import { fixed, readPair, toDdm, toDms } from './read';

const MAX = 200;

const from = {
  degrees: 'Degrees (decimal, DMS, or DDM)',
  utm: 'UTM with N/S for hemisphere',
  utmBand: 'UTM with latitude band (C-X)',
  geohash: 'Geohash',
};
const to = {
  decimal: 'Decimal degrees',
  dms: 'Degrees, minutes, seconds',
  ddm: 'Degrees and decimal minutes',
  utm: 'UTM (N/S for hemisphere)',
  geohash: 'Geohash',
};

export default defineFormula({
  title: 'Geographic coordinates',
  summary:
    'Converts a list of points between decimal degrees, DMS, degrees and decimal minutes, UTM, and geohash.',
  about:
    'Enter one point per line. Degree input accepts decimal, degrees-minutes-seconds, and degrees-decimal-minutes, mixed freely. Hemisphere letters fix which angle is which; otherwise the chosen order applies. UTM uses WGS 84 and Krüger’s series, accurate to well under a millimeter, including the widened zones over Norway and Svalbard. It covers 80°S to 84°N; polar points get no UTM value. UTM output writes N or S for the hemisphere, and the table also gives the latitude band. When reading UTM, say whether the letter is a hemisphere or a band, since 33S can mean either. A geohash decodes to the center of its cell. No datum shifts are applied. Up to 200 points.',
  tags: [
    'coordinates',
    'dms to decimal',
    'utm converter',
    'geohash',
    'latitude longitude',
    'decimal degrees',
    'gps',
    'maps',
    'geography',
    'how to convert dms to decimal',
  ],
  equation:
    'decimal degrees = D + M/60 + S/3600, negative for S and W\nUTM zone = floor((longitude + 180) / 6) + 1, scale 0.9996, false easting 500,000 m',
  sources: [
    {
      title: 'Karney, Transverse Mercator with an accuracy of a few nanometers, J. Geodesy (2011)',
      url: 'https://arxiv.org/abs/1002.1417',
    },
    {
      title:
        'NGA, The Universal Grids and the Transverse Mercator and Polar Stereographic Map Projections (NGA.SIG.0012)',
      url: 'https://earth-info.nga.mil/',
    },
    { title: 'Geohash, Gustavo Niemeyer (2008)', url: 'https://en.wikipedia.org/wiki/Geohash' },
  ],
  inputs: {
    from: f.choice({ label: 'Input format', options: from, default: 'degrees' }),
    points: f.bulk({
      label: 'Points',
      maxLength: 12000,
      help: `One per line, such as 41.8781, -87.6298 or 41°52'41"N 87°37'47"W or 41 52.686 N 87 37.788 W.`,
      follows: {
        from: {
          utm: {
            help: 'Zone, easting, northing in meters, one per line: 16N 447742 4636434. N and S mean hemisphere.',
          },
          utmBand: {
            help: 'Zone with band letter, easting, northing in meters, one per line: 16T 447742 4636434. Here S is the band 32°N to 40°N.',
          },
          geohash: { help: 'One geohash of 1 to 12 characters per line, such as dp3wjztvt.' },
        },
      },
    }),
    to: f.choice({ label: 'Convert to', options: to, default: 'dms' }),
    order: f.choice({
      label: 'Coordinate order',
      options: { latLon: 'Latitude, longitude', lonLat: 'Longitude, latitude' },
      default: 'latLon',
      help: 'Applies to input without N/S/E/W letters and to decimal output.',
    }),
    precision: f.integer({
      label: 'Decimal places in degrees',
      min: 0,
      max: 9,
      default: 6,
      advanced: true,
      help: 'For decimal output. Minutes get 2 fewer places and seconds 4 fewer. 6 places is about 0.1 m.',
    }),
    hashLength: f.integer({
      label: 'Geohash length',
      min: 1,
      max: 12,
      default: 9,
      advanced: true,
      help: 'Characters per geohash. 5 is about 5 km across, 9 about 5 m.',
    }),
  },
  outputs: {
    result: f.text({ label: 'Converted' }),
    note: f.optional(f.text({ label: 'Note' })),
    converted: f.code({ label: 'Converted points', maxLength: 20000 }),
    table: f.table({
      label: 'All formats',
      max: MAX,
      columns: {
        lat: f.number({ label: 'Latitude', unit: '°', decimals: 6 }),
        lon: f.number({ label: 'Longitude', unit: '°', decimals: 6 }),
        dms: f.text({ label: 'DMS' }),
        ddm: f.text({ label: 'DDM' }),
        utm: f.text({ label: 'UTM (N/S hemisphere)' }),
        band: f.text({ label: 'UTM band' }),
        geohash: f.text({ label: 'Geohash' }),
      },
    }),
    data: f.hidden(f.json({ label: 'Points as data', shape: 'array' })),
  },
  compute: ({ from, points, to, order, precision, hashLength }) => {
    const lonFirst = order === 'lonLat';
    const dm = Math.max(0, precision - 2);
    const ds = Math.max(0, precision - 4);
    const table = [];
    const data: JsonObject[] = [];
    const out: string[] = [];
    let polar = 0;
    const lines = points.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      check(table.length < MAX, `Convert at most ${MAX} points at a time.`, 'points');
      const fail = (m: string): never => refuse(`Line ${i + 1} ${m}`, 'points');
      if (line.length > 120) fail('is longer than 120 characters.');
      let lat: number;
      let lon: number;
      let extra: JsonObject = {};
      let zone = 0;
      let south = false;
      let e = 0;
      let n = 0;
      if (from === 'degrees') [lat, lon] = readPair(line, lonFirst, fail);
      else if (from === 'geohash') {
        if (line.length > 12) fail('is longer than 12 characters.');
        const c =
          unhash(line.toLowerCase()) ??
          fail('is not a geohash. Geohashes use digits and letters except a, i, l, and o.');
        ({ lat, lon } = c);
        extra = {
          cell: {
            south: lat - c.dLat,
            north: lat + c.dLat,
            west: lon - c.dLon,
            east: lon + c.dLon,
          },
        };
      } else {
        const m =
          /^(\d{1,2}) ?([A-Za-z])[ ,]+(\d{1,7}(?:\.\d{1,9})?) ?(?:m?E)?[ ,]+(\d{1,8}(?:\.\d{1,9})?) ?(?:m?N)?$/i.exec(
            line,
          );
        if (!m)
          return fail(
            `is not UTM. Write zone, easting, northing, like ${from === 'utm' ? '16N' : '16T'} 447742 4636434.`,
          );
        zone = Number(m[1]);
        const L = m[2].toUpperCase();
        e = Number(m[3]);
        n = Number(m[4]);
        if (zone < 1 || zone > 60) fail('needs a UTM zone from 1 to 60.');
        let band = -1;
        if (from === 'utm') {
          if (L !== 'N' && L !== 'S')
            fail(`uses “${L}”. Choose the latitude band input format to read band letters.`);
          south = L === 'S';
        } else {
          band = BANDS.indexOf(L);
          if (band < 0) fail(`uses “${L}”, which is not a UTM band from C to X.`);
          south = band < 10;
        }
        if (e < 100000 || e > 900000) fail('needs an easting from 100,000 to 900,000 m.');
        if (south ? n < 1000000 || n > 10000000 : n > 9400000)
          fail(
            south
              ? 'needs a southern northing from 1,000,000 to 10,000,000 m.'
              : 'needs a northern northing up to 9,400,000 m.',
          );
        [lat, lon] = inverse(e, n, zone, south);
        if (lat < -80.01 || lat > 84.01) fail('falls outside the UTM range of 80°S to 84°N.');
        if (band >= 0) {
          const lo = -80 + band * 8;
          const hi = band === 19 ? 84 : lo + 8;
          if (lat < lo - 0.01 || lat > hi + 0.01)
            fail(
              `falls at latitude ${lat.toFixed(2)}°, outside band ${L} (${lo}° to ${hi}°).${L === 'N' || L === 'S' ? ' If the letter means hemisphere, switch the input format.' : ''}`,
            );
        }
      }
      if (lat === 0) lat = 0;
      if (lon === 0) lon = 0;
      const given = zone > 0;
      if (!given && inUtm(lat)) {
        zone = zoneOf(lat, lon);
        south = lat < 0;
        [e, n] = forward(lat, lon, zone, south);
      }
      let utm = '';
      let band = '';
      if (zone) {
        utm = `${zone}${south ? 'S' : 'N'} ${e.toFixed(2)} ${n.toFixed(2)}`;
        band = `${zone}${bandOf(Math.min(84, Math.max(-80, lat)))}`;
        // Keep the band on the same side of the equator as a given hemisphere.
        if (given)
          band = `${zone}${bandOf(south ? Math.min(-1e-9, Math.max(-80, lat)) : Math.min(84, Math.max(0, lat)))}`;
      } else polar++;
      const a = fixed(lat, precision);
      const b = fixed(lon, precision);
      const row = {
        lat,
        lon,
        dms: `${toDms(lat, 0, ds)} ${toDms(lon, 1, ds)}`,
        ddm: `${toDdm(lat, 0, dm)} ${toDdm(lon, 1, dm)}`,
        utm: utm || 'Outside UTM',
        band,
        geohash: geohash(lat, lon, hashLength),
      };
      table.push(row);
      out.push(to === 'decimal' ? (lonFirst ? `${b}, ${a}` : `${a}, ${b}`) : row[to]);
      data.push({
        lat,
        lon,
        utm: zone
          ? {
              zone,
              hemisphere: south ? 'S' : 'N',
              band: band.slice(-1),
              easting: round(e, 3),
              northing: round(n, 3),
              centralMeridian: central(zone),
            }
          : null,
        geohash: row.geohash,
        ...extra,
      });
    }
    check(table.length, 'Enter at least one point.', 'points');
    return {
      result: table.length === 1 ? out[0] : `${out[0]} (+${table.length - 1} more)`,
      note: polar
        ? `${plural(polar, 'point')} ${polar === 1 ? 'lies' : 'lie'} outside 80°S to 84°N, where UTM is not defined.`
        : null,
      converted: out.join('\n'),
      table,
      data,
    };
  },
  checks: {
    'Coordinates in range': (o) =>
      o.table.every((r) => Math.abs(r.lat) <= 90 && Math.abs(r.lon) <= 180),
  },
  probes: [
    {
      points: Array.from({ length: 200 }, (_, i) => `${(i % 160) - 79.5}, ${i * 1.7 - 170}`).join(
        '\n',
      ),
    },
    { from: 'utm', points: '33N 500000 4000000\n'.repeat(200) },
    { from: 'geohash', points: 'u4pruydqqvj0\n'.repeat(200), hashLength: 12 },
  ],
  examples: [
    {
      title: 'Decimal degrees to DMS',
      inputs: { points: '41.8781, -87.6298\n-33.8568, 151.2153' },
      outputs: {
        converted: `41°52'41.16"N 87°37'47.28"W\n33°51'24.48"S 151°12'55.08"E`,
        table: [
          { utm: '16N 447741.92 4636433.68', band: '16T', geohash: 'dp3wjztvt' },
          { utm: '56S 334900.57 6252288.75', band: '56H', geohash: 'r3gx2ux9g' },
        ],
      },
    },
    {
      title: 'DMS and DDM to decimal',
      inputs: {
        points: `40°26'46"N 79°58'56"W\nN 40 26.767 W 79 58.933`,
        to: 'decimal',
        precision: 5,
      },
      outputs: { converted: '40.44611, -79.98222\n40.44612, -79.98222' },
    },
    {
      title: 'Norway and Svalbard UTM zones',
      inputs: { points: '60.3913, 5.3221\n78.2232, 15.6267', to: 'utm' },
      outputs: { converted: '32N 297353.93 6700648.35\n33N 514278.72 8683355.47' },
    },
    {
      title: 'UTM to decimal degrees',
      inputs: { from: 'utm', points: '18N 583960 4507523', to: 'decimal' },
      outputs: { result: '40.714349, -74.005970' },
    },
    {
      title: 'UTM band letter to geohash',
      inputs: { from: 'utmBand', points: '16T 447741.92 4636433.68', to: 'geohash', hashLength: 7 },
      outputs: { result: 'dp3wjzt' },
    },
    {
      title: 'Decode a geohash',
      inputs: { from: 'geohash', points: 'ezs42', to: 'decimal' },
      outputs: { table: [{ lat: 42.60498046875, lon: -5.60302734375 }] },
    },
  ],
  refusals: [
    { inputs: { points: '95.2, 10' }, message: 'outside -90 to 90' },
    { inputs: { from: 'geohash', points: 'abc' }, message: 'not a geohash' },
  ],
});
