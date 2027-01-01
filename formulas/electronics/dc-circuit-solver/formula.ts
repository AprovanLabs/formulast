import { check, defineFormula, f } from 'formulast';
import { nodeKey, parse, solveCircuit } from './circuit';

const volt = (label: string) => f.number({ label, unit: 'V', si: true });
const amp = (label: string, help?: string) =>
  f.number({ label, unit: 'A', si: true, ...(help ? { help } : {}) });
const watt = (label: string, help?: string) =>
  f.number({ label, unit: 'W', si: true, ...(help ? { help } : {}) });

const ladder = () => {
  const out = ['V1 n0 0 10'];
  for (let i = 1; i < 20; i++)
    out.push(
      `R${i}a n${i - 1} n${i} ${100 + i}`,
      `R${i}b n${i} 0 1k`,
      `V${i + 1} m${i} n${i} 0.5`,
      `I${i} m${i} n${(i + 7) % 20} 1m`,
      `R${i}c m${i} n${(i + 3) % 20} 2k`,
    );
  return out.join('\n');
};

export default defineFormula({
  title: 'DC circuit solver',
  summary:
    'Finds every node voltage, branch current, and power in a DC circuit written as a netlist.',
  about:
    'Write one element per line as name, first node, second node, value. R is a resistor, V a voltage source whose first node is positive, and I a current source that drives current from its first node through the source to its second, as in SPICE. Node 0 or gnd is ground. Suffixes follow SPICE (k, meg, m, u, n); a bare capital M is refused as ambiguous. The circuit is solved directly by modified nodal analysis with ideal parts. Current is positive from the first node to the second through the element, so a source that delivers power shows negative power. The resistance seen at the measured node is the Thévenin resistance to ground with all sources set to zero. Up to 100 elements and 60 unknowns.',
  tags: [
    'circuit solver',
    'nodal analysis',
    'netlist',
    'spice',
    'kirchhoff',
    'dc circuit',
    'thevenin',
    'modified nodal analysis',
    'find node voltages',
    'how much current flows',
  ],
  equation:
    '[G B; Bᵀ 0]·[v; i] = [I; E]\nG: conductances 1/R, B: voltage source incidence\nI = (V₁ − V₂) ÷ R\nP = (V₁ − V₂)·I',
  sources: [
    {
      title:
        'Ho, Ruehli, and Brennan, The modified nodal approach to network analysis, IEEE Trans. Circuits and Systems, 1975',
      url: 'https://doi.org/10.1109/TCS.1975.1084078',
    },
    {
      title: 'ngspice User’s Manual, circuit description and scale factors',
      url: 'https://ngspice.sourceforge.io/docs.html',
    },
  ],
  caution:
    'Assumes ideal components and ignores ratings, heating, and tolerances. Check real parts against their datasheets before building.',
  inputs: {
    netlist: f.code({
      label: 'Netlist',
      maxLength: 6000,
      help: 'One element per line: R1 in out 4.7k, V1 in 0 12, I1 0 out 2m. 0 is ground. Start comments with *.',
    }),
    measure: f.optional(
      f.text({
        label: 'Node to measure',
        maxLength: 24,
        help: 'Optional. Leads with this node’s voltage and adds the resistance seen there.',
      }),
    ),
  },
  outputs: {
    power: watt('Total power delivered', 'Sum of the power supplied by sources that deliver it.'),
    voltage: f.optional(volt('Voltage at the measured node')),
    resistance: f.optional(
      f.number({ label: 'Resistance seen at that node', unit: 'Ω', si: true }),
    ),
    shortCurrent: f.optional(
      amp(
        'Short-circuit current at that node',
        'Norton current into a short from the node to ground.',
      ),
    ),
    dissipated: watt('Power dissipated in resistors'),
    hottest: f.optional(f.text({ label: 'Resistor dissipating most' })),
    lead: f.text({ label: 'Leading result' }),
    nodes: f.table({
      label: 'Node voltages',
      columns: { node: f.text({ label: 'Node' }), voltage: volt('Voltage') },
    }),
    elements: f.table({
      label: 'Elements',
      columns: {
        element: f.text({ label: 'Element' }),
        from: f.text({ label: 'From' }),
        to: f.text({ label: 'To' }),
        voltage: volt('Voltage'),
        current: amp('Current', 'Positive from the first node to the second.'),
        power: watt('Power absorbed', 'Negative when the element delivers power.'),
      },
    }),
    notes: f.list({ label: 'Notes', of: f.text({ label: 'Note' }) }),
  },
  headline: 'lead',
  compute: ({ netlist, measure }) => {
    const c = parse(netlist);
    const name = measure?.trim() ?? '';
    const probe = name ? c.index.get(nodeKey(name)) : undefined;
    check(
      !name || probe !== undefined,
      `No node is named "${name}". Nodes: ${c.nodes.slice(0, 12).join(', ')}${c.nodes.length > 12 ? ', …' : ''}.`,
      'measure',
    );
    const x = solveCircuit(c);
    const v = (i: number) => (i < 0 ? 0 : x[i]);
    const label = (i: number) => (i < 0 ? '0' : c.nodes[i]);
    let vScale = 0;
    let iScale = 0;
    const raw = c.elements.map((e) => {
      const dv = v(e.a) - v(e.b);
      const i = e.kind === 'R' ? dv / e.value : e.kind === 'I' ? e.value : x[e.k];
      vScale = Math.max(vScale, Math.abs(dv));
      iScale = Math.max(iScale, Math.abs(i));
      return { e, dv, i };
    });
    check(
      vScale < 1e15 && iScale < 1e15,
      'Voltages or currents come out beyond 1e15. Check the source and resistor values.',
      'netlist',
    );
    const tidy = (y: number, s: number) => (Math.abs(y) <= s * 1e-12 ? 0 : y);
    const pScale = vScale * iScale;
    let power = 0;
    let dissipated = 0;
    let hot = 0;
    let hottest: string | null = null;
    const elements = raw.map(({ e, dv, i }) => {
      const p = tidy(dv * i, pScale);
      if (e.kind === 'R') {
        dissipated += p;
        if (p > hot) [hot, hottest] = [p, e.name];
      } else if (p < 0) power -= p;
      return {
        element: e.name,
        from: label(e.a),
        to: label(e.b),
        voltage: tidy(dv, vScale),
        current: tidy(i, iScale),
        power: p,
      };
    });
    let voltage: number | null = null;
    let resistance: number | null = null;
    let shortCurrent: number | null = null;
    if (probe !== undefined) {
      voltage = tidy(v(probe), vScale);
      const r = probe < 0 ? 0 : solveCircuit(c, probe)[probe];
      resistance = r > 1e-12 ? r : 0;
      shortCurrent = resistance > 0 ? voltage / resistance : null;
    }
    return {
      power,
      voltage,
      resistance,
      shortCurrent,
      dissipated,
      hottest,
      lead: voltage === null ? 'power' : 'voltage',
      nodes: c.nodes.map((node, i) => ({ node, voltage: tidy(x[i], vScale) })),
      elements,
      notes: c.notes,
    };
  },
  checks: {
    'Currents balance at every node': (o, i) => {
      // Rounding in node voltages shows up as current through the stiffest resistor.
      let stiff = 0;
      let top = 0;
      for (const e of parse(i.netlist).elements)
        if (e.kind === 'R') stiff = Math.max(stiff, 1 / e.value);
      for (const n of o.nodes) top = Math.max(top, Math.abs(n.voltage));
      const sum = new Map<string, number>();
      let scale = 0;
      for (const e of o.elements) {
        sum.set(e.from, (sum.get(e.from) ?? 0) + e.current);
        sum.set(e.to, (sum.get(e.to) ?? 0) - e.current);
        scale = Math.max(scale, Math.abs(e.current));
      }
      for (const [n, s] of sum)
        if (Math.abs(s) > 1e-6 * scale + 1e-12 * stiff * top) return `node ${n} is off by ${s}`;
      return true;
    },
    'Power balances': (o, i) => {
      let stiff = 0;
      let top = 0;
      for (const e of parse(i.netlist).elements)
        if (e.kind === 'R') stiff = Math.max(stiff, 1 / e.value);
      for (const n of o.nodes) top = Math.max(top, Math.abs(n.voltage));
      return (
        Math.abs(o.elements.reduce((t, e) => t + e.power, 0)) <=
        1e-6 * o.power + 1e-11 * stiff * top * top
      );
    },
  },
  probes: [{ netlist: ladder(), measure: 'n15' }],
  examples: [
    {
      title: 'Unbalanced Wheatstone bridge',
      inputs: {
        netlist: 'V1 in 0 12\nR1 in a 1k\nR2 a 0 2.2k\nR3 in b 1k\nR4 b 0 2.7k\nR5 a b 4.7k',
        measure: 'a',
      },
      outputs: {
        voltage: 8.306953,
        dissipated: 0.083960899,
        nodes: [{ voltage: 12 }, { voltage: 8.306953 }, { voltage: 8.696305 }],
      },
      tolerance: 1e-5,
    },
    {
      title: 'Voltage divider',
      inputs: { netlist: 'V1 in 0 DC 9\nR1 in out 10k\nR2 out 0 4.7k', measure: 'out' },
      outputs: {
        voltage: 2.877551,
        resistance: 3197.2789,
        shortCurrent: 0.0009,
        power: 0.005510204,
      },
      tolerance: 1e-4,
    },
    {
      title: 'Three current sources',
      inputs: {
        netlist: 'I1 0 1 5\nR1 1 0 4\nR2 1 2 2\nI2 1 2 5\nR3 2 0 6\nI3 0 2 10',
      },
      outputs: { power: 675, nodes: [{ voltage: 30 }, { voltage: 45 }], hottest: 'R3' },
      tolerance: 1e-6,
    },
    {
      title: 'Floating voltage source (supernode)',
      inputs: { netlist: 'V1 1 0 20\nR1 1 2 2\nR2 2 0 4\nV2 3 2 10\nR3 3 0 8' },
      outputs: {
        power: 125,
        elements: [
          { current: -5 },
          { current: 5 },
          { current: 2.5 },
          { current: -2.5, power: -25 },
          { current: 2.5 },
        ],
      },
      tolerance: 1e-6,
    },
    {
      title: 'Mixed sources',
      inputs: {
        netlist: 'V1 in gnd 10\nR1 in out 1k\nR2 out gnd 1k\nR3 out x 500\nI1 gnd x 4m',
        measure: 'out',
      },
      outputs: { voltage: 7, resistance: 500, power: 0.066 },
      tolerance: 1e-6,
    },
  ],
  refusals: [
    { inputs: { netlist: 'V1 a 0 5\nV2 a 0 3\nR1 a 0 10' }, message: 'loop' },
    { inputs: { netlist: 'I1 0 a 1\nR1 a b 10' }, message: 'floats' },
  ],
});
