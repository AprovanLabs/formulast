import { check, defineFormula, f } from 'formulast';
import { AWG_SIZES, INSTALL_CAUTION, METAL_OPTIONS, METRIC_SIZES } from '../_shared/circuits';

type Fit = [number, number];
type Fits = Record<'a1' | 'b1' | 'b2' | 'c' | 'cLarge', Fit>;
const fits = (a1: Fit, b1: Fit, b2: Fit, c: Fit, cLarge: Fit = c): Fits => ({
  a1,
  b1,
  b2,
  c,
  cLarge,
});

// I = a × S^m at 30 °C ambient, from IEC 60364-5-52:2009 Table D.52.1.
const CURVES: Record<string, Fits> = {
  pvc2copper: fits([11.2, 0.6118], [13.5, 0.625], [13.1, 0.6], [15, 0.625]),
  pvc2aluminum: fits([8.61, 0.616], [10.51, 0.6254], [10.24, 0.5994], [11.6, 0.625], [10.55, 0.64]),
  xlpe2copper: fits([14.9, 0.611], [17.76, 0.625], [17.25, 0.6], [18.77, 0.628], [17, 0.65]),
  xlpe2aluminum: fits([11.6, 0.615], [13.95, 0.627], [13.5, 0.603], [14.8, 0.625], [12.6, 0.648]),
  pvc3copper: fits([10.4, 0.605], [11.84, 0.628], [11.65, 0.6005], [13.5, 0.625], [12.4, 0.635]),
  pvc3aluminum: fits([7.94, 0.612], [9.265, 0.627], [9.03, 0.601], [10.5, 0.625], [9.536, 0.6324]),
  xlpe3copper: fits([13.34, 0.611], [15.62, 0.6252], [15.17, 0.6], [17, 0.623], [15.4, 0.635]),
  xlpe3aluminum: fits([10.9, 0.605], [12.3, 0.63], [11.95, 0.605], [13.5, 0.625], [11.5, 0.639]),
};

// Overcurrent limits for small conductors in NEC 240.4(D).
const SMALL: Record<string, Record<string, number>> = {
  copper: { awg14: 15, awg12: 20, awg10: 30 },
  aluminum: { awg12: 15, awg10: 25 },
};

// Reductions that keep every AWG estimate at or below its NEC Table 310.16 value.
const AWG_SMALL_SHARE = 0.88; // 14 to 10 AWG
const AWG_SHARE = 0.94;
// The B1 and B2 fits run high above this size.
const CONDUIT_FIT_MAX = 120;

const estimating = { basis: ['metric', 'awg'] };

export default defineFormula({
  title: 'Wire ampacity',
  summary:
    'Finds the smallest conductor for a load after correcting for ambient heat and bundled wires.',
  about:
    'Hotter air and bundled conductors reduce a wire’s rating, and air cooler than the reference earns no extra credit. Give ratings from your cable datasheet or code table to correct them exactly, or let the formula estimate a size from the curve fits behind the IEC 60364-5-52 tables. Metric estimates for conduit stop at 120 mm², where those fits start to run high. AWG estimates go up to 4/0. They scale the 70 °C fit for three loaded conductors in conduit to your rating, then take off 12% for 14 to 10 AWG and 6% for larger sizes, and correct for heat in 5 °C steps, so they lean conservative and may suggest one size more than NEC Table 310.16 requires. Breakers and lugs are usually limited to 60 or 75 °C, so an AWG result never exceeds the wire’s uncorrected rating at the terminal temperature. Buried cable, voltage drop on long runs, and harmonics are not covered.',
  tags: [
    'ampacity',
    'wire size',
    'current carrying capacity',
    'derating',
    'cable sizing',
    'temperature correction',
    'awg',
    'wiring',
    'how many amps can a wire carry',
  ],
  equation:
    'k = min(1, √((Tc − Ta) ÷ (Tc − T₀)))\ncorrected = min(I₀ × k × g, upper limit)\nneeded rating = design load ÷ (k × g)\nestimate: I₀ = a × S^m (S in mm², T₀ = 30 °C)\nAWG limit = I₀ at the terminal rating\nTc insulation rating, Ta ambient, g bundling factor',
  sources: [
    { title: 'IEC 60364-5-52:2009, Annex D, Table D.52.1 (coefficients and exponents)' },
    {
      title: 'Technokabel, Technical Guide, long-term current carrying capacity',
      url: 'https://www.technokabel.com/wp-content/uploads/2026/04/Informator-techniczny_EN_2510.pdf',
    },
    { title: 'NFPA 70 (NEC) 310.15(B), ambient temperature correction equation' },
    { title: 'NFPA 70 (NEC) 110.14(C), terminal temperature limits' },
    {
      title: 'HELUKABEL, Allowable Ampacity Tables (worked example)',
      url: 'https://www.helukabel.us/HELUKABEL/Publications/Technical-Documents/Allowable-Ampacity-Tables.pdf',
    },
  ],
  caution: INSTALL_CAUTION,
  inputs: {
    basis: f.choice({
      label: 'Ratings from',
      default: 'metric',
      options: {
        metric: 'Estimate, metric sizes',
        awg: 'Conservative estimate, AWG sizes',
        known: 'Ratings I enter',
      },
    }),
    load: f.number({ label: 'Load current', unit: 'A', min: 0.1, max: 5000 }),
    continuous: f.number({
      label: 'Continuous load',
      unit: 'A',
      min: 0,
      max: 5000,
      default: 0,
      help: 'The part of the load that runs for three hours or more.',
    }),
    ambient: f.number({
      label: 'Ambient temperature',
      unit: '°C',
      min: -40,
      max: 200,
      default: 30,
      help: 'The warmest the surroundings get. Cooler air earns no extra credit.',
    }),
    rating: f.number({
      label: 'Insulation temperature rating',
      unit: '°C',
      min: 40,
      max: 250,
      default: 70,
      help: '70 °C for PVC and 90 °C for XLPE.',
      follows: {
        basis: {
          awg: {
            default: 60,
            help: '60, 75, or 90 °C, as marked on the wire. NM cable is rated at 60 °C.',
          },
          known: { default: 90, help: 'The rating that goes with the values you entered.' },
        },
      },
    }),
    terminals: f.choice({
      label: 'Terminal rating',
      default: 'auto',
      when: { basis: 'awg' },
      options: {
        auto: 'Automatic (60 °C up to 100 A, 75 °C above)',
        t60: '60 °C',
        t75: '75 °C',
      },
      help: 'Choose 75 °C on smaller circuits only when the equipment at both ends is listed for it.',
    }),
    bundling: f.number({
      label: 'Bundling factor',
      unit: '×',
      min: 0.1,
      max: 1,
      step: 0.05,
      default: 1,
      help: 'From your code or datasheet. Under the NEC, 4–6 current-carrying conductors take 0.8.',
    }),
    metal: f.choice({
      label: 'Conductor',
      default: 'copper',
      options: METAL_OPTIONS,
      when: estimating,
    }),
    installation: f.choice({
      label: 'Installation',
      default: 'b1',
      when: { basis: 'metric' },
      options: {
        b1: 'Single wires in conduit (B1)',
        b2: 'Multicore cable in conduit (B2)',
        a1: 'Wires in conduit in an insulated wall (A1)',
        c: 'Cable clipped to a wall (C)',
      },
    }),
    loaded: f.choice({
      label: 'Loaded conductors in the circuit',
      default: 'three',
      when: { basis: 'metric' },
      options: { two: 'Two (single phase or DC)', three: 'Three (three phase)' },
    }),
    candidates: f.table({
      label: 'Candidate conductors',
      when: { basis: 'known' },
      min: 1,
      max: 40,
      help: 'Uncorrected ratings from the datasheet or code table. The example values are for copper THHN at 90 °C, limited by 75 °C terminals and the 30 A cap on 10 AWG.',
      columns: {
        name: f.text({ label: 'Conductor', maxLength: 40 }),
        amps: f.number({ label: 'Rating', unit: 'A', min: 0.1, max: 10000 }),
        cap: f.optional(
          f.number({
            label: 'Upper limit',
            unit: 'A',
            min: 0.1,
            max: 10000,
            help: 'Ceiling applied after correction, such as the rating at your terminal temperature.',
          }),
        ),
      },
      default: [
        { name: '10 AWG', amps: 40, cap: 30 },
        { name: '8 AWG', amps: 55, cap: 50 },
        { name: '6 AWG', amps: 75, cap: 65 },
      ],
    }),
    reference: f.number({
      label: 'Ambient the ratings assume',
      unit: '°C',
      min: -20,
      max: 100,
      default: 30,
      when: { basis: 'known' },
    }),
    smallLimits: f.boolean({
      label: 'Apply small-wire limits',
      default: true,
      advanced: true,
      when: { basis: 'awg' },
      help: 'Caps 14, 12, and 10 AWG copper at 15, 20, and 30 A, and 12 and 10 AWG aluminum at 15 and 25 A, as NEC 240.4(D) does.',
    }),
    margin: f.percent({
      label: 'Sizing for continuous load',
      min: 100,
      max: 200,
      default: 125,
      advanced: true,
    }),
  },
  outputs: {
    size: f.text({
      label: 'Smallest conductor',
      follows: {
        basis: {
          awg: { label: 'Smallest conductor (conservative estimate)' },
          metric: { label: 'Smallest conductor (estimate)' },
        },
      },
    }),
    capacity: f.optional(f.number({ label: 'Its corrected ampacity', unit: 'A', decimals: 1 })),
    base: f.optional(f.number({ label: 'Its uncorrected rating', unit: 'A', decimals: 1 })),
    terminal: f.optional(f.number({ label: 'Terminal limit applied', unit: '°C' })),
    design: f.number({ label: 'Design load', unit: 'A', decimals: 1 }),
    needed: f.number({ label: 'Uncorrected rating needed', unit: 'A', decimals: 1 }),
    heat: f.number({ label: 'Temperature factor', decimals: 3 }),
    total: f.number({ label: 'Combined factor', decimals: 3 }),
    note: f.optional(f.text({ label: 'Note' })),
    options: f.table({
      label: 'Conductors compared',
      columns: {
        name: f.text({ label: 'Conductor' }),
        uncorrected: f.number({ label: 'Uncorrected', unit: 'A', decimals: 1 }),
        corrected: f.number({ label: 'Corrected', unit: 'A', decimals: 1 }),
        enough: f.boolean({ label: 'Enough' }),
      },
    }),
  },
  compute: (x) => {
    check(x.continuous <= x.load, 'The continuous load can’t exceed the total load.', 'continuous');
    const reference = x.basis === 'known' ? x.reference : 30;
    check(
      x.rating > reference,
      'The insulation rating must be above the ambient the ratings assume.',
      'rating',
    );
    check(
      x.ambient < x.rating,
      'The ambient temperature must be below the insulation rating.',
      'ambient',
    );
    // The NEC table groups ambient temperatures in 5 °C bands, so AWG estimates use the top of each.
    const ambient = x.basis === 'awg' ? Math.ceil(x.ambient / 5) * 5 : x.ambient;
    const heat = Math.min(1, Math.sqrt((x.rating - ambient) / (x.rating - reference)));
    const total = heat * x.bundling;
    const design = x.load + x.continuous * (x.margin / 100 - 1);

    let list: { name: string; amps: number; cap: number | null }[];
    let note: string | null = null;
    let none = 'Consider parallel runs or a lower load per circuit.';
    let terminal: number | null = null;
    const hottest = x.rating - (x.basis === 'metric' ? 10 : 5);
    const checkHeat = () =>
      check(
        x.ambient <= hottest,
        `Correction for ${x.rating} °C insulation stops at an ambient of ${hottest} °C.`,
        'ambient',
      );
    if (x.basis === 'known') {
      checkHeat();
      list = x.candidates.slice().sort((a, b) => a.amps - b.amps);
      if (list.some((c) => c.cap === null))
        note =
          'Some candidates have no upper limit. Add one when terminals or small-wire rules cap the conductor.';
    } else if (x.basis === 'metric') {
      check(
        x.rating === 70 || x.rating === 90,
        'Metric estimates cover 70 °C (PVC) and 90 °C (XLPE). For other ratings, enter your own.',
        'rating',
      );
      checkHeat();
      const curve =
        CURVES[`${x.rating === 90 ? 'xlpe' : 'pvc'}${x.loaded === 'two' ? 2 : 3}${x.metal}`];
      const conduit = x.installation === 'b1' || x.installation === 'b2';
      if (conduit)
        none =
          'Estimates for conduit stop at 120 mm². Enter ratings from your code table or datasheet for larger conductors.';
      list = METRIC_SIZES.filter(
        (s) => (x.metal === 'copper' || s.area >= 16) && (!conduit || s.area <= CONDUIT_FIT_MAX),
      ).map((s) => {
        const [a, m] = curve[x.installation === 'c' && s.area > 16 ? 'cLarge' : x.installation];
        // The fit treats nominal 50 mm² cable as 47.5 mm².
        return { name: s.name, amps: a * (s.area === 50 ? 47.5 : s.area) ** m, cap: null };
      });
    } else {
      check(
        [60, 75, 90].includes(x.rating),
        'AWG estimates cover insulation rated 60, 75, or 90 °C. For other ratings, enter your own.',
        'rating',
      );
      checkHeat();
      const asked =
        x.terminals === 'auto' ? (design > 100 ? 75 : 60) : x.terminals === 't75' ? 75 : 60;
      const limit = Math.min(asked, x.rating);
      terminal = limit;
      const [a, m] = CURVES[`pvc3${x.metal}`].b1;
      list = AWG_SIZES.filter(
        (s) => s.area < 110 && (x.metal === 'copper' || s.key !== 'awg14'),
      ).map((s) => {
        const small = SMALL[x.metal][s.key];
        const fit = a * s.area ** m * (small ? AWG_SMALL_SHARE : AWG_SHARE);
        const at = (t: number) => fit * Math.sqrt((t - 30) / 40);
        return {
          name: s.name,
          amps: at(x.rating),
          cap: Math.min(at(limit), x.smallLimits ? (small ?? Infinity) : Infinity),
        };
      });
      note = `Conservative estimate with ${limit} °C terminals. It may suggest one size more than the code table requires. Confirm against the table.`;
      none =
        'AWG estimates stop at 4/0. Enter ratings from your code table or datasheet for larger conductors.';
    }

    const rows = list.map((c) => {
      const corrected = Math.min(c.amps * total, c.cap ?? Infinity);
      return { name: c.name, uncorrected: c.amps, corrected, enough: corrected >= design };
    });
    const at = rows.findIndex((r) => r.enough);
    const pick = at < 0 ? null : rows[at];
    const from = x.basis === 'known' ? 0 : Math.max(0, (at < 0 ? rows.length - 1 : at) - 2);
    return {
      size: pick ? pick.name : 'None of these is large enough',
      capacity: pick ? pick.corrected : null,
      base: pick ? pick.uncorrected : null,
      terminal,
      design,
      needed: design / total,
      heat,
      total,
      note: pick ? note : none,
      options: x.basis === 'known' ? rows : rows.slice(from, from + 5),
    };
  },
  examples: [
    {
      title: '40 A in a warm conduit',
      inputs: { load: 40, ambient: 40, bundling: 0.8 },
      outputs: {
        size: '16 mm²',
        heat: 0.8660254,
        needed: 57.7350269,
        base: 67.536578,
        capacity: 46.7907138,
      },
    },
    {
      title: 'XLPE cable on a wall',
      inputs: { load: 100, rating: 90, installation: 'c', loaded: 'two' },
      outputs: { size: '16 mm²', capacity: 107.0660109 },
    },
    {
      title: 'Aluminum feeder',
      inputs: { load: 63, metal: 'aluminum' },
      outputs: { size: '25 mm²', capacity: 69.719427 },
    },
    {
      title: '40 A continuous EV charger',
      inputs: { basis: 'awg', load: 40, continuous: 40, rating: 75, terminals: 't75' },
      outputs: { size: '6 AWG', design: 50, capacity: 59.9612805, terminal: 75 },
    },
    {
      title: '160 A feeder with 90 °C wire',
      inputs: { basis: 'awg', load: 160, rating: 90 },
      outputs: { size: '2/0 AWG', capacity: 166.1801589, terminal: 75 },
    },
    {
      title: '17 A in a bundled conduit',
      inputs: { basis: 'awg', load: 17, bundling: 0.8 },
      outputs: { size: '10 AWG', capacity: 20.4783009, terminal: 60 },
    },
    {
      title: 'Cold surroundings',
      inputs: { basis: 'awg', load: 60, ambient: -20 },
      outputs: { size: '4 AWG', heat: 1, capacity: 65.5108669 },
    },
    {
      title: 'Terminal limit on entered ratings',
      inputs: { basis: 'known', load: 54 },
      outputs: { size: '6 AWG', capacity: 65 },
    },
    {
      title: 'Datasheet ratings at 40 °C',
      inputs: { basis: 'known', load: 40, ambient: 40, bundling: 0.8 },
      outputs: { size: '8 AWG', capacity: 40 },
      tolerance: 0.5,
    },
    {
      title: 'Datasheet ratings with a ceiling',
      inputs: {
        basis: 'known',
        load: 45,
        bundling: 0.8,
        candidates: [
          { name: '8 AWG', amps: 55 },
          { name: '6 AWG', amps: 75, cap: 65 },
        ],
      },
      outputs: {
        size: '6 AWG',
        capacity: 60,
        options: [{ corrected: 44, enough: false }, { corrected: 60 }],
      },
    },
  ],
  refusals: [
    { inputs: { load: 10, ambient: 75 }, message: 'below the insulation rating' },
    { inputs: { load: 10, continuous: 12 }, message: 'continuous load' },
    { inputs: { load: 10, ambient: 68 }, message: 'stops at an ambient of 60' },
    { inputs: { basis: 'awg', load: 10, ambient: 58 }, message: 'stops at an ambient of 55' },
  ],
});
