import ts from 'typescript';

const BANNED: Record<string, string> = {
  Date: 'Take dates as inputs and use the date helpers in "formulast".',
  Intl: 'Return plain numbers; the widget formats them.',
  Promise: 'compute must be synchronous.',
  eval: 'Not allowed.',
  Function: 'Not allowed.',
  fetch: 'Formulas have no network.',
  setTimeout: 'compute must be synchronous.',
  setInterval: 'compute must be synchronous.',
  structuredClone: 'Copy with spread or map.',
  URL: 'Parse text yourself.',
  URLSearchParams: 'Parse text yourself.',
  TextEncoder: 'Use utf8 from "formulast/lib/bytes".',
  TextDecoder: 'Use fromUtf8 from "formulast/lib/bytes".',
  crypto: 'Not available.',
  performance: 'Formulas have no clock.',
  process: 'Not available.',
  globalThis: 'Not allowed.',
  window: 'Not available.',
  document: 'Not available.',
  require: 'Use import.',
  console: 'Remove logging.',
  WeakRef: 'Not deterministic.',
  FinalizationRegistry: 'Not deterministic.',
  SharedArrayBuffer: 'Not allowed.',
  Atomics: 'Not allowed.',
  atob: 'Use fromBase64 from "formulast/lib/bytes".',
  btoa: 'Use toBase64 from "formulast/lib/bytes".',
};
const METHODS = new Set([
  'toLocaleString',
  'toLocaleDateString',
  'toLocaleTimeString',
  'localeCompare',
]);

/** Finds code that can't run deterministically in the sandbox. */
export function sourceProblems(text: string): string[] {
  const file = ts.createSourceFile('f.ts', text, ts.ScriptTarget.Latest, true);
  const out = new Set<string>();
  const declared = new Set<string>();
  const say = (n: ts.Node, m: string) =>
    out.add(`line ${file.getLineAndCharacterOfPosition(n.getStart()).line + 1}: ${m}`);

  const collect = (n: ts.Node) => {
    if (
      (ts.isVariableDeclaration(n) ||
        ts.isParameter(n) ||
        ts.isBindingElement(n) ||
        ts.isFunctionDeclaration(n) ||
        ts.isImportSpecifier(n)) &&
      n.name &&
      ts.isIdentifier(n.name)
    )
      declared.add(n.name.text);
    ts.forEachChild(n, collect);
  };
  collect(file);

  const isName = (n: ts.Identifier) => {
    const p = n.parent;
    if (ts.isPropertyAccessExpression(p) && p.name === n) return true;
    if (
      (ts.isPropertyAssignment(p) ||
        ts.isMethodDeclaration(p) ||
        ts.isPropertyDeclaration(p) ||
        ts.isPropertySignature(p)) &&
      p.name === n
    )
      return true;
    return (
      ts.isImportSpecifier(p) ||
      ts.isExportSpecifier(p) ||
      (ts.isBindingElement(p) && p.propertyName === n)
    );
  };

  const visit = (n: ts.Node) => {
    if (ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return;
    if (ts.isIdentifier(n) && Object.hasOwn(BANNED, n.text) && !declared.has(n.text) && !isName(n))
      say(n, `${n.text} is unavailable in formulas. ${BANNED[n.text]}`);
    if (ts.isPropertyAccessExpression(n)) {
      if (n.name.text === 'random' && n.expression.getText() === 'Math')
        say(n, 'Math.random is unavailable. Take an f.seed input and use seeded().');
      if (METHODS.has(n.name.text))
        say(n, `${n.name.text} depends on the locale. Compare or format explicitly.`);
    }
    if (
      ts.isAwaitExpression(n) ||
      (ts.canHaveModifiers(n) &&
        ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword))
    )
      say(n, 'Formulas must be synchronous.');
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword)
      say(n, 'Use static imports.');
    ts.forEachChild(n, visit);
  };
  visit(file);
  return [...out];
}

const UNSEEN = new Set([
  'summary',
  'about',
  'tags',
  'equation',
  'sources',
  'caution',
  'chart',
  'examples',
  'refusals',
  'checks',
  'probes',
  'steps',
]);

/** A formula's source without what only its own page and tests use, for inlining elsewhere. */
export function lean(text: string): string {
  const file = ts.createSourceFile('f.ts', text, ts.ScriptTarget.Latest, true);
  const cuts: [number, number, string][] = [];
  for (const st of file.statements) {
    if (!ts.isExportAssignment(st) || !ts.isCallExpression(st.expression)) continue;
    const arg = st.expression.arguments[0];
    if (!arg || !ts.isObjectLiteralExpression(arg)) continue;
    for (const p of arg.properties) {
      if (!ts.isPropertyAssignment(p) || !ts.isIdentifier(p.name) || !UNSEEN.has(p.name.text))
        continue;
      const k = p.name.text;
      const blank =
        k === 'examples' || k === 'tags' ? '[]' : k === 'summary' || k === 'about' ? "''" : '';
      if (blank) cuts.push([p.initializer.getStart(), p.initializer.getEnd(), blank]);
      else {
        const end = p.getEnd();
        const comma = /^\s*,/.exec(text.slice(end));
        cuts.push([p.getStart(), end + (comma ? comma[0].length : 0), '']);
      }
    }
  }
  let out = text;
  for (const [a, b, t] of cuts.reverse()) out = out.slice(0, a) + t + out.slice(b);
  return out;
}
