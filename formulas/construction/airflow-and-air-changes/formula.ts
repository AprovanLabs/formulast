import { check, defineFormula, f } from 'formulast';
import { AIR, M, unitsInput } from '../_shared/measures';

export default defineFormula({
  title: 'Airflow and air changes',
  summary:
    'Converts among airflow, air changes per hour, and the sensible heat that moving air carries.',
  about:
    'Give one of airflow, air changes per hour, or sensible heat, and the others follow. Air changes compare the hourly airflow with the room volume. Sensible heat is what warms or cools the air without changing its moisture, using the standard sea-level factor of 1.08 BTU/h per cfm per °F, or 0.335 W per m³/h per °C. Supply air for cooling usually arrives about 11 °C (20 °F) below room temperature. Air at altitude carries less heat, and cooling coils also remove moisture, which this leaves out.',
  tags: [
    'air changes per hour',
    'ach',
    'cfm',
    'airflow',
    'ventilation',
    'sensible heat',
    'hvac',
    'exhaust fan',
    'how much cfm do i need',
  ],
  equation:
    'airflow (m³/h) = volume × air changes; cfm = ft³ × air changes ÷ 60\nheat (W) = 0.335 × m³/h × ΔT (°C)\nheat (BTU/h) = 1.08 × cfm × ΔT (°F)',
  sources: [{ title: 'ASHRAE Handbook—Fundamentals, sensible heat equation for standard air' }],
  solve: { inputs: ['airflow', 'changes', 'heat'], count: 1 },
  headline: 'lead',
  inputs: {
    units: unitsInput('m³/h, W', 'cfm, BTU/h'),
    airflow: M.air.opt('Airflow', 1, 1e6),
    changes: f.optional(
      f.number({ label: 'Air changes per hour', unit: '1/h', min: 0.01, max: 1000 }),
    ),
    heat: M.heat.opt('Sensible heat', 1, 1e7),
    volume: M.vol3.opt('Room volume', 0.5, 1e6, {
      help: 'Floor area × ceiling height. Needed for air changes.',
    }),
    delta: M.delta.def('Temperature difference', 11, 20, 0.5, 80, {
      us: [1, 150],
      help: 'Between supply air and room air, or between indoors and outdoors for ventilation.',
    }),
  },
  outputs: {
    flow: M.air.out('Airflow', 1),
    ach: f.optional(f.number({ label: 'Air changes per hour', unit: '1/h', decimals: 2 })),
    carried: M.heat.out('Sensible heat carried', 0),
    perSecond: f.number({ label: 'Airflow in liters per second', unit: 'L/s', decimals: 1 }),
    minutes: f.optional(f.number({ label: 'Time for one air change', unit: 'min', decimals: 1 })),
    lead: f.text({ label: 'Lead' }),
  },
  compute: (i) => {
    const u = i.units;
    check(
      [i.airflow, i.changes, i.heat].filter((v) => v !== null).length === 1,
      'Give exactly one of airflow, air changes, or sensible heat.',
    );
    const vol = i.volume === null ? null : M.vol3.si(i.volume, u);
    const dt = M.delta.si(i.delta, u);
    let q: number;
    if (i.airflow !== null) q = M.air.si(i.airflow, u);
    else if (i.changes !== null) {
      check(vol !== null, 'Enter the room volume to work from air changes.', 'volume');
      q = vol * i.changes;
    } else q = M.heat.si(i.heat!, u) / (AIR * dt);
    const ach = vol === null ? null : q / vol;
    return {
      flow: M.air.show(q, u),
      ach,
      carried: M.heat.show(q * AIR * dt, u),
      perSecond: q / 3.6,
      minutes: ach === null ? null : 60 / ach,
      lead: i.airflow === null ? 'flow' : ach === null ? 'carried' : 'ach',
    };
  },
  examples: [
    {
      title: 'Bathroom fan at 8 air changes',
      inputs: { units: 'imperial', changes: 8, volume: 600 },
      outputs: { flow: 80, carried: 1728, minutes: 7.5 },
    },
    {
      title: 'Airflow to remove 1,200 W',
      inputs: { heat: 1200, volume: 60, delta: 10 },
      outputs: { flow: 357.855, ach: 5.96426 },
      tolerance: 0.001,
    },
    {
      title: 'Heat carried by 1,000 cfm',
      inputs: { units: 'imperial', airflow: 1000 },
      outputs: { carried: 21600, ach: null, perSecond: 471.947 },
      tolerance: 0.001,
    },
    {
      title: 'Air changes from a known flow',
      inputs: { airflow: 150, volume: 50 },
      outputs: { ach: 3, minutes: 20 },
    },
  ],
  refusals: [
    { inputs: { changes: 5 }, message: 'room volume' },
    { inputs: { airflow: 100, changes: 5, volume: 50 }, message: 'exactly one' },
  ],
});
