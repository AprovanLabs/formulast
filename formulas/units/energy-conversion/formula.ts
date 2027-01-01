import { BTU, converter, FOOT, POUND_FORCE } from '../_shared/convert';

export default converter({
  title: 'What is this energy in other units?',
  summary:
    'Converts energy between joules, kilowatt-hours, calories, BTU, therms, and electronvolts.',
  about:
    'Compare electricity, heating fuel, food energy, and mechanical work on one scale. Calories and kilocalories use the thermochemical value of 4.184 J per calorie, and the Calorie on a food label is a kilocalorie. BTU is the International Table value. The therm is the US therm used on gas bills. The tonne of oil equivalent is the conventional 41.868 GJ.',
  tags: [
    'energy',
    'joules',
    'kwh',
    'calories to joules',
    'kcal',
    'btu',
    'therm',
    'electronvolt',
    'work',
    'heat',
  ],
  label: 'Energy',
  units: {
    j: ['Joules', 'J', 1],
    kj: ['Kilojoules', 'kJ', 1e3],
    mj: ['Megajoules', 'MJ', 1e6],
    gj: ['Gigajoules', 'GJ', 1e9],
    wh: ['Watt-hours', 'Wh', 3600],
    kwh: ['Kilowatt-hours', 'kWh', 3.6e6],
    mwh: ['Megawatt-hours', 'MWh', 3.6e9],
    cal: ['Calories', 'cal', 4.184],
    kcal: ['Kilocalories, food Calories', 'kcal', 4184],
    btu: ['British thermal units', 'BTU', BTU],
    mmbtu: ['Million BTU', 'MMBtu', BTU * 1e6],
    therm: ['US therms', 'thm', 105480400],
    ftlbf: ['Foot-pounds', 'ft·lbf', POUND_FORCE * FOOT],
    erg: ['Ergs', 'erg', 1e-7],
    ev: ['Electronvolts', 'eV', 1.602176634e-19],
    toe: ['Tonnes of oil equivalent', 'toe', 41.868e9],
  },
  examples: [
    {
      title: 'A kilowatt-hour in megajoules',
      inputs: { value: 1, from: 'kwh', to: 'mj' },
      outputs: { result: 3.6 },
      tolerance: 7.2e-6,
    },
    {
      title: 'A day of food in kilojoules',
      inputs: { value: 2000, from: 'kcal', to: 'kj' },
      outputs: { result: 8368.0 },
      tolerance: 0.017,
    },
    {
      title: 'BTU in joules',
      inputs: { value: 100, from: 'btu', to: 'j' },
      outputs: { result: 105505.6 },
      tolerance: 0.21,
    },
    {
      title: 'A US therm in joules',
      inputs: { value: 1, from: 'therm', to: 'j' },
      outputs: { result: 105480400.0 },
      tolerance: 210.0,
    },
    {
      title: 'An electronvolt in joules',
      inputs: { value: 1, from: 'ev', to: 'j' },
      outputs: { result: 1.60217663e-19 },
      tolerance: 1e-27,
    },
    {
      title: 'Foot-pounds in joules',
      inputs: { value: 1, from: 'ftlbf', to: 'j' },
      outputs: { result: 1.355818 },
      tolerance: 2.7e-6,
    },
  ],
});
