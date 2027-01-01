import type { ViewProps } from 'formulast/ui';
import type { CSSProperties, ReactNode } from 'react';
import { BOX, WithHighlight } from '../_shared/w1-text-view';

const DEL: CSSProperties = {
  color: 'var(--bad)',
  background: 'var(--wash)',
  textDecoration: 'line-through',
};
const INS: CSSProperties = {
  color: 'var(--brand-deep)',
  background: 'var(--brand-wash)',
  textDecoration: 'underline',
};

/** Makes a change of only whitespace visible. */
const visible = (t: string) =>
  t.trim() ? t : t.replace(/ /g, '·').replace(/\t/g, '→').replace(/\r?\n/g, '↵\n');

/** Shortens long unchanged stretches. */
function trim(t: string, first: boolean, last: boolean, lines: boolean) {
  if (lines) {
    const parts = t.split(/(?<=\n)/);
    const keep = 3;
    if (parts.length <= (first || last ? keep : 2 * keep) + 1) return t;
    const head = first ? [] : parts.slice(0, keep);
    const tail = last ? [] : parts.slice(-keep);
    return `${head.join('')}⋯ ${parts.length - head.length - tail.length} unchanged lines ⋯\n${tail.join('')}`;
  }
  const keep = 80;
  if (t.length <= 2 * keep + 40) return t;
  return `${first ? '' : t.slice(0, keep)} ⋯ ${last ? '' : t.slice(-keep)}`;
}

export default function View(props: ViewProps) {
  const { original, changed, compareBy } = props.inputs;
  const spans: number[][] = props.outputs.spans;
  if (!spans.length) return <>{props.standard}</>;
  const lines = compareBy === 'line';
  const out: ReactNode[] = [];
  let at = 0;
  const gap = (t: string, first: boolean, last: boolean) => {
    if (!t) return;
    const shown = trim(t, first, last, lines);
    if (!lines) {
      out.push(<span key={out.length}>{shown}</span>);
      return;
    }
    // Changed lines are blocks of their own, so the break before them is implied.
    const body = shown.replace(/\n$/, '');
    out.push(<div key={out.length}>{!body || body.endsWith('\n') ? `${body}\u200b` : body}</div>);
  };
  const mark = (t: string, add: boolean) => {
    if (!t) return;
    const Tag = add ? 'ins' : 'del';
    const style = add ? INS : DEL;
    out.push(
      lines ? (
        <Tag key={out.length} style={{ ...style, display: 'block', textDecoration: 'none' }}>
          {t
            .replace(/\n$/, '')
            .split('\n')
            .map((l) => `${add ? '+' : '−'} ${l}`)
            .join('\n')}
        </Tag>
      ) : (
        <Tag key={out.length} style={style}>
          {visible(t)}
        </Tag>
      ),
    );
  };
  for (const [a0, a1, b0, b1] of spans) {
    gap(changed.slice(at, b0), at === 0, false);
    mark(original.slice(a0, a1), false);
    mark(changed.slice(b0, b1), true);
    at = b1;
  }
  const cut = spans.length >= 1500;
  if (!cut) gap(changed.slice(at), false, true);
  return (
    <WithHighlight props={props} title="Highlighted changes">
      <div style={{ display: 'flex', gap: 12, fontSize: 13, marginBottom: 8, flexWrap: 'wrap' }}>
        <del style={DEL}>removed</del>
        <ins style={INS}>added</ins>
        {cut && <span style={{ color: 'var(--muted)' }}>First 1500 changes shown</span>}
      </div>
      <div style={BOX}>{out}</div>
    </WithHighlight>
  );
}
