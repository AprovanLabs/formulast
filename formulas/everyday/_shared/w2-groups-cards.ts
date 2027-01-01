import { isBlock } from 'formulast';
import { Results, Section, type ViewProps } from 'formulast/ui';
import { Fragment, createElement as h } from 'react';

export interface Card {
  title: string;
  /** Short facts beside the title. */
  meta: string;
  /** Share of the card's places that are taken, drawn as a bar. */
  fill?: number;
  rows: { name: string; detail?: string }[];
}

const line = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  flexWrap: 'wrap' as const,
  columnGap: 10,
};
const soft = { color: 'var(--muted)', fontSize: 13, fontVariantNumeric: 'tabular-nums' };

/** The standard headline and figures, one card per group, and a table folded away below. */
export function GroupCards({
  view: { spec, outputs, inputs },
  title,
  cards,
  table,
}: {
  view: ViewProps;
  title: string;
  cards: Card[];
  table: string;
}) {
  const only = (keep: (k: string) => boolean) => ({
    ...spec,
    outputs: Object.fromEntries(
      Object.keys(spec.outputs)
        .filter(keep)
        .map((k) => [k, spec.outputs[k]]),
    ),
  });
  const card = (c: Card) =>
    h(
      'div',
      {
        key: c.title,
        style: {
          border: '1px solid var(--line)',
          borderRadius: 6,
          overflow: 'hidden',
          overflowWrap: 'anywhere',
          fontSize: 14,
          background: 'var(--card)',
        },
      },
      h(
        'div',
        { style: { ...line, padding: '8px 12px', background: 'var(--wash)' } },
        h('strong', null, c.title),
        h('span', { style: soft }, c.meta),
      ),
      c.fill !== undefined &&
        h(
          'div',
          { 'aria-hidden': true, style: { height: 4, background: 'var(--line)' } },
          h('div', {
            style: { height: '100%', width: `${c.fill * 100}%`, background: 'var(--brand)' },
          }),
        ),
      h(
        'ul',
        { style: { listStyle: 'none', margin: 0, padding: '6px 12px' } },
        c.rows.map((r) =>
          h(
            'li',
            { key: r.name, style: { ...line, padding: '3px 0' } },
            h('span', null, r.name),
            r.detail ? h('span', { style: soft }, r.detail) : null,
          ),
        ),
      ),
    );
  return h(
    Fragment,
    null,
    h(Results, { spec: only((k) => !isBlock(spec.outputs[k])), outputs, inputs }),
    h(Section, {
      title,
      children: h(
        'div',
        {
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
            gap: 12,
            alignItems: 'start',
          },
        },
        cards.map(card),
      ),
    }),
    h(
      'details',
      { className: 'fx-more' },
      h('summary', null, 'Show as a table'),
      h(Results, { spec: only((k) => k === table), outputs, inputs }),
    ),
  );
}
