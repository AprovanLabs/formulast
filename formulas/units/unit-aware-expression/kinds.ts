import { type Dims, parseUnit, sameDims, type Unit, unitNamed } from 'formulast/lib/units';

export interface Kind {
  name: string;
  si: string;
  dims: Dims;
  /** Metric units first, then US customary. */
  metric: string[];
  us: string[];
}

const K = (name: string, si: string, metric: string, us = ''): Kind => ({
  name,
  si,
  dims: parseUnit(si)!.dims,
  metric: metric.split(' ').filter(Boolean),
  us: us.split(' ').filter(Boolean),
});

let kinds: Kind[] | undefined;
const all = () =>
  (kinds ??= [
    K('Length', 'm', 'mm cm m km', 'in ft yd mi'),
    K('Area', 'm^2', 'cm^2 m^2 ha km^2', 'in^2 ft^2 yd^2 acre mi^2'),
    K('Volume', 'm^3', 'mL L m^3', 'floz cup gal ft^3 yd^3'),
    K('Mass', 'kg', 'mg g kg t', 'oz lb ton'),
    K('Time', 's', 'ms s min h d wk yr'),
    K('Speed', 'm/s', 'm/s km/h', 'ft/s mph kn'),
    K('Acceleration', 'm/s^2', 'm/s^2', 'ft/s^2'),
    K('Force', 'N', 'N kN kgf', 'lbf'),
    K('Pressure', 'Pa', 'Pa kPa bar MPa atm', 'psi inHg'),
    K('Energy', 'J', 'J kJ MJ Wh kWh kcal', 'BTU ft*lbf'),
    K('Power', 'W', 'W kW MW', 'hp BTU/h'),
    K('Frequency', 'Hz', 'Hz kHz MHz GHz rpm'),
    K('Density', 'kg/m^3', 'kg/m^3 g/cm^3 g/L', 'lb/ft^3 lb/gal'),
    K('Flow rate', 'm^3/s', 'L/s L/min m^3/h', 'gal/min ft^3/min'),
    K('Mass flow rate', 'kg/s', 'kg/s kg/h t/h', 'lb/h'),
    K('Momentum or impulse', 'kg*m/s', 'N*s kg*m/s', 'lbf*s'),
    K('Moment of inertia', 'kg*m^2', 'kg*m^2 g*cm^2', 'lb*ft^2'),
    K('Mass per length', 'kg/m', 'g/m kg/m', 'lb/ft'),
    K('Area density', 'kg/m^2', 'g/m^2 kg/m^2', 'lb/ft^2'),
    K('Kinematic viscosity', 'm^2/s', 'mm^2/s m^2/s', 'ft^2/s'),
    K('Dynamic viscosity', 'Pa*s', 'mPa*s Pa*s'),
    K('Current', 'A', 'mA A kA'),
    K('Voltage', 'V', 'mV V kV'),
    K('Resistance', 'Ω', 'mΩ Ω kΩ MΩ'),
    K('Conductance', '1/Ω', '1/Ω'),
    K('Charge', 'C', 'C mAh Ah'),
    K('Capacitance', 'F', 'pF nF µF mF F'),
    K('Inductance', 'H', 'µH mH H'),
    K('Magnetic flux density', 'T', 'µT mT T'),
    K('Magnetic flux', 'T*m^2', 'T*m^2'),
    K('Temperature', 'K', '°C K', '°F'),
    K('Heat capacity', 'J/K', 'J/K kJ/K', 'BTU/°F'),
    K('Specific heat capacity', 'J/(kg*K)', 'J/(kg*K) kJ/(kg*K)', 'BTU/(lb*°F)'),
    K('Thermal conductivity', 'W/(m*K)', 'W/(m*K)'),
    K('Irradiance', 'W/m^2', 'W/m^2 kW/m^2', 'BTU/(h*ft^2)'),
    K('Specific energy', 'J/kg', 'kJ/kg MJ/kg Wh/kg', 'BTU/lb'),
    K('Amount of substance', 'mol', 'mmol mol kmol'),
    K('Concentration', 'mol/m^3', 'mmol/L mol/L mol/m^3'),
    K('Molar mass', 'kg/mol', 'g/mol kg/mol'),
    K('Luminous intensity or flux', 'cd', 'cd lm'),
    K('Illuminance', 'lx', 'lx'),
    K('Data', 'bit', 'bit B kB MB GB TB MiB GiB'),
    K('Data rate', 'bit/s', 'kbps Mbps Gbps MB/s GB/s'),
    K('Money', '$', '$'),
    K('Money per time', '$/s', '$/h $/d $/wk $/mo $/yr'),
    K('Money per mass', '$/kg', '$/kg $/g', '$/lb $/oz'),
    K('Money per length', '$/m', '$/m $/km', '$/ft $/mi'),
    K('Money per area', '$/m^2', '$/m^2 $/ha', '$/ft^2 $/acre'),
    K('Money per volume', '$/m^3', '$/L $/m^3', '$/gal $/yd^3'),
    K('Money per energy', '$/J', '$/kWh $/MWh', '$/BTU'),
  ]);

export const kindOf = (d: Dims) => all().find((k) => sameDims(k.dims, d));
export const isPlain = (d: Dims) => d.every((x) => x === 0);

const SUP: Record<string, string> = {
  '-': '⁻',
  0: '⁰',
  1: '¹',
  2: '²',
  3: '³',
  4: '⁴',
  5: '⁵',
  6: '⁶',
  7: '⁷',
  8: '⁸',
  9: '⁹',
};
export const power = (k: number) =>
  k === 1
    ? ''
    : Number.isInteger(k)
      ? [...String(k)].map((c) => SUP[c]).join('')
      : `^${Number(k.toFixed(3))}`;

/** Writes a product of symbols with exponents, such as kg·m/s². */
export function compose(terms: [string, number][]): string {
  const top = terms.filter(([, k]) => k > 0).map(([s, k]) => s + power(k));
  const low = terms.filter(([, k]) => k < 0).map(([s, k]) => s + power(-k));
  if (!low.length) return top.join('·');
  return `${top.join('·') || '1'}/${low.length > 1 ? `(${low.join('·')})` : low[0]}`;
}

const BASE = ['kg', 'm', 's', 'A', 'K', 'mol', 'cd', 'bit', '$'];
const ORDER = [1, 0, 2, 3, 4, 5, 6, 7, 8];
const DIMW = ['M', 'L', 'T', 'I', 'Θ', 'N', 'J', 'data', 'money'];
const terms = (d: Dims, names: string[]): [string, number][] =>
  ORDER.map((i, j) => [names[j], d[i]] as [string, number]).filter(([, k]) => k !== 0);

export const baseName = (d: Dims) => compose(terms(d, BASE));
export const formulaOf = (d: Dims) => compose(terms(d, DIMW)) || '1';
export const siOf = (d: Dims) => {
  const k = kindOf(d);
  return k ? pretty(k.si) : baseName(d);
};
export const describe = (d: Dims) =>
  isPlain(d) ? 'a plain number' : (kindOf(d)?.name.toLowerCase() ?? `a quantity in ${baseName(d)}`);

const ALIAS = new Map<string, string>();
for (const row of (
  'm meter meters metre metres;in inch inches;ft foot feet;yd yard yards;mi mile miles;nmi NM;au AU;' +
  'g gram grams;t tonne tonnes;lb lbs pound pounds;oz ounce ounces;st stone;ton tons;' +
  's sec secs second seconds;min mins minute minutes;h hr hrs hour hours;d day days;wk week weeks;mo month months;yr year years;' +
  'A amp amps;K kelvin;°C degC celsius;°F degF fahrenheit;mol mole moles;L l liter liters litre litres;' +
  'gal gallon gallons;qt quart quarts;pt pint pints;cup cups;floz;ha hectare hectares;acre acres ac;' +
  'km/h kph kmh;kn kt knot knots;N newton newtons;Pa pascal pascals;J joule joules;kcal Cal;BTU Btu btu;' +
  'W watt watts;Hz hertz;V volt volts;Ω ohm ohms;C coulomb coulombs;F farad farads;H henry;T tesla;' +
  'lm lumen lumens;lx lux;bit bits b;B byte bytes;rad radian radians;° deg degree degrees;rev turn turns;$ dollar dollars'
).split(';')) {
  const [c, ...rest] = row.split(' ');
  for (const a of rest) ALIAS.set(a, c);
}

const PRE: Record<string, string> = {
  kilo: 'k',
  mega: 'M',
  giga: 'G',
  milli: 'm',
  centi: 'c',
  micro: 'µ',
  nano: 'n',
};

/** The usual short symbol for a unit name. */
export function symbol(n: string): string {
  const a = ALIAS.get(n);
  if (a) return a;
  if (n.length < 2 || n === 'mbar') return n;
  const p = n[0] === 'u' || n[0] === 'μ' ? 'µ' : n[0];
  const rest = ALIAS.get(n.slice(1)) ?? n.slice(1);
  return unitNamed(p + rest) ? p + rest : n;
}

export const prefixed = (w: string): string | null => {
  const m = /^(kilo|mega|giga|milli|centi|micro|nano)([a-z]+)$/.exec(w);
  if (!m) return null;
  const base = ALIAS.get(m[2]);
  const s = base && PRE[m[1]] + base;
  return s && unitNamed(s) ? s : null;
};

/** A unit written for reading: m^2 becomes m², N*m becomes N·m. */
export const pretty = (u: string) =>
  u
    .replace(/\^(-?\d+)/g, (_, k) => power(Number(k)))
    .replace(/\*/g, '·')
    .replace(/^floz/, 'fl oz')
    .replace(/\/floz/, '/fl oz');

export interface Shown extends Unit {
  name: string;
}

export const inShown = (v: number, u: Shown) => (v - (u.offset ?? 0)) / u.factor;
