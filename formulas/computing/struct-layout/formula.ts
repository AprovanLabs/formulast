import { check, defineFormula, f, refuse } from 'formulast';

type Model = 'lp64' | 'llp64' | 'ilp32' | 'i386';

/** [size, alignment] of each type under a data model. */
function types(model: Model): Record<string, [number, number]> {
  const wide = model === 'lp64' || model === 'llp64';
  const ptr = wide ? 8 : 4;
  const long = model === 'lp64' ? 8 : 4;
  const a8 = model === 'i386' ? 4 : 8;
  const t: Record<string, [number, number]> = {};
  const add = (names: string, size: number, align = size) => {
    for (const n of names.split(',')) t[n] = [size, align];
  };
  add('char,signed char,unsigned char,bool,_Bool,int8_t,uint8_t,byte,i8,u8,BYTE', 1);
  add(
    'short,short int,signed short,unsigned short,unsigned short int,int16_t,uint16_t,i16,u16,char16_t',
    2,
  );
  add('int,signed,signed int,unsigned,unsigned int,int32_t,uint32_t,float,i32,u32,f32,char32_t', 4);
  add(
    'long long,long long int,signed long long,unsigned long long,unsigned long long int,int64_t,uint64_t,double,i64,u64,f64',
    8,
    a8,
  );
  add('long,long int,signed long,unsigned long,unsigned long int', long);
  add('size_t,ssize_t,ptrdiff_t,intptr_t,uintptr_t,usize,isize,pointer', ptr);
  return t;
}

interface Member {
  name: string;
  type: string;
  size: number;
  align: number;
}

const SLASH = '/';
function strip(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const pair = text[i] === SLASH ? text[i + 1] : '';
    if (pair === SLASH) {
      const end = text.indexOf('\n', i);
      i = end < 0 ? text.length : end;
    } else if (pair === '*') {
      const end = text.indexOf(`*${SLASH}`, i + 2);
      i = end < 0 ? text.length : end + 2;
      out += ' ';
    } else out += text[i++];
  }
  return out;
}

function parse(text: string, model: Model): Member[] {
  const table = types(model);
  let body = strip(text);
  const open = body.indexOf('{');
  if (open >= 0) {
    const close = body.lastIndexOf('}');
    check(close > open, 'Close the struct with a }.', 'fields');
    body = body.slice(open + 1, close);
  }
  check(!/[{}]/.test(body), 'Nested structs and unions are not supported.', 'fields');
  const decls = body
    .split(/[;\n]/)
    .map((d) => d.trim())
    .filter(Boolean);
  check(decls.length > 0, 'Enter at least one field, such as int count;', 'fields');
  check(decls.length <= 60, 'Keep the struct to 60 fields or fewer.', 'fields');
  return decls.map((d) => {
    const shown = d.slice(0, 50);
    check(!d.includes(':'), `Bit fields are not supported: “${shown}”.`, 'fields');
    check(!d.includes(','), `Declare one field per statement: “${shown}”.`, 'fields');
    check(d.length <= 120, `This declaration is too long: “${shown}”.`, 'fields');
    const m = /^([A-Za-z_][\w\s*]*?)([\s*]+)([A-Za-z_]\w*)\s*((?:\[\s*\d{1,7}\s*\]\s*)*)$/.exec(d);
    if (!m)
      refuse(`Could not read “${shown}”. Write fields like int count; or char name[16];`, 'fields');
    const words = m[1]
      .split(/[\s*]+/)
      .filter((w) => w && !['const', 'volatile', 'struct', 'enum', 'restrict', 'mut'].includes(w));
    const pointer = (m[1] + m[2]).includes('*');
    const base = words.join(' ');
    const spec = pointer ? table.pointer : Object.hasOwn(table, base) ? table[base] : null;
    if (!spec)
      refuse(
        `Unknown type “${base.slice(0, 40)}”. Use a standard C integer, float, double, bool, or pointer.`,
        'fields',
      );
    let count = 1;
    const dims = m[4].match(/\d+/g) ?? [];
    for (const n of dims) {
      check(Number(n) > 0, 'Arrays need at least one element.', 'fields');
      count *= Number(n);
      check(count * spec[0] <= 2 ** 40, 'That array is too large.', 'fields');
    }
    return {
      name: m[3],
      type: `${base}${pointer ? '*' : ''}${dims.map((n) => `[${n}]`).join('')}`,
      size: spec[0] * count,
      align: spec[1],
    };
  });
}

const alignUp = (x: number, a: number) => Math.ceil(x / a) * a;

function layout(members: Member[], pack: number) {
  let at = 0;
  let align = 1;
  const rows = members.map((m) => {
    const a = Math.min(m.align, pack);
    const offset = alignUp(at, a);
    const padding = offset - at;
    at = offset + m.size;
    align = Math.max(align, a);
    return { name: m.name, type: m.type, offset, size: m.size, align: a, padding };
  });
  const size = alignUp(at, align);
  return { rows, size, align, tail: size - at };
}

export default defineFormula({
  title: 'Struct layout',
  summary: 'Shows the offset of each field, the padding, and the total size of a C-style struct.',
  about:
    'Compilers place each field of a struct at an offset that is a multiple of its alignment, filling gaps with padding, and round the total up so that arrays of the struct stay aligned. Paste the fields in declaration order. Ordering fields from strictest to loosest alignment usually gives the smallest layout. Packing caps every alignment, as #pragma pack does. Bit fields, nested structs, unions, and long double are not covered, and some compilers differ for unusual targets.',
  tags: [
    'struct padding',
    'struct alignment',
    'sizeof',
    'offsetof',
    'memory layout',
    'c struct',
    'pragma pack',
    'abi',
    'what is the size of this struct',
  ],
  equation:
    'offset = round up(end of previous field, alignment)\nsize = round up(end of last field, largest alignment)',
  sources: [
    {
      title: 'Eric S. Raymond, The Lost Art of Structure Packing',
    },
    {
      title: 'System V Application Binary Interface, AMD64 Architecture Processor Supplement',
      url: 'https://gitlab.com/x86-psABIs/x86-64-ABI',
    },
  ],
  inputs: {
    fields: f.text({
      label: 'Fields',
      multiline: true,
      maxLength: 4000,
      help: 'C declarations such as uint32_t id; char name[16]; void *next;',
    }),
    model: f.choice<Model>({
      label: 'Platform',
      default: 'lp64',
      options: {
        lp64: '64-bit Linux and macOS (LP64)',
        llp64: '64-bit Windows (LLP64)',
        ilp32: '32-bit ARM or Windows (ILP32)',
        i386: '32-bit x86 Linux (8-byte types align to 4)',
      },
    }),
    pack: f.choice({
      label: 'Packing',
      default: 'natural',
      options: {
        natural: 'Natural alignment',
        p1: 'Packed (1 byte)',
        p2: 'Pack to 2 bytes',
        p4: 'Pack to 4 bytes',
        p8: 'Pack to 8 bytes',
      },
    }),
  },
  outputs: {
    size: f.integer({ label: 'Total size', unit: 'bytes' }),
    alignment: f.integer({ label: 'Alignment', unit: 'bytes' }),
    data: f.integer({ label: 'Bytes of data', unit: 'bytes' }),
    padding: f.integer({ label: 'Padding', unit: 'bytes' }),
    tail: f.integer({ label: 'Padding at the end', unit: 'bytes' }),
    waste: f.percent({ label: 'Share lost to padding', decimals: 1 }),
    best: f.integer({ label: 'Size if reordered', unit: 'bytes' }),
    order: f.optional(f.text({ label: 'Smaller order' })),
    layout: f.table({
      label: 'Layout',
      columns: {
        name: f.text({ label: 'Field' }),
        type: f.text({ label: 'Type' }),
        offset: f.integer({ label: 'Offset' }),
        size: f.integer({ label: 'Size' }),
        align: f.integer({ label: 'Align' }),
        padding: f.integer({ label: 'Pad before' }),
      },
    }),
  },
  compute: ({ fields, model, pack }) => {
    const members = parse(fields, model);
    const cap = { natural: 64, p1: 1, p2: 2, p4: 4, p8: 8 }[pack];
    const l = layout(members, cap);
    const sorted = members
      .map((m, i) => ({ m, i }))
      .sort((a, b) => Math.min(b.m.align, cap) - Math.min(a.m.align, cap) || a.i - b.i)
      .map((x) => x.m);
    const best = layout(sorted, cap).size;
    const data = members.reduce((t, m) => t + m.size, 0);
    return {
      size: l.size,
      alignment: l.align,
      data,
      padding: l.size - data,
      tail: l.tail,
      waste: ((l.size - data) / l.size) * 100,
      best,
      order: best < l.size ? sorted.map((m) => m.name).join(', ') : null,
      layout: l.rows,
    };
  },
  examples: [
    {
      title: 'Record with wasted padding',
      inputs: {
        fields:
          'struct record {\n  char tag;\n  int32_t id;\n  char flag;\n  double value;\n  int16_t code;\n};',
      },
      outputs: {
        size: 32,
        alignment: 8,
        data: 16,
        padding: 16,
        tail: 6,
        best: 16,
        order: 'value, id, code, tag, flag',
        layout: [
          { offset: 0 },
          { offset: 4, padding: 3 },
          { offset: 8 },
          { offset: 16, padding: 7 },
          { offset: 24 },
        ],
      },
    },
    {
      title: 'Arrays and a pointer',
      inputs: { fields: 'char name[10];\nvoid *next;\nbool on;\nuint16_t vals[3];' },
      outputs: {
        size: 32,
        layout: [{ offset: 0 }, { offset: 16 }, { offset: 24 }, { offset: 26 }],
      },
    },
    {
      title: 'Fully packed',
      inputs: { fields: 'char tag; int32_t id; char flag; double value;', pack: 'p1' },
      outputs: { size: 14, alignment: 1, padding: 0 },
    },
    {
      title: 'Packed to 2 bytes',
      inputs: { fields: 'char tag; int32_t id; char flag; double value;', pack: 'p2' },
      outputs: { size: 16, layout: [{ offset: 0 }, { offset: 2 }, { offset: 6 }, { offset: 8 }] },
    },
    {
      title: 'long on 64-bit Windows',
      inputs: { fields: 'long a; char *p;', model: 'llp64' },
      outputs: { size: 16, layout: [{ size: 4 }, { offset: 8, size: 8 }] },
    },
    {
      title: 'double on 32-bit x86 Linux',
      inputs: { fields: 'char a; double b;', model: 'i386' },
      outputs: { size: 12, alignment: 4 },
    },
  ],
  refusals: [
    { inputs: { fields: 'int a : 3;' }, message: 'Bit fields' },
    { inputs: { fields: 'widget w;' }, message: 'Unknown type' },
  ],
});
