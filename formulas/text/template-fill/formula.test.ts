import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import { loadTable } from './load';

const go = (table: string, template: string, o: object = {}) =>
  run(formula, { table, template, ...o });

it('keeps values as written', () => {
  expect(go('a,b\n1.50,007', '{{A}}-{{ b }}').output).toBe('1.50-007');
  expect(go('[{"a":2.50,"b":null,"c":true}]', '{{a}}|{{b}}|{{c}}').output).toBe('2.50||true');
});
it('does not expand inserted values', () => {
  expect(go('a,b\n{{b}},$&', '{{a}}{{b}}').output).toBe('{{b}}$&');
});
it('escapes', () => {
  const t = JSON.stringify([{ a: 'a&b <"c"> \'d\',\n' }]);
  expect(go(t, '{{a}}', { escaping: 'html' }).output).toBe(
    'a&amp;b &lt;&quot;c&quot;&gt; &#39;d&#39;,\n',
  );
  expect(JSON.parse(go(t, '"{{a}}"', { escaping: 'json' }).output)).toBe('a&b <"c"> \'d\',\n');
  expect(go(t, '{{a}}', { escaping: 'csv' }).output).toBe('"a&b <""c""> \'d\',\n"');
  expect(go("a\nit's (ok)!", '{{a}}', { escaping: 'url' }).output).toBe('it%27s%20%28ok%29%21');
});
it('separates rows', () => {
  expect(go('a\n1\n2', '{{a}}', { separator: 'custom', customSeparator: '\\t' }).output).toBe(
    '1\t2',
  );
  expect(go('a\n1\n2', '{{a}}', { separator: 'none' }).output).toBe('12');
});
it('reports unknown placeholders once', () => {
  const o = go('a\n1', '{{x}}{{a}}{{x}}{{constructor}}', { unknown: 'blank' });
  expect(o.unknownPlaceholders).toEqual(['x', 'constructor']);
  expect(o.output).toBe('1');
  expect(go('__proto__\n1', '{{__proto__}}').output).toBe('1');
});
it('refuses bad templates and oversized output', () => {
  for (const s of ['plain', '{{a', '{{}}', '{{{a}}}', '{{a|upper}}'])
    expect(refusal(formula, { table: 'a\n1', template: s })).toBeTruthy();
  expect(refusal(formula, { table: 'a', template: '{{a}}' })).toContain('no rows');
  expect(
    refusal(formula, { table: `a\n${'x'.repeat(1000)}`, template: '{{a}}'.repeat(60) }),
  ).toContain('50000');
});

// Long integer IDs in every written form, and the same without the plus sign JSON forbids.
const IDS = [
  '12345678901234567890',
  '12345678901234567891.0',
  '+12345678901234567892',
  '-12345678901234567893',
  '1.2345678901234567894e19',
  '123456789012345678950E-1',
  '9007199254740993',
];
const JSON_IDS = IDS.filter((s) => s[0] !== '+');

it('types full-precision decimals as numbers in its loader', () => {
  const table = 'v\n0.3333333333333333\n4.0000000000000000';
  const json = '[{"v":0.3333333333333333},{"v":4.0000000000000000}]';
  for (const t of [table, json]) {
    expect(loadTable(t, 'table').rows).toEqual([[1 / 3], [4]]);
    expect(go(t, '{{v}}', { separator: 'none' }).output).toBe(
      '0.33333333333333334.0000000000000000',
    );
  }
});
it('keeps long integer IDs unchanged', () => {
  const table = `v\n${IDS.join('\n')}`;
  const json = `[${JSON_IDS.map((s) => `{"v":${s}}`).join(',')}]`;
  expect(loadTable(table, 'table').rows).toEqual(IDS.map((s) => [s]));
  expect(loadTable(json, 'table').rows).toEqual(JSON_IDS.map((s) => [s]));
  expect(go(table, '<{{v}}>', { separator: 'none' }).output).toBe(
    IDS.map((s) => `<${s}>`).join(''),
  );
  expect(go(json, '<{{v}}>', { separator: 'none' }).output).toBe(
    JSON_IDS.map((s) => `<${s}>`).join(''),
  );
  expect(go('[{"v":[9007199254740993, {"w": "a b"}]}]', '{{v}}').output).toBe(
    '[9007199254740993,{"w":"a b"}]',
  );
});
