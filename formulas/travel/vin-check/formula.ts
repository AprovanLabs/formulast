import { check, defineFormula, f } from 'formulast';

const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const VALUES = '12345678123457923456789';
const YEARS = 'ABCDEFGHJKLMNPRSTVWXY123456789';

const value = (c: string) => (c <= '9' ? +c : +VALUES[LETTERS.indexOf(c)]);

function region(c: string) {
  if ('ABC'.includes(c)) return 'Africa';
  if ('HJKLMNPR'.includes(c)) return 'Asia';
  if ('ESTUVWXYZ'.includes(c)) return 'Europe';
  if ('123457'.includes(c)) return 'North America';
  if (c === '6') return 'Oceania';
  if ('89'.includes(c)) return 'South America';
  return 'Unassigned';
}

export default defineFormula({
  title: 'VIN check',
  summary:
    'Validates a vehicle identification number’s check digit and reads its model year and region.',
  about:
    'The ninth character of a North American VIN is a check digit computed from the other sixteen, which catches most typing mistakes. About one in eleven wrong VINs still passes, and many vehicles built for other markets skip the check digit. The tenth character gives the model year on a 30-year cycle. For cars, multipurpose vehicles, and trucks rated 10,000 lb or less built for the US market, a digit in the seventh position means 1980 to 2009 and a letter means 2010 to 2039. By default that rule applies only when the check digit matches and the manufacturer code is North American. Otherwise both possible years are shown, because other markets don’t follow the rule. The first character shows the region where the manufacturer code was assigned, which is not always where the vehicle was built.',
  tags: [
    'vin',
    'vin check',
    'vin validator',
    'check digit',
    'is this vin valid',
    'vin year',
    'model year',
    'vehicle identification number',
    'wmi',
    'what year is my car',
  ],
  equation:
    'check digit = Σ (character value × position weight) mod 11, with 10 written X\nweights = 8 7 6 5 4 3 2 10 0 9 8 7 6 5 4 3 2',
  sources: [
    {
      title: '49 CFR Part 565, Vehicle identification number requirements',
      url: 'https://www.ecfr.gov/current/title-49/subtitle-B/chapter-V/part-565',
    },
    {
      title: 'Vehicle identification number: region codes (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Vehicle_identification_number',
    },
  ],
  inputs: {
    vin: f.text({
      label: 'VIN',
      maxLength: 40,
      help: '17 characters. Spaces and dashes are ignored.',
    }),
    vehicle: f.choice({
      label: 'Vehicle type',
      default: 'auto',
      options: {
        auto: 'Decide from the VIN',
        light: 'US-market car or light truck (10,000 lb or less)',
        other: 'Heavy truck, bus, trailer, or motorcycle',
        abroad: 'Built for a market outside North America',
      },
      help: 'For an imported car sold in the US or Canada, choose the US-market option to narrow the model year.',
    }),
  },
  outputs: {
    verdict: f.text({ label: 'Result' }),
    valid: f.boolean({ label: 'Check digit matches' }),
    expected: f.text({ label: 'Expected check digit' }),
    given: f.text({ label: 'Check digit in the VIN' }),
    modelYear: f.text({ label: 'Model year' }),
    region: f.text({ label: 'Region of manufacturer code' }),
    wmi: f.text({ label: 'Manufacturer code (WMI)' }),
    descriptor: f.text({ label: 'Vehicle descriptor (4–8)' }),
    plant: f.text({ label: 'Plant code' }),
    serial: f.text({ label: 'Serial number' }),
    weightedSum: f.integer({ label: 'Weighted sum' }),
  },
  compute: ({ vin, vehicle }) => {
    const v = vin.replace(/[\s-]/g, '').toUpperCase();
    check(!/[IOQ]/.test(v), 'VINs never use the letters I, O, or Q. Try the digits 1 or 0.', 'vin');
    check(/^[A-Z0-9]*$/.test(v), 'Use only letters and digits.', 'vin');
    check(v.length === 17, `A VIN has 17 characters; this one has ${v.length}.`, 'vin');
    let total = 0;
    for (let i = 0; i < 17; i++) total += value(v[i]) * WEIGHTS[i];
    const r = total % 11;
    const expected = r === 10 ? 'X' : String(r);
    const valid = v[8] === expected;
    const y = YEARS.indexOf(v[9]);
    // 7A codes are also used in New Zealand.
    const northAmerican = '123457'.includes(v[0]) && !v.startsWith('7A');
    const usRule = vehicle === 'light' || (vehicle === 'auto' && valid && northAmerican);
    const modelYear =
      y < 0
        ? `Unknown (code ${v[9]} is not used)`
        : usRule
          ? String((v[6] <= '9' ? 1980 : 2010) + y)
          : `${1980 + y} or ${2010 + y}`;
    const small = v[2] === '9';
    return {
      verdict: valid ? 'Valid check digit' : `Check digit should be ${expected}`,
      valid,
      expected,
      given: v[8],
      modelYear,
      region: region(v[0]),
      wmi: small ? v.slice(0, 3) + v.slice(11, 14) : v.slice(0, 3),
      descriptor: v.slice(3, 8),
      plant: v[10],
      serial: small ? v.slice(14) : v.slice(11),
      weightedSum: total,
    };
  },
  examples: [
    {
      title: 'A valid 2003 VIN',
      inputs: { vin: '5GZCZ43D13S812715' },
      outputs: {
        valid: true,
        expected: '1',
        modelYear: '2003',
        region: 'North America',
        wmi: '5GZ',
        plant: 'S',
        serial: '812715',
        weightedSum: 408,
      },
    },
    {
      title: 'Check digit X',
      inputs: { vin: '1m8gdm9axkp042788' },
      outputs: { valid: true, expected: 'X', weightedSum: 351, modelYear: '1989' },
    },
    {
      title: 'A newer model year',
      inputs: { vin: '1HGCV1F36MA004352' },
      outputs: { valid: true, modelYear: '2021' },
    },
    {
      title: 'European VIN without a check digit',
      inputs: { vin: 'WP0ZZZ99ZTS392124' },
      outputs: {
        valid: false,
        expected: '8',
        given: 'Z',
        region: 'Europe',
        modelYear: '1996 or 2026',
      },
    },
    {
      title: 'European VIN with a matching check digit',
      inputs: { vin: 'WVWZZZ3C3GE000000' },
      outputs: { valid: true, modelYear: '1986 or 2016' },
    },
    {
      title: 'Imported car sold in the US',
      inputs: { vin: 'JTDKN3DU0A0000000', vehicle: 'light' },
      outputs: { modelYear: '2010' },
    },
    {
      title: 'North American code, other market',
      inputs: { vin: '1HGCV1F36MA004352', vehicle: 'abroad' },
      outputs: { modelYear: '1991 or 2021' },
    },
    {
      title: 'Heavy vehicle, either cycle',
      inputs: { vin: '1M8GDM9AXKP042788', vehicle: 'other' },
      outputs: { modelYear: '1989 or 2019' },
    },
    {
      title: 'All ones',
      inputs: { vin: '11111111111111111' },
      outputs: { valid: true, weightedSum: 89, modelYear: '2001' },
    },
  ],
  refusals: [
    { inputs: { vin: '1M8GDM9AXKP04278' }, message: '17 characters' },
    { inputs: { vin: '1M8GDM9AXKP04278O' }, message: 'I, O, or Q' },
  ],
});
