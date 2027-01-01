import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

// Expected values were produced with Python's yaml.safe_load and tomllib.loads.
// JY, JT, and JEJ pair converter output with what those parsers read from it.
const Y =
  '---\n# app\nname: demo   # trailing\nport: 8080\nratio: 0.25\non_call: true\nowner: ~\nquoted: \'it\'\'s "fine"\'\nesc: "tab\\there \\u00e9"\nurl: https://example.com/a?b=1#c\nlist:\n- one\n- two: 2\n  three: [3, 3.5, {four: 4}]\n- - nested\n  - items\nlit: |\n  line 1\n    line 2\n\nfold: >-\n  folded\n  text\n\n  para\nkeep: |+\n  kept\n\n';
const YJ =
  '{"name": "demo", "port": 8080, "ratio": 0.25, "on_call": true, "owner": null, "quoted": "it\'s \\"fine\\"", "esc": "tab\\there \\u00e9", "url": "https://example.com/a?b=1#c", "list": ["one", {"two": 2, "three": [3, 3.5, {"four": 4}]}, ["nested", "items"]], "lit": "line 1\\n  line 2\\n", "fold": "folded text\\npara", "keep": "kept\\n\\n"}';
const T =
  'title = "TOML Example"\nhex = 0xff\nbig = 1_000_000\nflt = 6.626e-3\nphysical.color = "orange"\nphysical.shape = \'round\'\nwhen = 1979-05-27 07:32:00-08:00\nday = 1979-05-27\nat = 07:32:00\ntext = """\nThe quick brown \\\n    fox."""\nraw = \'\'\'C:\\Users\'\'\'\npoint = { x = 1, y = 2 }\n[owner]\nname = "Tom"\n[[products]]\nname = "Hammer"\n[products.dims]\nw = 1.5\n[[products]]\n';
const TJ =
  '{"title": "TOML Example", "hex": 255, "big": 1000000, "flt": 0.006626, "physical": {"color": "orange", "shape": "round"}, "when": "1979-05-27T07:32:00-08:00", "day": "1979-05-27", "at": "07:32:00", "text": "The quick brown fox.", "raw": "C:\\\\Users", "point": {"x": 1, "y": 2}, "owner": {"name": "Tom"}, "products": [{"name": "Hammer", "dims": {"w": 1.5}}, {}]}';
const J =
  '{"a b": "no", "n": [1, 2.0, 1e-07, 1e+21, -0.5], "t": {"u": {"v": "x: y"}}, "l": [{"k": 1}, {"k": [[1], {"z": null}]}], "e": {}, "f": [], "s": "line\\nbreak \\u0085", "__proto__": "p"}';
const JY =
  'a b: "no"\n"n":\n  - 1\n  - 2.0\n  - 1.0e-7\n  - 1.0e+21\n  - -0.5\nt:\n  u:\n    v: "x: y"\nl:\n  - k: 1\n  - k:\n      - - 1\n      - z: null\ne: {}\nf: []\ns: "line\\nbreak \\u0085"\n__proto__: p';
const JT =
  '"a b" = "no"\nn = [1, 2.0, 1e-7, 1e+21, -0.5]\nf = []\ns = "line\\nbreak \\u0085"\n__proto__ = "p"\n\n[t.u]\nv = "x: y"\n\n[[l]]\nk = 1\n\n[[l]]\nk = [[1], {}]\n\n[e]';
const JTJ =
  '{"a b": "no", "n": [1, 2.0, 1e-07, 1e+21, -0.5], "f": [], "s": "line\\nbreak \\u0085", "__proto__": "p", "t": {"u": {"v": "x: y"}}, "l": [{"k": 1}, {"k": [[1], {}]}], "e": {}}';
const JEJ =
  '{"a b": "no", "n": [1, 2.0, 1e-07, 1e+21, -0.5], "f": [], "s": "line\\nbreak \\u0085", "__proto__": "p", "t": {"u": {"v": "x: y"}}, "l": [{"k": 1}, {"k": [[1], {"z": ""}]}], "e": {}}';

const toJson = (source: string, extra: object = {}) =>
  JSON.parse(run(formula, { source, indent: 'compact', ...extra }).converted);

it('reads YAML as PyYAML does', () => {
  expect(toJson(Y)).toEqual(JSON.parse(YJ));
  expect(toJson(Y.replace(/\n/g, '\r\n'))).toEqual(JSON.parse(YJ));
});

it('reads TOML as tomllib does', () => {
  const o = run(formula, { source: T });
  expect(o.conversion).toBe('TOML to JSON');
  expect(JSON.parse(o.converted)).toEqual(JSON.parse(TJ));
  expect(o.notes[1]).toContain('3 dates or times');
});

it('writes output that PyYAML and tomllib read back', () => {
  expect(run(formula, { source: J, to: 'yaml' }).converted).toBe(JY);
  expect(toJson(JY, { from: 'yaml' })).toEqual(JSON.parse(J));
  expect(run(formula, { source: J, to: 'toml', nulls: 'omit' }).converted).toBe(JT);
  expect(toJson(JT, { from: 'toml' })).toEqual(JSON.parse(JTJ));
  const e = run(formula, { source: J, to: 'toml', nulls: 'empty' });
  expect(toJson(e.converted, { from: 'toml' })).toEqual(JSON.parse(JEJ));
  expect(e.notes[1]).toContain('l.k[1].z');
});

it('handles ambiguous YAML values', () => {
  for (const v of ['no', 'Yes', 'on', 'OFF', '1.10', '012', '1_000', '1:30', '0o17', '1e3', '0x1F'])
    expect(refusal(formula, { source: `k: ${v}` })).toContain('ambiguous');
  for (const v of ['no', '1.10', '012'])
    expect(toJson(`k: ${v}`, { ambiguous: 'text' })).toEqual({ k: v });
  expect(toJson('a: off\nb: 1.10\nc: 0x1F', { ambiguous: 'typed' })).toEqual({
    a: false,
    b: 1.1,
    c: 31,
  });
  expect(refusal(formula, { source: 'k: 012', ambiguous: 'typed' })).toContain('disagree');
  expect(refusal(formula, { source: 'on: push' })).toContain('Quote it');
  expect(toJson('on: push', { ambiguous: 'text' })).toEqual({ on: 'push' });
  expect(toJson('a: "no"\nb: \'1.10\'\nc: 2.0')).toEqual({ a: 'no', b: '1.10', c: 2 });
});

it('quotes risky text in YAML', () => {
  const risky = ['y', 'No', 'null', '~', '', ' x', '1.10', '- a', 'a #b', '2027-01-01', '<<'];
  const out = run(formula, { source: JSON.stringify(risky), to: 'yaml' }).converted;
  expect(out).toBe(risky.map((s) => `- ${JSON.stringify(s)}`).join('\n'));
});

it('keeps dates between YAML and TOML', () => {
  const t = run(formula, { source: 'd: 2027-03-04 05:06:07z', to: 'toml' }).converted;
  expect(t).toBe('d = 2027-03-04T05:06:07Z');
  expect(run(formula, { source: `${t}\nc = 05:06:07`, to: 'yaml' }).converted).toBe(
    'd: 2027-03-04T05:06:07Z\nc: "05:06:07"',
  );
});

it('refuses what it cannot carry over', () => {
  const cases: [string, string, string][] = [
    ['yaml', 'a: *x', 'Aliases'],
    ['yaml', 'a: !!str 1', 'Tags'],
    ['yaml', 'a:\n  <<: {b: 1}', 'Merge'],
    ['yaml', 'a: 1\n---\nb: 2', 'one YAML document'],
    ['yaml', 'a: one\n  two', 'indentation'],
    ['yaml', 'a: "one\n  two"', 'one line'],
    ['yaml', 'a:\n\tb: 1', 'Tabs'],
    ['yaml', 'a: 1\na: 2', 'twice'],
    ['yaml', 'a: .inf', 'no JSON'],
    ['toml', 'a = nan', 'no JSON'],
    ['toml', 'a = hello', 'quotes'],
    ['toml', '[a]\n[a]', 'twice'],
    ['toml', 'a.b = 1\n[a]', 'twice'],
    ['toml', 'a = {b = 1}\na.c = 2', 'already defined'],
    ['toml', 'a = 2027-02-30', 'date'],
    ['toml', 'a = 07:32', 'date'],
    ['json', '{"a": 1, "a": 2}', 'twice'],
    ['json', '[1,]', 'Unexpected'],
    ['json', '[9007199254740993]', 'too large'],
    ['json', '[0.10000000000000001]', 'precision'],
    ['json', '["\\ud800"]', 'surrogate'],
    ['json', '['.repeat(40) + ']'.repeat(40), 'deeper'],
  ];
  for (const [from, source, msg] of cases)
    expect(refusal(formula, { source, from: from as 'json' })).toContain(msg);
  expect(refusal(formula, { source: '[1]', to: 'toml' })).toContain('named keys');
  expect(refusal(formula, { source: '{"a": [null]}', to: 'toml' })).toContain('a[0]');
});

it('copes with edge cases', () => {
  expect(toJson('a: |+')).toEqual({ a: '' });
  expect(toJson('a: >-2\n  x\n  y')).toEqual({ a: 'x y' });
  expect(toJson('a: [\n  1,\n]')).toEqual({ a: [1] });
  expect(run(formula, { source: '{"__proto__": 1, "": 2}', to: 'toml' }).converted).toBe(
    '__proto__ = 1\n"" = 2',
  );
  expect(run(formula, { source: '{}', to: 'toml' }).notes).toHaveLength(2);
  expect(run(formula, { source: '[1]', indent: 'four' }).converted).toBe('[\n    1\n]');
  expect(run(formula, { source: '[server]\na = 1' }).conversion).toContain('TOML');
  expect(run(formula, { source: '{a: 1}' }).conversion).toContain('YAML');
});
