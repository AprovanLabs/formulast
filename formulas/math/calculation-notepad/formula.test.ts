import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const sheet = (notes: string, more = {}) => run(formula, { notes, ...more });
const one = (notes: string) => sheet(notes).lines.at(-1)!;

it.each([
  ['$1,234.50 * 2', 2469, '$2,469.00'],
  ['-$20', -20, '-$20.00'],
  ['1500 JPY', 1500, '¥1,500'],
  ['(1,200 + 300)', 1500, '1,500'],
  ['max(1,200)', 200, '200'],
  ['1.5k + 2 million', 2001500, '2,001,500'],
  ['3 x 4 =', 12, '12'],
  ['0.1 + 0.2', 0.3, '0.3'],
  ['200 - 10%', 180, '180'],
  ['15% of (100 + 100)', 30, '30'],
  ['20% off 80', 64, '64'],
  ['what % of 200 is 50', 0.25, '25%'],
  ['50 is what % of 200', 0.25, '25%'],
  ['0.125 as %', 0.125, '12.5%'],
  ['10% + 5%', 0.15, '15%'],
  ['tax = 8%\n$100 + tax', 108, '$108.00'],
  ['tax = 8%\ntax of 200', 16, '16'],
  ['off_rate = 25%\noff_rate% off 80', 60, '60'],
  ['$90 / $30', 3, '3'],
  ['10\n* 3', 30, '30'],
])('%s', (src, value, result) => {
  const l = one(src);
  expect(l.value).toBeCloseTo(value, 9);
  expect(l.result).toBe(result);
});

it('reads labels, headings, and comments', () => {
  const o = sheet('# Trip\n// nothing\nHotel: 300 // two nights\n"Gas" 45\n5 > 3 ? 1 : 2');
  expect(o.lines.map((l: any) => l.label)).toEqual(['Trip', 'Hotel', 'Gas', null]);
  expect(o.sections[0]).toMatchObject({ section: 'Trip', value: 346, items: 3 });
});

it('keeps totals without double counting', () => {
  const o = sheet('10\n20\ntotal\ntotal + 10%\n\n7\ngrand total\navg');
  expect(o.lines.map((l: any) => l.value)).toEqual([10, 20, 30, 33, 7, 40, 7]);
  expect(o.value).toBe(40);
  expect(o.lead).toBe('Grand total');
});

it('tracks variables and can count them', () => {
  const o = sheet('a = 2\nb = a * 3\na = 5\na + b', { countVariables: true });
  expect(o.value).toBe(24);
  expect(o.variables[0]).toMatchObject({ name: 'a', value: 5, line: 3, uses: 2 });
});

it('formats on request', () => {
  expect(sheet('$5', { style: 'plain' }).result).toBe('5');
  expect(sheet('-5', { style: 'money', currency: 'GBP', places: 0 }).result).toBe('-£5');
  expect(sheet('sin(30)', { angles: 'degrees' }).value).toBeCloseTo(0.5, 12);
});

it('marks bad lines and carries on', () => {
  const o = sheet('$5\n€3\n1/0\n__proto__ = 1\ntotal = 2\ntoString\nline9\nnope += 1');
  expect(o.lines.slice(1).every((l: any) => l.kind === 'error')).toBe(true);
  expect(o.problems).toContain('7 lines skipped');
  expect(o.value).toBe(5);
});

it('refuses sheets with nothing usable', () => {
  expect(refusal(formula, { notes: '# Only a heading' })).toContain('at least one');
  expect(refusal(formula, { notes: '1\n2 +', strict: true })).toContain('Line 2');
  expect(refusal(formula, { notes: '1\n'.repeat(151) })).toContain('150 lines');
  expect(refusal(formula, { notes: '1'.repeat(301) })).toContain('300 characters');
});

const last = (notes: string) => sheet(notes, { strict: true }).lines.at(-1)!;
const bad = (notes: string) => refusal(formula, { notes, strict: true });
const table = (cases: [string, number, string?][]) =>
  it.each(cases)('%s', (src, value, result) => {
    const l = last(src);
    expect(l.value).toBeCloseTo(value, 9);
    if (result) expect(l.result).toBe(result);
  });

// Thousands separators inside calls.
table([
  ['round($1,234.56)', 1235, '$1,235.00'],
  ['sum($1,000, $2,000)', 3000, '$3,000.00'],
  ['sum($1,200, $800)', 2000, '$2,000.00'],
  ['sum($1,000,$2,000)', 3000],
  ['sum(1,200 USD, USD 1,000, 1,000$)', 3200],
  ['sum(USD1,000,5)', 1005],
  ['sum(1,234.5,2)', 1236.5],
  ['sum(1,000k,2)', 1000002],
  ['sum(1,000%,500%)', 15, '1,500%'],
  ['sum(1,200, 800)', 2000],
  ['avg(1,000, 2,000)', 1500],
  ['abs(1,200)', 1200],
  ['round(1,234,567)', 1234567],
  ['round(1,234.567, 2)', 1234.57],
  ['round(1234.5,1)', 1234.5],
  ['mod(7,100)', 7],
  ['pow(1,000,2)', 1000000],
  ['clamp(5,000, 0, 1,000)', 1000],
  ['if(1>0,1,000,2)', 1000],
  ['sum((1,200),3)', 1203],
  ['2 x (1,200 + 3)', 2406],
  ['10% of (1,200)', 120],
  ['[1,200]', 1200],
  ['sum(max(1,200.5, 3), abs(-2,000))', 3200.5],
  ['max(sum(1,000, 2,000), 1,500)', 3000],
  ['sum(max(1,200), (1,000 + abs(2,000)))', 3200],
  ['(sum(1,000, 2) + 3,000)', 4002],
  ['sum(10% off 1,000, 5)', 905],
]);

// Percentage arithmetic.
table([
  ['r = 12% / 12\nr', 0.01, '1%'],
  ['r = 12% / 12\n100 + r', 101],
  ['r = 1%\n100 + r * 12', 112],
  ['100 + 12 * 1%', 112],
  ['100 - 2 * 5%', 90],
  ['100\n- 10% * 2', 80],
  ['10% * 200', 20, '20'],
  ['tax = 10%\nprice = 200\ntax * price', 20, '20'],
  ['10% * $200', 20, '$20.00'],
  ['(5% * 2) off 50', 45],
  ['r = 10%\nr *= 2', 0.2, '20%'],
  ['r = 10%\nr /= 4', 0.025, '2.5%'],
  ['200 * 10%', 20, '20'],
  ['$200 * 10%', 20, '$20.00'],
  ['10% / 20%', 0.5, '0.5'],
  ['50% * 50%', 0.25, '25%'],
  ['10% - 4%', 0.06, '6%'],
  ['100 + (5% + 5%)', 110],
  ['100 + 10% / 2', 105],
  ['100 + 10% * 2', 120],
  ['100 + -10%', 90],
  ['100 + 10% - 10%', 99],
  ['100 + (50 as % of 200)', 125],
  ['100 + max(5%, 10%)', 110],
  ['100 + if(0, 5, 10%)', 110],
  ['100 + (1 ? 10% : 5)', 110],
  ['100 + 10% > 105', 1],
  ['r = 10\n200 + r%', 220],
  ['r = 10%\n200 + (r)', 220],
  ['r = 10%\n200 + r%', 220],
  ['r = 100\nr += 10%', 110],
  ['100\n+ 10%', 110],
  ['100\n- 10%', 90],
  ['100\n-5', -5],
  ['round(12.34%)', 0.12, '12%'],
  ['round(50 as % of 300, 2)', 0.1667, '16.67%'],
  ['(1 + 10%)^2', 1.21],
]);

it('keeps scaled percentages out of totals', () => {
  expect(sheet('100\n12% / 12').value).toBe(100);
});

// Every phrase, with each operand written several ways.
const PHRASES: [string, number][] = [
  ['A as % of B', 0.75],
  ['A as a percentage of B', 0.75],
  ['A is what % of B', 0.75],
  ['what % of B is A', 0.75],
  ['A as % off B', 0.25],
  ['A is what % off B', 0.25],
  ['what % off B is A', 0.25],
  ['A as % on B', -0.25],
  ['A is what percent on B', -0.25],
  ['what % on B is A', -0.25],
  ['A as % change from B', -0.25],
  ['A is what % change from B', -0.25],
  ['what % change from B is A', -0.25],
  ['B to A as %', -0.25],
  ['from B to A as a % change', -0.25],
  ['B to A in %', -0.25],
  ['B to A is what %', -0.25],
  ['A as %', 60],
  ['A in percent', 60],
  ['A to %', 60],
  ['A is 20% of what', 300],
  ['A is 20% off what?', 75],
  ['A is 20% on what', 50],
  ['20% of what is A', 300],
  ['20% off what is A', 75],
  ['20% on what is A', 50],
  ['20% of A', 12],
  ['20% off A', 48],
  ['20% on A', 72],
  ['A x B', 4800],
  ['A and B', 1],
  ['A or B', 1],
];
const fill = (p: string, a: string, b: string) => p.replace(/\bA\b/g, a).replace(/\bB\b/g, b);

it('reads every phrase with numbers, names, and line references', () => {
  for (const [p, v] of PHRASES) {
    const head = '60\n80\na = 60\nb = 80\n';
    const forms = [
      ['60', '80'],
      ['a', 'b'],
      ['#1', '#2'],
      ['line1', 'line 2'],
      ['(50 + 10)', 'max(80, 1)'],
      ['$60', '$80'],
    ];
    const lines = forms.map(([a, b]) => fill(p, a, b));
    const o = sheet(head + lines.join('\n'), { strict: true });
    o.lines.slice(4).forEach((l: any, i: number) => {
      expect(l.value, lines[i]).toBeCloseTo(v, 9);
    });
  }
});

table([
  ['100\n50\n#2 as % of #1', 0.5, '50%'],
  ['20%\n#1 of 50', 10],
  ['20%\n#1 off 50', 40],
  ['20%\n#1 on 50', 60],
  ['20%\n#1 of what is 5', 25],
  ['20%\n#1 on what is 6', 5],
  ['r = 20%\n10\n#2 is r of what', 50],
  ['10\n#1x3', 30],
  ['10\n#1 percent', 0.1],
  ['10\n#1 per cent of 50', 5],
  ['10\n#1 =', 10],
  ['10\n#1 − 3', 7],
  ['10\n#1²', 100],
  ['10\n#1 ? 5 : 6', 5],
  ['60 as % off 80', 0.25, '25%'],
  ['-50 to -25 as %', 0.5],
  ['(50 as % of 200) + 5%', 0.3],
  ['max(50 as % of 200, 60 as % of 200)', 0.3],
  ['20% off 10% of 100', 8],
  ['20% off abs(1 + (2 + (3)))', 4.8],
  ['r = 10%\nr on 200', 220],
  ['r = 10%\n(r / 2) off 200', 190],
]);

it.each(['#2027 budget', '#2 to do list', '#2024 in review', '#1 on the list', '#3: Groceries'])(
  '%s stays a heading',
  (h) => {
    expect(one(`10\n${h}`).kind).toBe('heading');
  },
);

// Names.
table([
  ['e = 5\ne*2', 10],
  ['pi = 3\n2pi', 6],
  ['tau = 5\ntau', 5],
  ['e = 2\ne += 3\ne', 5],
  ['e = 10%\n100 + e of 50 + e', 115.5],
  ['e = 5\n$e', 5, '$5.00'],
  ['pi', Math.PI],
  ['max = 5\nmax * max(1, 2)', 10],
  ['x = 5\n2x', 10],
  ['k = 5\n2k', 10],
  ['a = 4\na as a % of 8', 0.5],
  ['change = 4\nchange as % change from 2', 1],
  ['toString = 5\ntoString*2', 10],
]);

it.each(
  'and or not if of off on as to in is what from percent pct USD dollars total prev line3 e_'.split(
    ' ',
  ),
)('refuses %s as a name', (n) => {
  expect(bad(`${n} = 5`)).toContain('Line 1');
});

// Currencies.
table([
  ['$5\n5 CAD', 5, 'CA$5.00'],
  ['5 CAD + $5', 10, 'CA$10.00'],
  ['$5 CAD', 5, 'CA$5.00'],
  ['5 usd + USD 5 + US$5 + $5 + 5 dollars', 25, '$25.00'],
  ['¥100 + 5 JPY', 105, '¥105'],
  ['¥100 + 5 CNY', 105, 'CN¥105.00'],
  ['€-5 + (2 + 3) EUR', 0, '€0.00'],
  ['max(5, 3) EUR', 5, '€5.00'],
  ['x = 5\nx EUR', 5, '€5.00'],
]);

it.each([
  '5 CAD\n5 USD',
  '5 USD\n5 CAD',
  '$5\n5 USD\n5 CAD',
  'US$5 + A$5',
  '5 cad + 5 aud',
  '100 JPY\n100 CNY',
  '¥5 + 5 yen + CN¥5',
  '$5 EUR',
  '$5\nR$5',
  '5 EUR\n\nx = 5 USD',
  'sum($5, €5)',
  '$5 as % of €10',
  'if(0, €5, $5)',
])('refuses mixed currencies in %s', (src) => {
  expect(bad(src)).toContain('mixes');
});

it('ignores the currency of a failed line', () => {
  expect(sheet('€5 / 0\n$5').result).toBe('$5.00');
});

let seed = 7;
const pick = (n: number) => {
  seed = (seed * 48271) % 2147483647;
  return seed % n;
};

it('agrees with hand arithmetic on generated lines', () => {
  const lines: string[] = [];
  const want: number[] = [];
  const g = (n: number) => n.toLocaleString('en-US');
  for (let i = 0; i < 40; i++) {
    const a = 1000 + pick(900000);
    const b = 1000 + pick(900000);
    const p = 1 + pick(90);
    const r = p / 100;
    lines.push(
      `sum(${g(a)}, ${g(b)}) + ${p}%`,
      `round(max(${g(a)}.5, ${g(b)}) - ${p}% / 2)`,
      `${g(a)} as % off ${g(b)}`,
      `${p}% off what is ${g(a)}`,
    );
    want.push((a + b) * (1 + r), Math.round(Math.max(a + 0.5, b) * (1 - r / 2)), (b - a) / b);
    want.push(a / (1 - r));
  }
  for (let i = 0; i < lines.length; i += 40) {
    const o = sheet(lines.slice(i, i + 40).join('\n'), { strict: true });
    o.lines.forEach((l: any, j: number) => {
      expect(l.value, lines[i + j]).toBeCloseTo(want[i + j], 6);
    });
  }
});

it('answers or refuses malformed input', () => {
  const bits =
    '1 2,500 0.5 % $ € USD k ( ) , + - * / ^ ! ? : = #1 #2 x e r as is what of off on to in from change sum( if( max( and not √ ² "'.split(
      ' ',
    );
  for (let s = 0; s < 10; s++) {
    const lines = ['5', 'r = 10%'];
    for (let i = 0; i < 100; i++) {
      let t = '';
      for (let j = 1 + pick(9); j > 0; j--) t += bits[pick(bits.length)] + (pick(3) ? ' ' : '');
      lines.push(t);
    }
    expect(sheet(lines.join('\n')).lines.length).toBeGreaterThan(1);
  }
});

it('reads references to line 10 and beyond', () => {
  const o = sheet(`${'100\n'.repeat(10)}#10 * 2`);
  expect(o.lines[10].value).toBe(200);
  expect(o.value).toBe(1200);
  const many = '4\n'.repeat(120);
  for (const [e, want] of [
    ['#10', 4],
    ['2 * #11', 8],
    ['(#12 + #9) / 2', 4],
    ['#10x3', 12],
    ['max(#10, #100)', 4],
    ['#120 - #15 + 1', 1],
  ] as const)
    expect(one(many + e).value).toBe(want);
});
