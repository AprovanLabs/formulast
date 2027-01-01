import { check, defineFormula, f } from 'formulast';
import { num, up } from '../_shared/common';

const ML = 29.5735;
const SPIRIT = { s750: 750, s1000: 1000, s1750: 1750 };
const share = (label: string, d: number) => f.percent({ label, min: 0, max: 100, default: d });
const count = (label: string) => f.optional(f.integer({ label }));

export default defineFormula({
  title: 'Event drinks',
  summary: 'Estimates how much beer, wine, spirits, and ice to buy for a party or wedding.',
  about:
    'Plan on about one drink per drinking guest per hour; some caterers allow two in the first hour. The total is split by the mix you choose and rounded up to whole bottles, cans, or kegs. A 750 ml bottle of wine pours five glasses, spirits are counted at 1.5 fl oz a pour, and a half-barrel keg holds about 165 twelve-ounce beers. A pound of ice per guest covers drinks; add more for chilling tubs or hot weather. A toast allows six pours per bottle, and non-drinkers get one soft drink an hour. These are rules of thumb, so adjust for your crowd, the season, and how much food is served.',
  tags: [
    'wedding alcohol',
    'party drinks',
    'how much alcohol for a party',
    'how much wine',
    'how much beer',
    'bar planning',
    'event planning',
    'wedding',
  ],
  equation:
    'drinks = drinking guests × (first hour + rate × remaining hours) × (1 + buffer)\nbottles = ceil(drinks of that kind ÷ pours per bottle)\nmixers = spirit drinks × mixer per drink',
  sources: [
    {
      title: 'University of Virginia Student Affairs, Event Host Responsibilities',
      url: 'https://studentaffairs.virginia.edu/alcohol/event-guidelines',
    },
    {
      title: 'NIAAA, What Is a Standard Drink?',
      url: 'https://www.niaaa.nih.gov/alcohols-effects-health/what-standard-drink',
    },
  ],
  caution:
    'Serve only guests of legal drinking age, offer food and alcohol-free drinks, and arrange safe rides home.',
  inputs: {
    guests: f.integer({ label: 'Guests', min: 1, max: 100000 }),
    hours: f.number({ label: 'Duration', unit: 'h', min: 0.5, max: 24, step: 0.5, default: 4 }),
    drinking: share('Guests who drink alcohol', 80),
    beer: share('Beer share', 40),
    wine: share('Wine share', 40),
    spirits: share('Spirits share', 20),
    pace: f.choice({
      label: 'Pace',
      options: { steady: 'One drink per hour', front: 'Two in the first hour, then one' },
      default: 'steady',
    }),
    beerFormat: f.choice({
      label: 'Beer comes in',
      options: { cans: 'Cans or bottles', keg: 'Half-barrel kegs' },
      default: 'cans',
    }),
    bottle: f.choice({
      label: 'Spirits bottle size',
      options: { s750: '750 ml', s1000: '1 liter', s1750: '1.75 liters' },
      default: 's750',
    }),
    toast: f.boolean({ label: 'Sparkling wine toast for everyone', default: false }),
    buffer: f.percent({ label: 'Extra buffer', min: 0, max: 100, default: 10, advanced: true }),
    ice: f.number({
      label: 'Ice per guest',
      unit: 'lb',
      min: 0,
      max: 10,
      default: 1,
      advanced: true,
    }),
    mixer: f.number({
      label: 'Mixer per spirit drink',
      unit: 'fl oz',
      min: 0,
      max: 16,
      default: 4,
      advanced: true,
    }),
  },
  outputs: {
    drinks: f.integer({ label: 'Total drinks' }),
    perGuest: num('Drinks per drinking guest', 1),
    beers: count('Beer cans or bottles'),
    cases: count('Cases of 24 beers'),
    kegs: count('Half-barrel kegs'),
    wineBottles: count('Wine (750 ml bottles)'),
    spiritBottles: count('Spirits bottles'),
    mixers: f.optional(num('Mixers', 1, 'L')),
    sparkling: count('Sparkling wine (750 ml bottles)'),
    soft: count('Soft drinks for non-drinkers'),
    iceTotal: num('Ice', 0, 'lb'),
  },
  compute: (i) => {
    const mix = i.beer + i.wine + i.spirits;
    check(
      Math.abs(mix - 100) < 0.01,
      'Beer, wine, and spirits shares must add up to 100%.',
      'beer',
    );
    const drinkers = (i.guests * i.drinking) / 100;
    const perGuest =
      i.pace === 'front' ? Math.min(i.hours, 1) * 2 + Math.max(0, i.hours - 1) : i.hours;
    const k = 1 + i.buffer / 100;
    const total = drinkers * perGuest * k;
    const part = (s: number) => (total * s) / 100;
    const some = (x: number, per = 1) => (x > 0 ? up(x / per) : null);
    const b = part(i.beer);
    const s = part(i.spirits);
    const cans = i.beerFormat === 'cans';
    return {
      drinks: up(total),
      perGuest,
      beers: cans ? some(b) : null,
      cases: cans ? some(b, 24) : null,
      kegs: cans ? null : some(b, 165),
      wineBottles: some(part(i.wine), 5),
      spiritBottles: some(s, SPIRIT[i.bottle] / (1.5 * ML)),
      mixers: s > 0 && i.mixer > 0 ? (s * i.mixer * ML) / 1000 : null,
      // Six toast pours to a bottle.
      sparkling: i.toast ? up(i.guests / 6) : null,
      soft: some((i.guests - drinkers) * i.hours * k),
      iceTotal: i.guests * i.ice,
    };
  },
  examples: [
    {
      title: 'Wedding reception for 100',
      inputs: { guests: 100, hours: 5, toast: true },
      // 80 × 5 × 1.1 = 440: 176 beer, 176 wine, 88 spirits
      outputs: {
        drinks: 440,
        beers: 176,
        cases: 8,
        wineBottles: 36,
        spiritBottles: 6,
        mixers: 10.409872,
        sparkling: 17,
        soft: 110,
        iceTotal: 100,
      },
    },
    {
      title: 'Backyard party with kegs',
      inputs: {
        guests: 60,
        hours: 4,
        drinking: 100,
        beer: 100,
        wine: 0,
        spirits: 0,
        pace: 'front',
        beerFormat: 'keg',
        buffer: 0,
      },
      outputs: { drinks: 300, perGuest: 5, kegs: 2, beers: null, soft: null },
    },
    {
      title: 'Cocktail hour',
      inputs: {
        guests: 50,
        hours: 2,
        drinking: 100,
        beer: 0,
        wine: 0,
        spirits: 100,
        bottle: 's1750',
        buffer: 0,
      },
      outputs: { drinks: 100, spiritBottles: 3 },
    },
  ],
  refusals: [{ inputs: { guests: 20, beer: 70 }, message: 'add up to 100%' }],
});
