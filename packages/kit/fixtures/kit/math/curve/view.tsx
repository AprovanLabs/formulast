import { Canvas, Handle, PALETTE, PaintGrid, Section, type ViewProps } from 'formulast/ui';

export default function View({ live, update, standard }: ViewProps) {
  const tiles: string[] = live.tiles;
  return (
    <>
      <Canvas label="Control points" x={[0, 1]} y={[0, 1]} equal grid={0.25} height={280} pad={16}>
        {(c) => (
          <>
            <path
              d={`M${c.x(0)} ${c.y(0)}C${c.x(live.x1)} ${c.y(live.y1)} ${c.x(live.x2)} ${c.y(live.y2)} ${c.x(1)} ${c.y(1)}`}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={3}
            />
            <path
              d={c.path([
                [0, 0],
                [live.x1, live.y1],
              ])}
              stroke="var(--edge)"
              strokeWidth={2}
            />
            <path
              d={c.path([
                [1, 1],
                [live.x2, live.y2],
              ])}
              stroke="var(--edge)"
              strokeWidth={2}
            />
            <Handle bind={{ x: 'x1', y: 'y1' }} label="First control point" />
            <Handle bind={{ x: 'x2', y: 'y2' }} label="Second control point" color={PALETTE[1]} />
          </>
        )}
      </Canvas>
      <Section title="Tiles">
        <PaintGrid
          label="Tiles"
          columns={4}
          cells={tiles.map((t) => (t === '-' ? null : t))}
          brushes={[
            { value: 'a', label: 'Fern' },
            { value: 'b', label: 'Moss' },
          ]}
          onChange={(cells) => update({ tiles: cells.map((t) => t ?? '-') })}
        />
      </Section>
      {standard}
    </>
  );
}
