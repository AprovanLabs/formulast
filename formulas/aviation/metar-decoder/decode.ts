import { formatNumber } from 'formulast';

const n = (x: number, decimals?: number) => formatNumber(x, { decimals });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const DESC: Record<string, string> = {
  MI: 'shallow',
  PR: 'partial',
  BC: 'patches of',
  DR: 'low drifting',
  BL: 'blowing',
  SH: 'showers of',
  TS: 'thunderstorm with',
  FZ: 'freezing',
};
const ALONE: Record<string, string> = { TS: 'thunderstorm', SH: 'showers' };
const WX: Record<string, string> = {
  DZ: 'drizzle',
  RA: 'rain',
  SN: 'snow',
  SG: 'snow grains',
  IC: 'ice crystals',
  PL: 'ice pellets',
  GR: 'hail',
  GS: 'small hail or snow pellets',
  UP: 'unknown precipitation',
  BR: 'mist',
  FG: 'fog',
  FU: 'smoke',
  VA: 'volcanic ash',
  DU: 'widespread dust',
  SA: 'sand',
  HZ: 'haze',
  PY: 'spray',
  PO: 'dust whirls',
  SQ: 'squalls',
  FC: 'funnel cloud',
  SS: 'sandstorm',
  DS: 'duststorm',
};
const COVER: Record<string, [string, string]> = {
  FEW: ['Few clouds', '1–2 eighths'],
  SCT: ['Scattered clouds', '3–4 eighths'],
  BKN: ['Broken clouds', '5–7 eighths'],
  OVC: ['Overcast', '8 eighths'],
};
const CLEAR: Record<string, string> = {
  SKC: 'Sky clear',
  CLR: 'No clouds below 12,000 ft',
  NSC: 'No significant cloud',
  NCD: 'No cloud detected',
};
const has = (o: object, k: string) => Object.hasOwn(o, k);

export function weather(t: string): string | null {
  const m = /^(\+|-|VC|RE)?(MI|PR|BC|DR|BL|SH|TS|FZ)?((?:[A-Z]{2}){0,3})$/.exec(t);
  if (!m || (!m[2] && !m[3])) return null;
  const [, q, d, body] = m;
  const codes = body.match(/../g) ?? [];
  if (!codes.every((c) => has(WX, c))) return null;
  if (d && !codes.length && !has(ALONE, d)) return null;
  let s = codes.map((c) => WX[c]).join(' and ');
  if (q === '+' && body === 'FC' && !d) return 'Tornado or waterspout';
  if (d === 'SH' && s) s = `${s} showers`;
  else if (d) s = s ? `${DESC[d]} ${s}` : ALONE[d];
  if (q === '-') s = `light ${s}`;
  if (q === '+') s = `heavy ${s}`;
  if (q === 'VC') s = `${s} in the vicinity`;
  if (q === 'RE') s = `recent ${s}`;
  return cap(s);
}

const WIND: Record<string, [string, number]> = {
  KT: ['kt', 1],
  MPS: ['m/s', 3600 / 1852],
  KMH: ['km/h', 1 / 1.852],
};
const temp = (s: string) => (s.startsWith('M') ? -Number(s.slice(1)) : Number(s));
const both = (c: number) => `${n(c)} °C (${n(Math.round((c * 9) / 5 + 32))} °F)`;

export interface Report {
  kind: string;
  station: string | null;
  time: string | null;
  wind: string | null;
  windKt: number | null;
  gustKt: number | null;
  visibility: string | null;
  visSm: number | null;
  weather: string[];
  clouds: string[];
  ceiling: number | null;
  sky: boolean;
  temp: number | null;
  dew: number | null;
  hpa: number | null;
  other: string[];
  trend: string | null;
  remarks: string | null;
  unread: string[];
}

export function decode(text: string): Report {
  const r: Report = {
    kind: 'Routine report',
    station: null,
    time: null,
    wind: null,
    windKt: null,
    gustKt: null,
    visibility: null,
    visSm: null,
    weather: [],
    clouds: [],
    ceiling: null,
    sky: false,
    temp: null,
    dew: null,
    hpa: null,
    other: [],
    trend: null,
    remarks: null,
    unread: [],
  };
  let all = text.toUpperCase().replace(/=/g, ' ').split(/\s+/).filter(Boolean);
  const rmk = all.indexOf('RMK');
  if (rmk >= 0) {
    r.remarks = all.slice(rmk + 1).join(' ') || null;
    all = all.slice(0, rmk);
  }
  const tr = all.findIndex((t) => t === 'TEMPO' || t === 'BECMG');
  if (tr >= 0) {
    r.trend = all.slice(tr).join(' ');
    all = all.slice(0, tr);
  }
  const ceil = (ft: number) => {
    r.ceiling = r.ceiling === null ? ft : Math.min(r.ceiling, ft);
  };
  let m: RegExpExecArray = [] as unknown as RegExpExecArray;
  const match = (re: RegExp, s: string) => {
    const hit = re.exec(s);
    if (hit) m = hit;
    return hit !== null;
  };
  const vis = (sm: number, label: string) => {
    r.visSm = sm;
    r.visibility = label;
  };
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    if (t === 'METAR') continue;
    if (t === 'SPECI') r.kind = 'Special report';
    else if (t === 'COR' || t === 'CCA') r.kind += ', corrected';
    else if (t === 'AUTO') r.kind += ', automated';
    else if (t === 'NIL') r.kind += ', missing';
    else if (!r.station && !r.time && /^[A-Z][A-Z0-9]{3}$/.test(t) && t !== 'AUTO') r.station = t;
    else if (
      match(/^(\d\d)(\d\d)(\d\d)Z$/, t) &&
      +m[1] >= 1 &&
      +m[1] <= 31 &&
      +m[2] < 24 &&
      +m[3] < 60
    )
      r.time = `Day ${+m[1]} of the month at ${m[2]}:${m[3]} UTC`;
    else if (match(/^(\d{3}|VRB|\/{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/, t)) {
      const [u, k] = WIND[m[4]];
      const s = +m[2];
      r.windKt = s * k;
      r.gustKt = m[3] ? +m[3] * k : null;
      const from =
        m[1] === 'VRB'
          ? 'Variable direction'
          : m[1] === '///'
            ? 'Unknown direction'
            : `From ${m[1]}° true`;
      r.wind =
        s === 0 && !m[3] ? 'Calm' : `${from} at ${s} ${u}${m[3] ? `, gusting ${+m[3]} ${u}` : ''}`;
    } else if (match(/^(\d{3})V(\d{3})$/, t))
      r.wind = `${r.wind ?? 'Wind'}, varying between ${m[1]}° and ${m[2]}°`;
    else if (t === 'CAVOK') {
      vis(9999 / 1609.344, '10 km or more');
      r.clouds.push('No cloud below 5,000 ft or the minimum sector altitude');
      r.sky = true;
    } else if (/^\d$/.test(t) && /^\d\/\d{1,2}SM$/.test(all[i + 1] ?? '')) {
      const [a, b] = all[++i].slice(0, -2).split('/').map(Number);
      if (b > 0) vis(+t + a / b, `${t} ${a}/${b} statute miles`);
      else r.unread.push(`${t} ${all[i]}`);
    } else if (
      match(/^([MP])?(\d{1,3})(?:\/(\d{1,2}))?SM$/, t) &&
      m[3] !== '0' &&
      +(m[3] ?? 1) > 0
    ) {
      const v = m[3] ? +m[2] / +m[3] : +m[2];
      const pre = m[1] === 'M' ? 'Less than ' : m[1] === 'P' ? 'More than ' : '';
      vis(v, `${pre}${m[3] ? `${m[2]}/${m[3]}` : m[2]} statute mile${v === 1 && !pre ? '' : 's'}`);
    } else if (match(/^(\d{4})(NDV)?$/, t) && r.visSm === null) {
      const v = +m[1];
      vis(
        v / 1609.344,
        v === 9999
          ? '10 km or more'
          : v === 0
            ? 'Less than 50 m'
            : v >= 5000
              ? `${n(v / 1000)} km`
              : `${n(v)} m`,
      );
    } else if (match(/^(\d{4})(N|NE|E|SE|S|SW|W|NW)$/, t))
      r.other.push(`Visibility ${n(+m[1])} m toward ${m[2]}`);
    else if (match(/^R(\d\d[LCR]?)\/([MP])?(\d{4})(?:V([MP])?(\d{4}))?(FT)?\/?([UDN])?$/, t)) {
      const q = (p?: string) => (p === 'M' ? 'below ' : p === 'P' ? 'above ' : '');
      const range = `${q(m[2])}${n(+m[3])}${m[5] ? ` to ${q(m[4])}${n(+m[5])}` : ''} ${m[6] ? 'ft' : 'm'}`;
      const trend = m[7] ? { U: ', rising', D: ', falling', N: ', steady' }[m[7]] : '';
      r.other.push(`Runway ${m[1]} visual range ${range}${trend}`);
    } else if (match(/^(FEW|SCT|BKN|OVC)(\d{3}|\/{3})(CB|TCU|\/{3})?$/, t)) {
      const [name, amt] = COVER[m[1]];
      const type = m[3] === 'CB' ? ', cumulonimbus' : m[3] === 'TCU' ? ', towering cumulus' : '';
      r.sky = true;
      if (m[2] === '///') r.clouds.push(`${name} (${amt}) at unknown height${type}`);
      else {
        const ft = +m[2] * 100;
        r.clouds.push(`${name} (${amt}) at ${n(ft)} ft${type}`);
        if (m[1] === 'BKN' || m[1] === 'OVC') ceil(ft);
      }
    } else if (match(/^VV(\d{3}|\/{3})$/, t)) {
      r.sky = true;
      const ft = m[1] === '///' ? 0 : +m[1] * 100;
      r.clouds.push(
        m[1] === '///'
          ? 'Sky obscured, vertical visibility unknown'
          : `Sky obscured, vertical visibility ${n(ft)} ft`,
      );
      ceil(ft);
    } else if (has(CLEAR, t)) {
      r.sky = true;
      r.clouds.push(CLEAR[t]);
    } else if (match(/^(M?\d\d)\/(M?\d\d|\/{2})?$/, t)) {
      r.temp = temp(m[1]);
      r.dew = m[2] && m[2] !== '//' ? temp(m[2]) : null;
    } else if (match(/^A(\d{4})$/, t)) r.hpa = (+m[1] / 100) * 33.86389;
    else if (match(/^Q(\d{4})$/, t)) r.hpa = +m[1];
    else if (t === 'NOSIG') r.trend = 'No significant change expected';
    else if (t === 'NSW') r.weather.push('No significant weather');
    else if (t === 'WS') {
      const rest: string[] = [];
      while (i + 1 < all.length && /^(ALL|RWY\S*|R\d\d[LCR]?)$/.test(all[i + 1]))
        rest.push(all[++i]);
      r.other.push(`Wind shear reported${rest.length ? ` (${rest.join(' ')})` : ''}`);
    } else {
      const w = weather(t);
      if (w) r.weather.push(w);
      else r.unread.push(t);
    }
  }
  return r;
}

export const showTemp = both;
