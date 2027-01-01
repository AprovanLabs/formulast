import { check, defineFormula, f, solve } from 'formulast';
import { labels, M, measure, unitsInput, up } from '../_shared/measures';

// Roughness in mm from the ASHRAE duct design chapter.
const DUCTS = {
  steel: ['Galvanized steel', 0.09],
  smooth: ['Smooth plastic or aluminum', 0.03],
  board: ['Fibrous glass duct board', 0.9],
  flex: ['Flexible duct, fully stretched', 3],
} as const;

const RATE = measure('Pa/m', 'inH₂O/100 ft', 249.0889 / 30.48);
const SPEED = measure('m/s', 'ft/min', 0.00508);
const RHO = 1.204;

/** Friction loss in Pa/m for airflow q (m³/s) in a round duct of diameter d (m). */
function loss(q: number, d: number, rough: number) {
  const v = q / ((Math.PI * d * d) / 4);
  const re = 66400 * d * v;
  const rel = rough / 1000 / d;
  let fr = 0.11 * (rel + 68 / re) ** 0.25;
  for (let n = 0; n < 12; n++)
    fr = (-2 * Math.log10(rel / 3.7 + 2.51 / (re * Math.sqrt(fr)))) ** -2;
  return ((fr / d) * RHO * v * v) / 2;
}
const equivalent = (a: number, b: number) => (1.3 * (a * b) ** 0.625) / (a + b) ** 0.25;

export default defineFormula({
  title: 'Duct size',
  summary:
    'Sizes a round air duct for an airflow and friction rate, and finds an equivalent rectangle.',
  about:
    'Uses the equal-friction method from the ASHRAE duct design chapter for standard air at sea level. Homes are often designed near 0.8 Pa/m (0.1 in of water per 100 ft), and a lower rate gives larger, quieter ducts. The rectangular size has the same friction loss at the same airflow, by Huebscher’s formula. Keep its sides within about 4 to 1. Flexible duct that sags or is compressed loses far more pressure than shown here. Elbows and other fittings add losses of their own.',
  tags: [
    'duct size',
    'ductulator',
    'ductwork',
    'hvac',
    'friction rate',
    'cfm',
    'equivalent diameter',
    'air duct',
    'what size duct do i need',
  ],
  equation:
    'Δp/L = (f ÷ D) × ρV² ÷ 2\n1/√f = −2 log₁₀(ε/(3.7D) + 2.51/(Re√f))\nRe = 66,400 × D × V (SI)\nDe = 1.30 (ab)^0.625 ÷ (a + b)^0.25',
  sources: [
    { title: 'ASHRAE Handbook—Fundamentals, Duct Design chapter (Darcy and Colebrook equations)' },
    {
      title:
        'Huebscher, Friction equivalents for round, square and rectangular ducts, ASHVE Transactions 54 (1948)',
    },
  ],
  inputs: {
    units: unitsInput('m³/h, mm', 'cfm, in'),
    airflow: M.air.need('Airflow', 10, 200000, { us: [10, 100000] }),
    rate: RATE.def('Friction rate', 0.8, 0.1, 0.05, 20, { us: [0.01, 2.5] }),
    duct: f.choice({ label: 'Duct material', default: 'steel', options: labels(DUCTS) }),
    side: M.mm.def('Fixed side of rectangular duct', 200, 8, 50, 3000, {
      us: [2, 120],
      help: 'Usually the height that fits between joists.',
    }),
  },
  outputs: {
    nominal: M.mm.out('Round duct size, rounded up', 0),
    exact: M.mm.out('Exact round diameter', 0, { decimals: 1 }),
    speed: SPEED.out('Air speed in round duct', 1, { decimals: 0 }),
    actual: RATE.out('Friction rate in round duct', 2, { decimals: 3 }),
    rectangle: f.text({ label: 'Equivalent rectangular duct' }),
    rectSide: M.mm.out('Other side of rectangle', 0),
    rectSpeed: SPEED.out('Air speed in rectangle', 1, { decimals: 0 }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const u = i.units;
    const us = u === 'imperial';
    const q = M.air.si(i.airflow, u) / 3600;
    const target = RATE.si(i.rate, u);
    const rough = DUCTS[i.duct][1];
    const logd = solve(
      (x) => Math.log(loss(q, Math.exp(x), rough) / target),
      Math.log(0.01),
      Math.log(10),
    );
    check(logd !== null, 'No duct between 10 mm and 10 m fits these values.', 'airflow');
    const d = Math.exp(logd) * 1000; // mm
    const step = us ? 25.4 : 10;
    const round = up(d / step) * step;
    const speed = q / ((Math.PI * (round / 1000) ** 2) / 4);
    const a = M.mm.si(i.side, u);
    const b = solve((x) => equivalent(a, x) - d, 1, 1e6);
    check(b !== null, 'That fixed side is too small for this airflow.', 'side');
    const rb = up(b / step) * step;
    const show = (x: number) => Math.round(M.mm.show(x, u));
    const notes: string[] = [];
    if (Math.max(a, rb) / Math.min(a, rb) > 4)
      notes.push('The rectangle is flatter than 4 to 1. Try a different fixed side.');
    if (speed > 4.57)
      notes.push('Air moves faster than 900 ft/min (4.6 m/s), which can be noisy in a home.');
    return {
      nominal: show(round),
      exact: M.mm.show(d, u),
      speed: SPEED.show(speed, u),
      actual: RATE.show(loss(q, round / 1000, rough), u),
      rectangle: `${show(a)} × ${show(rb)} ${us ? 'in' : 'mm'}`,
      rectSide: show(rb),
      rectSpeed: SPEED.show(q / ((a * rb) / 1e6), u),
      note: notes.length ? notes.join(' ') : null,
    };
  },
  // Expected values come from a separate implementation of the ASHRAE equations.
  examples: [
    {
      title: '400 cfm branch',
      inputs: { units: 'imperial', airflow: 400 },
      outputs: { nominal: 10, exact: 9.68, rectSide: 10, rectangle: '8 × 10 in' },
      tolerance: 0.08,
    },
    {
      title: '500 m³/h supply',
      inputs: { airflow: 500 },
      outputs: { nominal: 230, exact: 220.3, rectSide: 210, rectangle: '200 × 210 mm' },
      tolerance: 1.5,
    },
    {
      title: 'Friction in a 230 mm duct',
      inputs: { airflow: 500 },
      outputs: { actual: 0.648, speed: 3.343 },
      tolerance: 0.012,
    },
    {
      title: 'Flexible duct to a bedroom',
      inputs: { units: 'imperial', airflow: 200, rate: 0.08, duct: 'flex', side: 6 },
      outputs: { nominal: 9, exact: 8.85, rectSide: 12 },
      tolerance: 0.1,
    },
    {
      title: 'Large commercial main',
      inputs: { airflow: 20000, rate: 1, side: 500 },
      outputs: { exact: 845.3 },
      tolerance: 6,
    },
  ],
});
