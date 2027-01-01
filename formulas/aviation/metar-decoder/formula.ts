import { check, defineFormula, f, formatNumber } from 'formulast';
import { decode, showTemp } from './decode';

const opt = (label: string) => f.optional(f.text({ label }));
const many = (label: string) => f.list({ label, of: f.text({ label: 'Entry' }) });

export default defineFormula({
  title: 'METAR decoder',
  summary:
    'Translates a coded aviation weather report into plain language and gives the flight category.',
  about:
    'Paste one METAR or SPECI. Wind, visibility in miles or meters, weather, clouds, temperature, and pressure are read in both US and international formats. The ceiling is the lowest broken or overcast layer, in feet above the ground. Flight category follows the US Aviation Weather Center bands for ceiling and visibility. Trend forecasts and remarks are passed through as written, and any group that isn’t recognized is listed.',
  tags: [
    'metar',
    'speci',
    'aviation weather',
    'flight category',
    'vfr',
    'ifr',
    'ceiling',
    'taf',
    'what does this metar mean',
  ],
  sources: [
    {
      title: 'Federal Meteorological Handbook No. 1, Surface Weather Observations and Reports',
      url: 'https://www.icams-portal.gov/publications/fmh/FMH1/fmh1_2019.pdf',
    },
    { title: 'WMO No. 306, Manual on Codes, FM 15 METAR' },
    {
      title: 'Aviation Weather Center, flight categories',
      url: 'https://aviationweather.gov/gfa/',
    },
  ],
  caution:
    'A reading aid only. Check the original report and get an official briefing before flight.',
  inputs: { report: f.text({ label: 'METAR report', maxLength: 600, multiline: true }) },
  outputs: {
    category: f.text({ label: 'Flight category' }),
    station: opt('Station'),
    observed: opt('Observed'),
    kind: f.text({ label: 'Report type' }),
    wind: opt('Wind'),
    visibility: opt('Visibility'),
    weather: many('Weather'),
    clouds: many('Clouds'),
    ceiling: f.optional(f.number({ label: 'Ceiling', unit: 'ft', decimals: 0 })),
    temperature: opt('Temperature'),
    dewPoint: opt('Dew point'),
    pressure: opt('Altimeter setting'),
    other: many('Other observations'),
    trend: opt('Trend'),
    remarks: opt('Remarks'),
    unread: many('Not decoded'),
  },
  compute: ({ report }) => {
    check(
      !/^\s*TAF\b/i.test(report),
      'That is a TAF forecast. Paste a METAR or SPECI observation.',
      'report',
    );
    const r = decode(report);
    check(
      r.wind !== null || r.visSm !== null || r.sky || r.temp !== null || r.hpa !== null,
      'No METAR groups found. Paste a report such as KORD 121755Z 22012KT 10SM FEW250 22/12 A3001.',
      'report',
    );
    const c = r.ceiling ?? Infinity;
    const v = r.visSm ?? Infinity;
    const band = c < 500 || v < 1 ? 0 : c < 1000 || v < 3 ? 1 : c <= 3000 || v <= 5 ? 2 : 3;
    const names = [
      'LIFR (low instrument)',
      'IFR (instrument)',
      'MVFR (marginal visual)',
      'VFR (visual)',
    ];
    const known = r.visSm !== null && r.sky;
    return {
      category: known || band === 0 ? names[band] : 'Unknown',
      station: r.station,
      observed: r.time,
      kind: r.kind,
      wind: r.wind,
      visibility: r.visibility,
      weather: r.weather,
      clouds: r.clouds,
      ceiling: r.ceiling,
      temperature: r.temp === null ? null : showTemp(r.temp),
      dewPoint: r.dew === null ? null : showTemp(r.dew),
      pressure:
        r.hpa === null
          ? null
          : `${formatNumber(r.hpa / 33.86389, { decimals: 2 })} inHg (${formatNumber(r.hpa, { decimals: 0, grouping: false })} hPa)`,
      other: r.other,
      trend: r.trend,
      remarks: r.remarks,
      unread: r.unread,
    };
  },
  examples: [
    {
      title: 'Thunderstorm at a US airport',
      inputs: {
        report:
          'METAR KORD 121755Z 22015G25KT 1 1/2SM +TSRA BR BKN008 OVC020CB 24/22 A2985 RMK AO2 SLP108',
      },
      outputs: {
        category: 'IFR (instrument)',
        station: 'KORD',
        observed: 'Day 12 of the month at 17:55 UTC',
        wind: 'From 220° true at 15 kt, gusting 25 kt',
        visibility: '1 1/2 statute miles',
        weather: ['Heavy thunderstorm with rain', 'Mist'],
        ceiling: 800,
        temperature: '24 °C (75 °F)',
        pressure: '29.85 inHg (1011 hPa)',
        remarks: 'AO2 SLP108',
        unread: [],
      },
    },
    {
      title: 'European report with a trend',
      inputs: {
        report: 'EGLL 081020Z 24008KT 210V280 9999 -SHRA FEW030 SCT045 12/08 Q1012 NOSIG=',
      },
      outputs: {
        category: 'VFR (visual)',
        wind: 'From 240° true at 8 kt, varying between 210° and 280°',
        visibility: '10 km or more',
        weather: ['Light rain showers'],
        ceiling: null,
        pressure: '29.88 inHg (1012 hPa)',
        trend: 'No significant change expected',
      },
    },
    {
      title: 'Freezing fog',
      inputs: {
        report:
          'SPECI CYVR 030412Z AUTO 00000KT M1/4SM R08R/1200V2000FT/U FZFG VV002 M03/M03 A3012',
      },
      outputs: {
        category: 'LIFR (low instrument)',
        kind: 'Special report, automated',
        wind: 'Calm',
        visibility: 'Less than 1/4 statute miles',
        weather: ['Freezing fog'],
        ceiling: 200,
        other: ['Runway 08R visual range 1,200 to 2,000 ft, rising'],
        temperature: '-3 °C (27 °F)',
      },
    },
    {
      title: 'Marginal conditions in meters',
      inputs: { report: 'UUEE 151200Z 18005MPS 6000 HZ BKN012 05/03 Q1003 TEMPO 3000 BR' },
      outputs: {
        category: 'MVFR (marginal visual)',
        wind: 'From 180° true at 5 m/s',
        visibility: '6 km',
        ceiling: 1200,
        trend: 'TEMPO 3000 BR',
      },
    },
  ],
  refusals: [
    { inputs: { report: 'sunny and warm' }, message: 'No METAR' },
    { inputs: { report: 'TAF KORD 121720Z 1218/1324 22012KT P6SM SKC' }, message: 'TAF' },
  ],
});
