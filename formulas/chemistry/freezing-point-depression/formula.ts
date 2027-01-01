import { check, defineFormula, f } from 'formulast';

// Cryoscopic and ebullioscopic constants of water, °C·kg/mol.
const KF = 1.86;
const KB = 0.512;

export default defineFormula({
  title: 'Freezing point depression',
  summary:
    'Finds how far a dissolved substance lowers water’s freezing point and raises its boiling point.',
  about:
    'Dissolved particles lower water’s freezing point and raise its boiling point in proportion to how many there are. The van ’t Hoff factor counts particles per formula unit: 1 for sugar, 2 for table salt, 3 for calcium chloride. The relation holds for dilute solutions. In stronger solutions the real shift can be smaller or larger than predicted: moderately salty water shifts a little less, while strong brines of table salt or calcium chloride shift more. Salt stops helping once no more dissolves. Boiling assumes sea-level pressure.',
  tags: [
    'freezing point depression',
    'boiling point elevation',
    'colligative properties',
    'molality',
    'vant hoff factor',
    'salt water',
    'how does salt lower freezing',
  ],
  equation:
    'b = (m ÷ M) ÷ kg water\nΔTf = i·Kf·b, Kf = 1.86 °C·kg/mol\nΔTb = i·Kb·b, Kb = 0.512 °C·kg/mol',
  inputs: {
    mass: f.number({ label: 'Mass dissolved', unit: 'g', min: 0, max: 1e7 }),
    molarMass: f.number({
      label: 'Molar mass of solute',
      unit: 'g/mol',
      min: 1,
      max: 1e7,
      help: 'Table salt 58.44, table sugar 342.30.',
    }),
    solventMass: f.number({ label: 'Mass of water', unit: 'kg', min: 1e-4, max: 1e6, default: 1 }),
    particles: f.number({
      label: 'Particles per formula unit (i)',
      min: 1,
      max: 10,
      default: 1,
      help: '1 for sugar, 2 for table salt.',
    }),
  },
  outputs: {
    freezing: f.number({ label: 'New freezing point', unit: '°C', decimals: 2 }),
    depression: f.number({ label: 'Freezing point lowered by', unit: '°C', decimals: 2 }),
    boiling: f.number({ label: 'New boiling point', unit: '°C', decimals: 2 }),
    elevation: f.number({ label: 'Boiling point raised by', unit: '°C', decimals: 2 }),
    molality: f.number({ label: 'Molality', unit: 'mol/kg' }),
    accuracy: f.text({ label: 'Accuracy' }),
  },
  compute: ({ mass, molarMass, solventMass, particles }) => {
    const molality = mass / molarMass / solventMass;
    check(
      molality * particles <= 20,
      'That is far too concentrated for this relation. Use less solute or more water.',
      'mass',
    );
    const depression = particles * KF * molality;
    const elevation = particles * KB * molality;
    return {
      freezing: -depression,
      depression,
      boiling: 100 + elevation,
      elevation,
      molality,
      accuracy:
        particles * molality > 2
          ? 'Rough: the real shift may be smaller or larger'
          : 'Dilute enough for a fair estimate',
    };
  },
  examples: [
    {
      title: 'Salt in a kilogram of water',
      inputs: { mass: 58.44, molarMass: 58.44, particles: 2 },
      outputs: { freezing: -3.72, elevation: 1.024, boiling: 101.024, molality: 1 },
    },
    {
      title: 'Sugar syrup',
      inputs: { mass: 100, molarMass: 342.3, solventMass: 0.5, particles: 1 },
      outputs: { depression: 1.08677 },
      tolerance: 0.00001,
    },
    {
      title: 'Salt in pasta water',
      inputs: { mass: 10, molarMass: 58.44, particles: 2 },
      outputs: { elevation: 0.175222, accuracy: 'Dilute enough for a fair estimate' },
      tolerance: 0.000001,
    },
    {
      title: 'Strong salt brine',
      inputs: { mass: 282, molarMass: 58.44, particles: 2 },
      outputs: {
        depression: 17.9507,
        accuracy: 'Rough: the real shift may be smaller or larger',
      },
      tolerance: 0.0001,
    },
  ],
});
