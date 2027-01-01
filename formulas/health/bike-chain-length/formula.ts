import { check, defineFormula, f } from 'formulast';

const PITCH = 12.7;

export default defineFormula({
  title: 'Bike chain length',
  summary:
    'Estimates the number of links a bicycle chain needs from chainstay length and gear sizes.',
  about:
    'Measure the chainstay from the center of the bottom bracket to the center of the rear axle. For derailleur bikes the classic sizing equation adds an inch of slack for the derailleur and rounds up to a whole pair of links. Wide-range setups with a cog of 42 teeth or more usually get two inches. For a single speed, the exact path around both sprockets is rounded up to a whole pair of links. Links come in pairs, each half an inch long, and the count includes the master link. On a full-suspension bike, size the chain with the suspension at its longest chainstay point.',
  tags: [
    'chain length',
    'bike chain',
    'how many links',
    'chain sizing',
    'bicycle chain length',
    'links',
    'single speed chain',
    '1x chain',
    'drivetrain',
    'cycling',
  ],
  equation:
    'derailleur: L (in) = 2C + F/4 + R/4 + A, rounded up to a whole inch\nC = chainstay (in), F and R = largest teeth, A = 1 or 2\nsingle speed: exact wrap length, rounded up\nlinks = 2 × L',
  sources: [
    {
      title: 'Park Tool, Chain length sizing',
      url: 'https://www.parktool.com/en-us/blog/repair-help/chain-length-sizing',
    },
    {
      title: 'Sheldon Brown, Derailer adjustment: chain length',
      url: 'https://www.sheldonbrown.com/derailer-adjustment.html',
    },
  ],
  caution:
    'Check the fit on the bike before riding. A chain that is too short can jam the derailleur and damage the drivetrain.',
  inputs: {
    chainstay: f.number({ label: 'Chainstay length', unit: 'mm', min: 250, max: 1500 }),
    ring: f.integer({ label: 'Largest chainring', unit: 'teeth', min: 18, max: 70 }),
    cog: f.integer({ label: 'Largest cog', unit: 'teeth', min: 9, max: 60 }),
    setup: f.choice({
      label: 'Drivetrain',
      default: 'auto',
      options: {
        auto: 'Derailleur, automatic allowance',
        one: 'Derailleur, add 1 inch',
        two: 'Derailleur, add 2 inches',
        single: 'Single speed or hub gear',
      },
    }),
    stock: f.integer({
      label: 'Links in the new chain',
      min: 80,
      max: 300,
      default: 116,
      advanced: true,
    }),
  },
  outputs: {
    links: f.integer({ label: 'Chain length', unit: 'links' }),
    inches: f.integer({ label: 'Length in inches', unit: 'in' }),
    mm: f.number({ label: 'Length in millimeters', unit: 'mm', decimals: 0 }),
    exact: f.number({ label: 'Length before rounding', unit: 'in', decimals: 2 }),
    allowance: f.optional(f.number({ label: 'Allowance added', unit: 'in' })),
    remove: f.optional(f.integer({ label: 'Links to remove from the new chain' })),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ chainstay, ring, cog, setup, stock }) => {
    const c = chainstay / PITCH;
    const r1 = 1 / (2 * Math.sin(Math.PI / ring));
    const r2 = 1 / (2 * Math.sin(Math.PI / cog));
    check(c > r1 + r2, 'Those sprockets would overlap at this chainstay length.', 'chainstay');
    let exact: number;
    let inches: number;
    let allowance: number | null = null;
    if (setup === 'single') {
      const b = Math.asin((r1 - r2) / c);
      exact = (2 * c * Math.cos(b) + ring * (0.5 + b / Math.PI) + cog * (0.5 - b / Math.PI)) / 2;
      inches = Math.ceil(exact - 1e-9);
    } else {
      allowance = setup === 'two' || (setup === 'auto' && cog >= 42) ? 2 : 1;
      exact = c + ring / 4 + cog / 4 + allowance;
      inches = Math.ceil(exact - 1e-9);
    }
    const links = inches * 2;
    return {
      links,
      inches,
      mm: links * PITCH,
      exact,
      allowance,
      remove: links <= stock ? stock - links : null,
      note: links > stock ? `A ${stock}-link chain is too short.` : null,
    };
  },
  examples: [
    {
      title: 'Road bike, 50/34',
      inputs: { chainstay: 415, ring: 50, cog: 34 },
      outputs: { exact: 54.67716535, links: 110, inches: 55, remove: 6 },
    },
    {
      title: '1x mountain bike',
      inputs: { chainstay: 430, ring: 32, cog: 51, stock: 126 },
      outputs: { allowance: 2, links: 114 },
    },
    {
      title: 'Single speed',
      inputs: { chainstay: 420, ring: 46, cog: 17, setup: 'single' },
      outputs: { exact: 49.14346828, links: 100 },
    },
    {
      title: 'Chain too short',
      inputs: { chainstay: 450, ring: 52, cog: 36, setup: 'one', stock: 112 },
      outputs: { links: 118, remove: null },
    },
  ],
});
