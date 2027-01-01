import { defineFormula, f } from 'formulast';
import { ceilSafe } from '../_shared/units';

export default defineFormula({
  title: 'Amdahl’s law',
  summary:
    'Predicts how much faster a fixed job runs on more processors when part of it stays serial.',
  about:
    'Amdahl’s law caps the speedup of a fixed workload: the serial part takes the same time however many processors you add, so a job that is 95% parallel can never run more than 20 times faster. Efficiency shows how well each processor is used. Gustafson’s law gives the more hopeful view for work that grows with the machine, where the parallel share is measured on the parallel run. Neither accounts for communication overhead.',
  tags: [
    'amdahl',
    'gustafson',
    'parallelism',
    'speedup',
    'multicore',
    'scaling',
    'concurrency',
    'performance',
    'how much faster with more cores',
  ],
  equation:
    'Amdahl speedup = 1 ÷ ((1 − p) + p ÷ n)\nlimit = 1 ÷ (1 − p)\nGustafson speedup = (1 − p) + p × n',
  sources: [
    {
      title:
        'Amdahl, Validity of the single processor approach to achieving large scale computing capabilities (1967)',
      url: 'https://doi.org/10.1145/1465482.1465560',
    },
    {
      title: 'Gustafson, Reevaluating Amdahl’s law (1988)',
      url: 'https://doi.org/10.1145/42411.42415',
    },
  ],
  inputs: {
    parallel: f.percent({ label: 'Parallel share of the work', min: 0, max: 100 }),
    processors: f.integer({ label: 'Processors', min: 1, max: 1e7 }),
    runtime: f.optional(
      f.number({ label: 'Runtime on one processor', unit: 's', min: 0.001, max: 1e12 }),
    ),
  },
  outputs: {
    speedup: f.number({ label: 'Speedup', unit: '×', decimals: 2 }),
    efficiency: f.percent({ label: 'Parallel efficiency', decimals: 1 }),
    limit: f.optional(
      f.number({
        label: 'Maximum possible speedup',
        unit: '×',
        decimals: 2,
        help: 'Blank when all of the work is parallel.',
      }),
    ),
    newRuntime: f.optional(f.number({ label: 'Runtime after speedup', unit: 's' })),
    gustafson: f.number({ label: 'Gustafson scaled speedup', unit: '×', decimals: 2 }),
    curve: f.table({
      label: 'Speedup by processors',
      columns: {
        n: f.integer({ label: 'Processors' }),
        s: f.number({ label: 'Speedup', unit: '×', decimals: 2 }),
        e: f.percent({ label: 'Efficiency', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'n',
    y: ['s'],
    title: 'Speedup as processors are added',
  },
  compute: ({ parallel, processors, runtime }) => {
    const p = parallel / 100;
    const serial = (100 - parallel) / 100;
    const at = (n: number) => 1 / (serial + p / n);
    const speedup = at(processors);
    const top = Math.max(16, Math.min(1e7, processors * 4));
    const ns = new Set<number>([1, processors]);
    const step = ceilSafe(top / 32);
    for (let n = step; n < top; n += step) ns.add(n);
    ns.add(top);
    return {
      speedup,
      efficiency: (speedup / processors) * 100,
      limit: serial > 0 ? 1 / serial : null,
      newRuntime: runtime === null ? null : runtime / speedup,
      gustafson: serial + p * processors,
      curve: [...ns].sort((a, b) => a - b).map((n) => ({ n, s: at(n), e: (at(n) / n) * 100 })),
    };
  },
  examples: [
    {
      title: '90% parallel on 16 cores',
      inputs: { parallel: 90, processors: 16, runtime: 640 },
      outputs: { speedup: 6.4, efficiency: 40, limit: 10, newRuntime: 100, gustafson: 14.5 },
    },
    {
      title: '95% parallel on 8 cores',
      inputs: { parallel: 95, processors: 8 },
      outputs: { speedup: 5.925925926, limit: 20, newRuntime: null },
    },
    {
      title: 'Fully parallel',
      inputs: { parallel: 100, processors: 32 },
      outputs: { speedup: 32, efficiency: 100, limit: null },
    },
  ],
});
