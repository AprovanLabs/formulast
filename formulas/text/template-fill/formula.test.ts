import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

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
