import { check, defineFormula, f, refuse } from 'formulast';

type Level = 'raid0' | 'raid1' | 'raid5' | 'raid6' | 'raid10' | 'raid50' | 'raid60';

const LEVELS: Record<Level, { name: string; min: number; grouped?: boolean }> = {
  raid0: { name: 'RAID 0 (striping)', min: 2 },
  raid1: { name: 'RAID 1 (mirroring)', min: 2 },
  raid5: { name: 'RAID 5 or RAIDZ1 (single parity)', min: 3 },
  raid6: { name: 'RAID 6 or RAIDZ2 (double parity)', min: 4 },
  raid10: { name: 'RAID 10 (striped mirrors)', min: 4 },
  raid50: { name: 'RAID 50 (striped RAID 5 groups)', min: 6, grouped: true },
  raid60: { name: 'RAID 60 (striped RAID 6 groups)', min: 8, grouped: true },
};

const PARITY: Partial<Record<Level, number>> = { raid5: 1, raid6: 2, raid50: 1, raid60: 2 };

/** Data drives and guaranteed survivable failures, or null when the layout is impossible. */
function layout(level: Level, n: number, groups: number) {
  const spec = LEVELS[level];
  if (n < spec.min) return null;
  if (level === 'raid0') return { data: n, safe: 0, best: 0 };
  if (level === 'raid1') return { data: 1, safe: n - 1, best: n - 1 };
  if (level === 'raid10') return n % 2 ? null : { data: n / 2, safe: 1, best: n / 2 };
  const p = PARITY[level]!;
  const g = spec.grouped ? groups : 1;
  if (n % g || n / g < p + 2) return null;
  return { data: n - p * g, safe: p, best: p * g };
}

export default defineFormula({
  title: 'RAID capacity',
  summary:
    'Works out the usable space and fault tolerance of a RAID array built from equal drives.',
  about:
    'RAID combines drives for speed, redundancy, or both. Parity and mirroring spend part of the raw space on protection. This assumes every drive is the same size; with mixed drives, enter the smallest. RAID 1 here mirrors across all drives, and RAID 10 pairs them. Hot spares add no usable space. Drive makers count 10¹² bytes per TB while many operating systems show TiB, so both are given. File system overhead is left out.',
  tags: [
    'raid',
    'raidz',
    'zfs',
    'nas',
    'storage',
    'disk array',
    'parity',
    'raid 5',
    'raid 10',
    'how much usable raid space',
  ],
  equation:
    'RAID 5 usable = (n − 1) × drive\nRAID 6 usable = (n − 2) × drive\nRAID 10 usable = n ÷ 2 × drive',
  caution: 'RAID protects against drive failure only. Keep a separate backup.',
  inputs: {
    level: f.choice<Level>({
      label: 'RAID level',
      default: 'raid5',
      options: Object.fromEntries(Object.entries(LEVELS).map(([k, v]) => [k, v.name])) as Record<
        Level,
        string
      >,
    }),
    drives: f.integer({ label: 'Active drives', min: 2, max: 1000 }),
    driveSize: f.number({
      label: 'Size of each drive',
      unit: 'TB',
      min: 0.001,
      max: 10000,
      step: 1,
    }),
    spares: f.integer({
      label: 'Hot spares',
      min: 0,
      max: 100,
      default: 0,
      help: 'Extra idle drives beyond the active ones.',
    }),
    groups: f.integer({
      label: 'Groups',
      min: 2,
      max: 100,
      default: 2,
      when: { level: ['raid50', 'raid60'] },
      help: 'The active drives are split evenly across these groups.',
    }),
  },
  outputs: {
    usable: f.number({ label: 'Usable capacity', unit: 'TB', decimals: 2 }),
    usableTiB: f.number({ label: 'Usable in binary units', unit: 'TiB', decimals: 2 }),
    raw: f.number({ label: 'Raw capacity', unit: 'TB', decimals: 2 }),
    protection: f.number({ label: 'Used for protection', unit: 'TB', decimals: 2 }),
    spare: f.number({ label: 'Held as hot spare', unit: 'TB', decimals: 2 }),
    efficiency: f.percent({ label: 'Storage efficiency', decimals: 1 }),
    tolerance: f.integer({ label: 'Failures always survived', unit: 'drives' }),
    bestCase: f.integer({ label: 'Failures survived at best', unit: 'drives' }),
    comparison: f.table({
      label: 'Other levels with these drives',
      columns: {
        name: f.text({ label: 'Level' }),
        space: f.number({ label: 'Usable', unit: 'TB', decimals: 2 }),
        safe: f.integer({ label: 'Safe failures' }),
      },
    }),
  },
  compute: ({ level, drives, driveSize, spares, groups }) => {
    const spec = LEVELS[level];
    const short = spec.name.split(/ \(| or /)[0];
    check(drives >= spec.min, `${short} needs at least ${spec.min} drives.`, 'drives');
    const l = layout(level, drives, groups);
    if (!l) {
      if (level === 'raid10') refuse('RAID 10 needs an even number of drives.', 'drives');
      if (drives % groups)
        refuse(`${drives} drives do not divide evenly into ${groups} groups.`, 'groups');
      refuse(`Each group needs at least ${PARITY[level]! + 2} drives. Use fewer groups.`, 'groups');
    }
    const usable = l.data * driveSize;
    const raw = (drives + spares) * driveSize;
    const comparison = [];
    for (const k of Object.keys(LEVELS) as Level[]) {
      const o = layout(k, drives, groups);
      if (o) comparison.push({ name: LEVELS[k].name, space: o.data * driveSize, safe: o.safe });
    }
    return {
      usable,
      usableTiB: (usable * 1e12) / 2 ** 40,
      raw,
      protection: (drives - l.data) * driveSize,
      spare: spares * driveSize,
      efficiency: (usable / raw) * 100,
      tolerance: l.safe,
      bestCase: l.best,
      comparison,
    };
  },
  examples: [
    {
      title: 'Six 8 TB drives in RAID 6',
      inputs: { level: 'raid6', drives: 6, driveSize: 8 },
      outputs: {
        usable: 32,
        usableTiB: 29.10383046,
        raw: 48,
        protection: 16,
        tolerance: 2,
        efficiency: 66.66666667,
      },
    },
    {
      title: 'Four-bay NAS in RAID 5',
      inputs: { level: 'raid5', drives: 4, driveSize: 12 },
      outputs: { usable: 36, efficiency: 75, tolerance: 1 },
    },
    {
      title: 'RAID 10 with a hot spare',
      inputs: { level: 'raid10', drives: 8, driveSize: 4, spares: 1 },
      outputs: { usable: 16, raw: 36, spare: 4, tolerance: 1, bestCase: 4 },
    },
    {
      title: 'RAID 50 in three groups',
      inputs: { level: 'raid50', drives: 12, driveSize: 2, groups: 3 },
      outputs: { usable: 18, tolerance: 1, bestCase: 3 },
    },
    {
      title: 'Two-drive mirror',
      inputs: { level: 'raid1', drives: 2, driveSize: 4 },
      outputs: { usable: 4, efficiency: 50 },
    },
  ],
  refusals: [
    { inputs: { level: 'raid6', drives: 3, driveSize: 4 }, message: 'at least 4' },
    { inputs: { level: 'raid10', drives: 5, driveSize: 4 }, message: 'even number' },
  ],
});
