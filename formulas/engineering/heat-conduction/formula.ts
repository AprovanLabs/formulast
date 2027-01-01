import { check, defineFormula, f, sum } from 'formulast';

export default defineFormula({
  title: 'Heat conduction',
  summary: 'Finds steady heat flow through one or more flat layers by conduction.',
  about:
    'Fourier’s law gives the heat crossing a flat slab once temperatures have settled. Stack layers in series and their thermal resistances add. Typical conductivities in W/m·K are about 0.04 for mineral wool, 0.13 for softwood, 0.7 for brick, 1.4 for concrete, 1 for glass, and 50 for steel. Surface air films add resistance too; enter their combined value if your temperatures are air temperatures.',
  tags: [
    'heat transfer',
    'conduction',
    'fourier law',
    'thermal conductivity',
    'heat loss',
    'u value',
    'thermal resistance',
    'insulation',
    'how much heat flows through',
  ],
  equation: 'R = Σ (thickness ÷ k) + surface resistance\nQ = A × ΔT ÷ R\nU = 1 ÷ R',
  inputs: {
    layers: f.table({
      label: 'Layers, hot side first',
      min: 1,
      max: 12,
      columns: {
        name: f.text({ label: 'Layer', maxLength: 40 }),
        thickness: f.number({ label: 'Thickness', unit: 'mm', min: 0.01, max: 1e5 }),
        k: f.number({ label: 'Conductivity', unit: 'W/m·K', min: 0.001, max: 5000, step: 0.01 }),
      },
    }),
    area: f.number({ label: 'Area', unit: 'm²', min: 1e-6, max: 1e7 }),
    hot: f.number({ label: 'Hot side temperature', unit: '°C', min: -273, max: 5000 }),
    cold: f.number({ label: 'Cold side temperature', unit: '°C', min: -273, max: 5000 }),
    inside: f.number({
      label: 'Hot-side surface resistance',
      unit: 'm²·K/W',
      min: 0,
      max: 100,
      step: 0.01,
      default: 0,
      advanced: true,
      help: 'About 0.13 for an indoor wall surface.',
    }),
    outside: f.number({
      label: 'Cold-side surface resistance',
      unit: 'm²·K/W',
      min: 0,
      max: 100,
      step: 0.01,
      default: 0,
      advanced: true,
      help: 'About 0.04 for an outdoor wall surface.',
    }),
  },
  outputs: {
    heat: f.number({ label: 'Heat flow', unit: 'W' }),
    flux: f.number({ label: 'Heat flux', unit: 'W/m²' }),
    resistance: f.number({ label: 'Total thermal resistance', unit: 'm²·K/W' }),
    u: f.number({ label: 'U-value', unit: 'W/m²·K' }),
    daily: f.number({ label: 'Energy per day', unit: 'kWh' }),
    profile: f.table({
      label: 'Through the layers',
      columns: {
        name: f.text({ label: 'Layer' }),
        r: f.number({ label: 'Resistance', unit: 'm²·K/W' }),
        after: f.number({ label: 'Temperature after', unit: '°C', decimals: 1 }),
      },
    }),
  },
  compute: ({ layers, area, hot, cold, inside, outside }) => {
    check(hot >= cold, 'The hot side must be at least as warm as the cold side.', 'hot');
    const rs = layers.map((l) => l.thickness / 1000 / l.k);
    const resistance = sum(rs) + inside + outside;
    const flux = (hot - cold) / resistance;
    let t = hot - flux * inside;
    const heat = flux * area;
    return {
      heat,
      flux,
      resistance,
      u: 1 / resistance,
      daily: (heat * 24) / 1000,
      profile: layers.map((l, i) => {
        t -= flux * rs[i];
        return { name: l.name, r: rs[i], after: t };
      }),
    };
  },
  examples: [
    {
      title: 'Insulated brick wall',
      inputs: {
        layers: [
          { name: 'Plasterboard', thickness: 12.5, k: 0.25 },
          { name: 'Mineral wool', thickness: 100, k: 0.04 },
          { name: 'Brick', thickness: 100, k: 0.8 },
        ],
        area: 10,
        hot: 20,
        cold: 0,
      },
      outputs: {
        resistance: 2.675,
        flux: 7.47663551,
        heat: 74.7663551,
        profile: [{ after: 19.6261682 }, { after: 0.934579439 }, { after: 0 }],
      },
    },
    {
      title: 'Single glass pane',
      inputs: { layers: [{ name: 'Glass', thickness: 5, k: 1 }], area: 2, hot: 21, cold: 20 },
      outputs: { heat: 400, daily: 9.6 },
    },
    {
      title: 'With surface films',
      inputs: {
        layers: [{ name: 'Concrete', thickness: 200, k: 2 }],
        area: 1,
        hot: 27,
        cold: 0,
        inside: 0.13,
        outside: 0.04,
      },
      outputs: { heat: 100, profile: [{ after: 4 }] },
    },
  ],
  refusals: [
    {
      inputs: { layers: [{ name: 'x', thickness: 1, k: 1 }], area: 1, hot: 0, cold: 5 },
      message: 'hot side',
    },
  ],
});
