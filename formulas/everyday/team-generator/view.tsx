import { formatValue } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { type Card, GroupCards } from '../_shared/w2-groups-cards';

export default function View(view: ViewProps) {
  const { spec, outputs } = view;
  const average = spec.outputs.teams.columns!.average;
  const skill = spec.outputs.roster.columns!.skill;
  const cards: Card[] = outputs.teams.map((t: any) => ({
    title: t.team,
    meta:
      t.average === null || t.average === undefined
        ? `${t.size} ${t.size === 1 ? 'person' : 'people'}`
        : `${t.size === 1 ? '1 person' : `${t.size} people`} · avg ${formatValue(average, t.average)}`,
    rows: [],
  }));
  for (const p of outputs.roster)
    cards[p.teamNumber - 1].rows.push({
      name: p.name,
      detail: p.skill === null || p.skill === undefined ? '' : formatValue(skill, p.skill),
    });
  return <GroupCards view={view} title="Lineups" cards={cards} table="roster" />;
}
