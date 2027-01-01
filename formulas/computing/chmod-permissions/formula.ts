import { check, defineFormula, f, refuse } from 'formulast';

const WHO = ['Owner', 'Group', 'Others'];

function symbolic(mode: number): string {
  let s = '';
  for (let i = 0; i < 3; i++) {
    const b = (mode >> (6 - 3 * i)) & 7;
    const special = mode & (0o4000 >> i);
    const x = b & 1;
    const mark = i === 2 ? 't' : 's';
    s +=
      (b & 4 ? 'r' : '-') +
      (b & 2 ? 'w' : '-') +
      (special ? (x ? mark : mark.toUpperCase()) : x ? 'x' : '-');
  }
  return s;
}

function parse(text: string): number {
  let t = text.trim().replace(/^chmod\s+/, '');
  if (/^0?[0-7]{3,4}$/.test(t)) return parseInt(t, 8);
  if (/^[-dlbcps][-rwxsStT]{9}[.+@]?$/.test(t)) t = t.slice(1, 10);
  if (/^([-r][-w][-xsS]){2}[-r][-w][-xtT]$/.test(t)) {
    let mode = 0;
    for (let i = 0; i < 9; i++) {
      const c = t[i];
      if (c === '-') continue;
      if (c !== 'S' && c !== 'T') mode |= 0o400 >> i;
      if ('sStT'.includes(c)) mode |= 0o4000 >> Math.floor(i / 3);
    }
    return mode;
  }
  // Absolute symbolic clauses such as u=rwx,g=rx,o=.
  let mode = 0;
  for (const clause of t.split(',')) {
    const m = /^([ugoa]*)=([rwxst]*)$/.exec(clause.trim());
    if (!m)
      refuse(
        'Enter an octal mode like 755, a string like rwxr-xr-x, or clauses like u=rwx,go=rx.',
        'mode',
      );
    const who = m[1] || 'a';
    for (let i = 0; i < 3; i++) {
      if (!who.includes('a') && !who.includes('ugo'[i])) continue;
      const shift = 6 - 3 * i;
      const special = 0o4000 >> i;
      mode &= ~((7 << shift) | special);
      let b = 0;
      for (const c of m[2]) {
        if (c === 'r') b |= 4;
        if (c === 'w') b |= 2;
        if (c === 'x') b |= 1;
        if ((c === 's' && i < 2) || (c === 't' && i === 2)) mode |= special;
      }
      mode |= b << shift;
    }
  }
  return mode;
}

const octal = (mode: number) => mode.toString(8).padStart(mode > 0o777 ? 4 : 3, '0');

function describe(b: number) {
  const parts = [b & 4 && 'read', b & 2 && 'write', b & 1 && 'execute'].filter(Boolean) as string[];
  if (!parts.length) return 'No access';
  const s =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return s[0].toUpperCase() + s.slice(1);
}

export default defineFormula({
  title: 'File permissions (chmod)',
  summary: 'Converts Unix file permissions between octal numbers and rwx letters.',
  about:
    'Unix permissions grant read (4), write (2), and execute (1) separately to the owner, the group, and everyone else. Enter an octal mode such as 640, the letters shown by ls -l, or absolute clauses such as u=rwx,g=rx,o=. A fourth leading octal digit sets setuid (4), setgid (2), and the sticky bit (1). On directories, execute means permission to enter. Access control lists and the process umask can change the effective result.',
  tags: [
    'chmod',
    'permissions',
    'unix',
    'linux',
    'rwx',
    'octal',
    'file mode',
    'umask',
    'setuid',
    'what does chmod 755 mean',
  ],
  equation: 'digit = 4 × read + 2 × write + 1 × execute',
  sources: [
    {
      title: 'POSIX chmod specification',
      url: 'https://pubs.opengroup.org/onlinepubs/9799919799/utilities/chmod.html',
    },
  ],
  inputs: {
    mode: f.text({
      label: 'Permissions',
      maxLength: 60,
      help: 'For example 755, rwxr-xr-x, or u=rwx,go=rx.',
    }),
  },
  outputs: {
    octalMode: f.text({ label: 'Octal' }),
    symbolicMode: f.text({ label: 'Symbolic' }),
    owner: f.text({ label: 'Owner' }),
    group: f.text({ label: 'Group' }),
    others: f.text({ label: 'Others' }),
    special: f.text({ label: 'Special bits' }),
    command: f.text({ label: 'Command' }),
    bits: f.integer({ label: 'Mode as a decimal number' }),
  },
  compute: ({ mode }) => {
    check(mode.trim(), 'Enter permissions such as 755.', 'mode');
    const m = parse(mode);
    const [owner, group, others] = WHO.map((_, i) => describe((m >> (6 - 3 * i)) & 7));
    const special = [m & 0o4000 && 'setuid', m & 0o2000 && 'setgid', m & 0o1000 && 'sticky'].filter(
      Boolean,
    );
    return {
      octalMode: octal(m),
      symbolicMode: symbolic(m),
      owner,
      group,
      others,
      special: special.join(', ') || 'None',
      command: `chmod ${octal(m)} file`,
      bits: m,
    };
  },
  examples: [
    {
      title: 'Executable script',
      inputs: { mode: '755' },
      outputs: {
        symbolicMode: 'rwxr-xr-x',
        owner: 'Read, write and execute',
        others: 'Read and execute',
        bits: 493,
      },
    },
    {
      title: 'Private key from ls',
      inputs: { mode: '-rw-------' },
      outputs: { octalMode: '600', group: 'No access' },
    },
    {
      title: 'Shared temp directory',
      inputs: { mode: '1777' },
      outputs: { symbolicMode: 'rwxrwxrwt', special: 'sticky' },
    },
    {
      title: 'Setuid program',
      inputs: { mode: 'rwsr-xr-x' },
      outputs: { octalMode: '4755', special: 'setuid' },
    },
    {
      title: 'Clauses',
      inputs: { mode: 'u=rwx,g=rx,o=' },
      outputs: { octalMode: '750', symbolicMode: 'rwxr-x---' },
    },
    {
      title: 'Setgid without execute',
      inputs: { mode: '2644' },
      outputs: { symbolicMode: 'rw-r-Sr--' },
    },
  ],
  refusals: [{ inputs: { mode: '789' }, message: 'octal mode' }],
});
