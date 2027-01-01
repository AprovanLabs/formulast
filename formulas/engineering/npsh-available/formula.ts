import { defineFormula, f } from 'formulast';
import { G } from '../_shared/common';
import { K0, maybe, need, num, only, opt, out } from '../_shared/fields';
import { liquid } from '../_shared/if97';
import { IF97_SOURCE, psat } from '../_shared/water';

export default defineFormula({
  title: 'NPSH available',
  summary:
    'Works out the net positive suction head available to a pump and its margin over what the pump needs.',
  about:
    'NPSH available is the pressure head at the pump inlet above the liquid’s vapor pressure. If it falls short of the NPSH the pump requires, the liquid boils in the impeller and cavitation follows. For water, vapor pressure and density come from the temperature. In a closed vessel holding liquid at its boiling point, such as a deaerator, surface pressure equals vapor pressure and only static head less friction remains. Take NPSH required from the pump curve at the working flow. The Hydraulic Institute’s guidance asks for a margin that depends on the service.',
  tags: [
    'npsh',
    'npsha',
    'net positive suction head',
    'cavitation',
    'suction lift',
    'pump',
    'vapor pressure',
    'fluid mechanics',
    'will my pump cavitate',
  ],
  equation:
    'NPSHa = (p surface − p vapor) ÷ (ρg) + z − h friction\nmargin = NPSHa − NPSHr\nmargin ratio = NPSHa ÷ NPSHr',
  sources: [
    { title: 'Hydraulic Institute, What is NPSH?', url: 'https://www.pumps.org/what-is-npsh/' },
    { title: 'ANSI/HI 9.6.1, Rotodynamic pumps: guideline for NPSH margin' },
    IF97_SOURCE,
  ],
  inputs: {
    fluid: f.choice({
      label: 'Liquid',
      options: { water: 'Water', custom: 'Other liquid' },
      default: 'water',
    }),
    temperature: num('Water temperature', '°C', 0.01, 300, {
      default: 20,
      when: { fluid: 'water' },
    }),
    vaporPressure: only({ fluid: 'custom' }, 'Vapor pressure, absolute', 'kPa', 0, 1e5),
    density: only({ fluid: 'custom' }, 'Liquid density', 'kg/m³', 100, 25000),
    surface: num('Absolute pressure on liquid surface', 'kPa', 0.1, 1e5, {
      default: 101.325,
      help: 'Atmospheric pressure for an open tank; lower it for altitude.',
    }),
    static: num('Liquid level above pump centerline', 'm', -100, 1000, {
      help: 'Negative when the pump lifts from below.',
    }),
    friction: num('Suction line losses', 'm', 0, 1000, { default: 0.5 }),
    required: opt('NPSH required by pump', 'm', 0.01, 1000),
  },
  outputs: {
    available: out('NPSH available', 'm', { decimals: 2 }),
    margin: maybe('Margin over NPSH required', 'm', { decimals: 2 }),
    ratio: maybe('Margin ratio', '', { decimals: 2 }),
    verdict: f.text({ label: 'Assessment' }),
    pressureHead: out('Surface pressure head', 'm', { decimals: 2 }),
    vaporHead: out('Vapor pressure head', 'm', { decimals: 2 }),
    pv: out('Vapor pressure', 'kPa', { decimals: 2 }),
    rho: out('Density', 'kg/m³', { decimals: 1 }),
  },
  compute: (i) => {
    let pv: number;
    let rho: number;
    if (i.fluid === 'water') {
      const T = i.temperature + K0;
      const P = psat(T);
      pv = P * 1000;
      rho = 1 / liquid(T, Math.max(P, i.surface / 1000)).v;
    } else {
      pv = need(i.vaporPressure, 'vaporPressure', 'the vapor pressure');
      rho = need(i.density, 'density', 'the density');
    }
    const head = (kpa: number) => (kpa * 1000) / (rho * G);
    const available = head(i.surface - pv) + i.static - i.friction;
    const margin = i.required === null ? null : available - i.required;
    let verdict = 'Enter NPSH required to judge the margin';
    if (available <= 0) verdict = 'No suction head: the liquid flashes at the inlet';
    else if (margin !== null)
      verdict =
        margin <= 0
          ? 'Too little: cavitation expected'
          : 'Above NPSH required; confirm the margin suits the service';
    return {
      available,
      margin,
      ratio: i.required === null ? null : available / i.required,
      verdict,
      pressureHead: head(i.surface),
      vaporHead: head(pv),
      pv,
      rho,
    };
  },
  examples: [
    {
      title: 'Cold water from an open sump',
      inputs: { temperature: 20, static: -3, friction: 0.8, required: 4 },
      outputs: { available: 6.31188078, margin: 2.31188078, pv: 2.339 },
      tolerance: 0.005,
    },
    {
      title: 'Hot water at 80 °C',
      inputs: { temperature: 80, static: 2, friction: 1, required: 5 },
      outputs: { available: 6.65682472, ratio: 1.33136494 },
      tolerance: 0.005,
    },
    {
      title: 'Hydrocarbon at its bubble point',
      inputs: {
        fluid: 'custom',
        vaporPressure: 500,
        density: 600,
        surface: 500,
        static: 6,
        friction: 1.2,
        required: 3,
      },
      outputs: { available: 4.8, margin: 1.8, ratio: 1.6 },
    },
  ],
});
