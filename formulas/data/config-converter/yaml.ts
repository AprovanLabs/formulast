import {
  type Ctx,
  clip,
  codePoint,
  decimal,
  fail,
  intOf,
  MAX_DEPTH,
  type Node,
  put,
  stamp,
  type Table,
} from './tree';

export type Ambiguity = 'refuse' | 'text' | 'typed';

const BOOL = /^(?:true|True|TRUE|false|False|FALSE)$/;
const NULL = /^(?:|~|null|Null|NULL)$/;
const OLD_BOOL = /^(?:yes|Yes|YES|no|No|NO|on|On|ON|off|Off|OFF)$/;
const NUM = /^[-+]?(?:0|[1-9]\d*)(?:\.\d+(?:[eE][-+]\d+)?)?$|^\.\d+$/;
const ODD = /^[-+]?(?:(?:0|[1-9]\d*)(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;
const SPECIAL = /^(?:[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;
// Forms that YAML 1.1 and 1.2 readers disagree on.
const CLASH =
  /^[-+]?(?:0[bBoOxX][\da-fA-F_]+|[\d_]*(?:\.[\d_]*)?(?:[eE][-+]?\d+)?|\d[\d_]*(?::[0-5]?\d)+(?:\.[\d_]*)?)$/;
const DATEISH = /^\d{4}-\d\d?-\d\d?(?:(?:[Tt]|[ \t]+)\d\d?:\d\d|$)/;
const numish = (s: string) => /^[-+._\d]/.test(s);
const clash = (s: string) => /\d/.test(s) && CLASH.test(s);

const FROM = '0abt\tnvfre "/\\N_LP';
const TO = '\0\x07\b\t\t\n\v\f\r\x1b "/\\\x85\xa0\u2028\u2029';
const ESC = new Map([...FROM].map((c, i) => [c, TO[i]]));
const HEXLEN = new Map([
  ['x', 2],
  ['u', 4],
  ['U', 8],
]);
const BANNED = new Map([
  ['&', 'Anchors (&name) are not supported. Write the value out in full.'],
  ['*', 'Aliases (*name) are not supported. Write the value out in full, or quote it.'],
  ['!', 'Tags (!tag) are not supported. Remove the tag or quote the value.'],
  ['%', 'Directives and plain values starting with "%" are not supported.'],
]);

const isSp = (c: string | undefined) => c === ' ' || c === '\t';
const blank = (s: string) => /^[ \t]*(?:#.*)?$/.test(s);
const isDash = (s: string) => s[0] === '-' && (s.length === 1 || isSp(s[1]));
const isQ = (c: string) => c === '"' || c === "'";
const trimEnd = (s: string) => {
  let e = s.length;
  while (e && isSp(s[e - 1])) e--;
  return s.slice(0, e);
};
const indentOf = (s: string) => {
  let i = 0;
  while (s.charCodeAt(i) === 32) i++;
  return i;
};
/** Index of the colon ending a block key, or -1. */
function colon(s: string): number {
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === ':' && (i + 1 === s.length || isSp(s[i + 1]))) return i;
    if (c === '#' && i > 0 && isSp(s[i - 1])) return -1;
  }
  return -1;
}

export function parseYaml(src: string, ctx: Ctx, mode: Ambiguity): Node {
  // Work on whole lines; remember whether the last one had a newline.
  const closed = src.endsWith('\n');
  const lines = (closed ? src.slice(0, -1) : src).split('\n');
  let at = 0;
  let open = !closed;
  const bad = (m: string, line = at + 1): never => fail(m, line);
  const note = () => ctx.note('comments', '');

  const quoted = (s: string, i: number): [string, number] => {
    const q = s[i++];
    let out = '';
    for (;;) {
      if (i >= s.length) bad('Unclosed quote. Quoted text must fit on one line.');
      const c = s[i++];
      if (c === q) {
        if (q === "'" && s[i] === "'") i++;
        else return [out, i];
        out += c;
      } else if (c === '\\' && q === '"') {
        const e = s[i++];
        const len = HEXLEN.get(e);
        if (len) {
          out += codePoint(s.slice(i, i + len), len, at + 1);
          i += len;
        } else out += ESC.get(e) ?? bad(`Unknown escape "\\${e ?? ''}".`);
      } else out += c;
    }
  };

  const indicator = (s: string) => {
    const c = s[0];
    const b = BANNED.get(c);
    if (b) bad(b);
    if ('@`,]}|>#'.includes(c)) bad(`A plain value cannot start with "${c}". Quote it.`);
    if ((c === '?' || c === ':') && (s.length === 1 || isSp(s[1])))
      bad('Complex keys ("?") and values starting with ": " are not supported.');
    if (isDash(s)) bad('A list item cannot start here. Put it on the next line.');
  };

  const unsure = (s: string, why: string, typed?: () => Node): Node => {
    if (mode === 'text') return s;
    if (mode === 'typed')
      return typed
        ? typed()
        : bad(`YAML readers disagree on "${clip(s)}". Quote it or keep ambiguous values as text.`);
    return bad(
      `"${clip(s)}" is ambiguous: ${why}. Quote it, or choose how to read ambiguous values.`,
    );
  };

  const plain = (s: string): Node => {
    const num = () => decimal(s, at + 1);
    if (NULL.test(s)) return null;
    if (BOOL.test(s)) return s[0] === 't' || s[0] === 'T';
    if (OLD_BOOL.test(s))
      return unsure(s, 'older YAML readers take it as a boolean, newer ones as text', () =>
        /^(?:y|on)/i.test(s),
      );
    if (s === '=') return unsure(s, 'older YAML readers give it a special meaning');
    if (s === '<<') bad('Merge keys (<<) are not supported.');
    if (!numish(s)) return s;
    if (SPECIAL.test(s)) bad(`${s} has no JSON equivalent. Quote it to keep it as text.`);
    if (NUM.test(s))
      return /\.\d+0$/.test(s) ? unsure(s, `as a number it becomes ${Number(s)}`, num) : num();
    if (ODD.test(s)) return unsure(s, 'some YAML readers take it as a number, others as text', num);
    if (/^0x[\da-fA-F]+$/.test(s))
      return unsure(s, 'it reads as a hexadecimal number', () => intOf(Number(s), s, at + 1));
    if (clash(s)) return unsure(s, 'YAML versions read this form differently');
    if (DATEISH.test(s)) return stamp(s) ?? unsure(s, 'it looks like an unusual or invalid date');
    return s;
  };

  const keyOf = (s: string): string => {
    if (s === '<<') bad('Merge keys (<<) are not supported.');
    if (s.length > 1000) bad('A key is too long.');
    if (
      mode === 'refuse' &&
      (NULL.test(s) ||
        BOOL.test(s) ||
        OLD_BOOL.test(s) ||
        (numish(s) && (SPECIAL.test(s) || clash(s) || DATEISH.test(s))))
    )
      bad(
        `The key "${clip(s)}" may not be read as text. Quote it, or choose how to read ambiguous values.`,
      );
    return s;
  };

  /** Skips blank lines. Returns the indent of the next content line, or -1 at the end. */
  const peek = () => {
    for (; at < lines.length; at++) {
      const s = lines[at];
      if (!blank(s)) {
        const n = indentOf(s);
        if (s[n] === '\t') bad('Tabs cannot be used for indentation.');
        return n;
      }
      if (s.includes('#')) note();
    }
    return -1;
  };
  const rest = (s: string) => {
    if (!/^(?:[ \t]+#.*)?[ \t]*$/.test(s)) bad(`Unexpected "${clip(s.trim())}" after a value.`);
    if (s.includes('#')) note();
  };

  // Flow collections may span lines.
  const flow = (start: string, parent: number, depth: number): Node => {
    let s = start;
    let i = 0;
    const skip = () => {
      for (;;) {
        while (isSp(s[i])) i++;
        if (s[i] === '#' && (i === 0 || isSp(s[i - 1]))) {
          note();
          i = s.length;
        }
        if (i < s.length) return;
        if (++at >= lines.length) bad('A "[" or "{" is never closed.');
        s = lines[at];
        i = 0;
        const n = indentOf(s);
        if (!blank(s) && n <= parent && !(n === parent && /[\]}]/.test(s[n])))
          bad('Indent lines inside brackets more than their key.');
      }
    };
    const token = (): string => {
      const from = i;
      for (; i < s.length; i++) {
        const c = s[i];
        if (',[]{}'.includes(c) || (c === '#' && isSp(s[i - 1]))) break;
        if (c === ':' && (i + 1 === s.length || /[ \t,[\]{}]/.test(s[i + 1]))) break;
        if (c === ':' || c === '?') bad(`Quote values containing "${c}" inside brackets.`);
      }
      const raw = trimEnd(s.slice(from, i));
      if (!raw) bad(`Unexpected "${s[i]}".`);
      indicator(raw);
      return raw;
    };
    const sep = (end: string) => {
      skip();
      if (s[i] === ',') {
        i++;
        skip();
      } else if (s[i] !== end)
        bad(
          s[i] === ':' ? 'Wrap key-value pairs in a [ ] list in { }.' : `Expected "," or "${end}".`,
        );
    };
    const item = (d: number): Node => {
      ctx.count(d, at + 1);
      skip();
      const c = s[i];
      if (c === '[') {
        i++;
        const a: Node[] = [];
        skip();
        while (s[i] !== ']') {
          a.push(item(d + 1));
          sep(']');
        }
        i++;
        return a;
      }
      if (c === '{') {
        i++;
        const t: Table = new Map();
        skip();
        while (s[i] !== '}') {
          let k: string;
          if (isQ(s[i])) [k, i] = quoted(s, i);
          else k = keyOf(token());
          skip();
          if (s[i++] !== ':') bad(`Expected ":" after the key "${clip(k)}".`);
          skip();
          let v: Node = null;
          if (s[i] === ',' || s[i] === '}') ctx.count(d + 1, at + 1);
          else v = item(d + 1);
          put(t, k, v, at + 1);
          sep('}');
        }
        i++;
        return t;
      }
      if (isQ(c)) {
        const [v, j] = quoted(s, i);
        i = j;
        return v;
      }
      return plain(token());
    };
    const v = item(depth);
    rest(s.slice(i));
    at++;
    return v;
  };

  const block = (head: string, parent: number): string => {
    const m = /^([|>])(?:([1-9])([+-]?)|([+-])([1-9]?))?(.*)$/.exec(head)!;
    if (m[6] && !isSp(m[6][0])) bad('Malformed block text header.');
    rest(m[6]);
    const fold = m[1] === '>';
    const chomp = m[3] || m[4] || '';
    const given = Number(m[2] || m[5] || 0);
    if (given && parent < 0) bad('Indentation indicators are not supported here.');
    let ind = given ? parent + given : -1;
    const body: string[] = [];
    let lead = 0;
    for (at++; at < lines.length; at++) {
      const s = lines[at];
      const n = indentOf(s);
      const empty = n === s.length;
      if (ind < 0) {
        if (empty) {
          lead = Math.max(lead, n);
          body.push('');
          continue;
        }
        if (n <= parent) break;
        if (!n) bad('Indent the text of a top-level block.');
        if (lead > n) bad('A leading blank line is indented more than the text below it.');
        ind = n;
      }
      if (empty && n <= ind) body.push('');
      else if (n >= ind) body.push(s.slice(ind));
      else break;
    }
    // Newlines that follow the last content line.
    let breaks = open && at === lines.length ? 0 : 1;
    while (body.length && body[body.length - 1] === '') {
      body.pop();
      breaks++;
    }
    if (!body.length) return chomp === '+' ? '\n'.repeat(Math.max(0, breaks - 1)) : '';
    let out = '';
    let gap = 0;
    let prev = '';
    for (const b of body) {
      if (!b) {
        gap++;
        continue;
      }
      if (!prev) out += '\n'.repeat(gap);
      else if (!fold || isSp(prev[0]) || isSp(b[0])) out += '\n'.repeat(gap + 1);
      else out += gap ? '\n'.repeat(gap) : ' ';
      out += b;
      prev = b;
      gap = 0;
    }
    return out + '\n'.repeat(chomp === '-' ? 0 : chomp === '+' ? breaks : Math.min(1, breaks));
  };

  const isEntry = (s: string) =>
    isQ(s[0])
      ? /^[ \t]*:(?:[ \t]|$)/.test(s.slice(quoted(s, 0)[1]))
      : !'[{|>'.includes(s[0]) && colon(s) >= 0;

  const inline = (t: string, parent: number, depth: number): Node => {
    const c = t[0];
    let v: Node;
    if (c === '[' || c === '{') v = flow(t, parent, depth);
    else {
      ctx.count(depth, at + 1);
      if (c === '|' || c === '>') return block(t, parent);
      if (isQ(c)) {
        const [q, j] = quoted(t, 0);
        rest(t.slice(j));
        v = q;
      } else {
        indicator(t);
        const h = t.search(/[ \t]#/);
        if (h >= 0) note();
        const raw = trimEnd(h >= 0 ? t.slice(0, h) : t);
        if (colon(raw) >= 0) bad('A plain value cannot contain ": ". Quote it.');
        v = plain(raw);
      }
      at++;
    }
    if (peek() > parent) bad('Unexpected indentation. For text over several lines use | or >.');
    return v;
  };

  /** The value after "key:" or "-". */
  const after = (s: string, parent: number, depth: number, inMap: boolean): Node => {
    const t = s.replace(/^[ \t]+/, '');
    if (!blank(t)) return inline(t, parent, depth);
    if (t) note();
    at++;
    const n = peek();
    if (n > parent || (inMap && n === parent && isDash(lines[at].slice(n))))
      return node(n, depth, parent);
    ctx.count(depth, at);
    return null;
  };

  const node = (ind: number, depth: number, parent: number): Node => {
    const s = lines[at].slice(ind);
    const list = isDash(s);
    if (!list && !isEntry(s)) return inline(s, parent, depth);
    ctx.count(depth, at + 1);
    const a: Node[] = [];
    const t: Table = new Map();
    for (;;) {
      const n = peek();
      if (n < ind) break;
      if (n > ind) bad('Unexpected indentation.');
      const cur = lines[at].slice(n);
      if (list) {
        if (!isDash(cur)) break;
        const k = 1 + indentOf(cur.slice(1));
        const body = cur.slice(k);
        if (body[0] === '\t' && !blank(body)) bad('Use spaces after "-".');
        if (!blank(body) && (isDash(body) || isEntry(body))) {
          if (depth >= MAX_DEPTH) ctx.count(depth + 1, at + 1);
          lines[at] = ' '.repeat(ind + k) + body;
          a.push(node(ind + k, depth + 1, ind));
        } else a.push(after(body, ind, depth + 1, false));
        continue;
      }
      let k: string;
      let j: number;
      if (isQ(cur[0])) {
        [k, j] = quoted(cur, 0);
        while (isSp(cur[j])) j++;
        if (cur[j] !== ':' || (j + 1 < cur.length && !isSp(cur[j + 1])))
          bad('Expected ":" after a key.');
      } else {
        if (isDash(cur)) bad('A list item appears where a key was expected.');
        indicator(cur);
        j = '[{|>'.includes(cur[0]) ? -1 : colon(cur);
        if (j < 0) bad(`Expected "key: value" but found "${clip(cur.trim())}".`);
        k = keyOf(trimEnd(cur.slice(0, j)));
      }
      put(t, k, null, at + 1);
      t.set(k, after(cur.slice(j + 1), ind, depth + 1, true));
    }
    return list ? a : t;
  };

  const marker = (s: string, m: string) => s.startsWith(m) && (s.length === 3 || isSp(s[3]));
  const many = 'Only one YAML document can be converted at a time.';
  if (peek() === 0 && marker(lines[at], '---')) {
    if (!blank(lines[at].slice(3))) bad('Put content on the line after "---".');
    at++;
  }
  for (let i = at; i < lines.length; i++) {
    const s = lines[i];
    if (marker(s, '---')) bad(many, i + 1);
    if (marker(s, '...')) {
      if (!blank(s.slice(3)) || lines.slice(i + 1).some((l) => !blank(l))) bad(many, i + 1);
      lines.length = i;
      open = false;
    }
  }
  const n = peek();
  if (n < 0) fail('The YAML document is empty.');
  const root = node(n, 0, -1);
  if (peek() >= 0) bad('Unexpected content. Check the indentation.');
  return root;
}
