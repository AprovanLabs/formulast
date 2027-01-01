import type { ViewProps } from 'formulast/ui';
import { type Card, GroupCards } from '../_shared/w2-groups-cards';
import { keyOf } from '../_shared/w2-groups-roster';

export default function View(view: ViewProps) {
  const { outputs } = view;
  const at = new Map<string, Card>();
  for (const t of outputs.occupancy)
    if (t.guests > 0)
      at.set(t.table, {
        title: t.table,
        meta: `${t.guests} of ${t.capacity} seats`,
        fill: t.guests / t.capacity,
        rows: [],
      });
  // Guests arrive alphabetically; gather each group under its first guest.
  const rows: any[] = outputs.assignments;
  const first = new Map<string, number>();
  rows.forEach((r, i) => {
    const g = keyOf(r.group);
    if (g && !first.has(g)) first.set(g, i);
  });
  const order = rows
    .map((r, i) => ({ r, i, lead: first.get(keyOf(r.group)) ?? i }))
    .sort((a, b) => a.lead - b.lead || a.i - b.i);
  for (const { r } of order)
    at.get(r.table)?.rows.push({
      name: r.seats > 1 ? `${r.guest} (${r.seats})` : r.guest,
      detail: r.group,
    });
  return (
    <GroupCards view={view} title="Seating plan" cards={[...at.values()]} table="assignments" />
  );
}
