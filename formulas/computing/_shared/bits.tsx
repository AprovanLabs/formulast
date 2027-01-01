/** A row of bits in labeled groups, wrapping on narrow screens. */
export function BitRow({
  groups,
  per = 4,
}: {
  groups: { bits: string; shade?: 'dark' | 'mid' | 'light'; title?: string }[];
  per?: number;
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 6px' }}>
      {groups.flatMap((g, gi) => {
        const chunks: string[] = [];
        for (let i = 0; i < g.bits.length; i += per) chunks.push(g.bits.slice(i, i + per));
        return chunks.map((c, ci) => (
          <span key={`${gi}-${ci}`} title={g.title} style={{ display: 'inline-flex', gap: 1 }}>
            {[...c].map((bit, i) => {
              const on = bit === '1';
              const ink =
                g.shade === 'mid' ? '#2563a8' : g.shade === 'light' ? '#b4532a' : '#18181b';
              return (
                <span
                  key={i}
                  className="fx-mono"
                  style={{
                    width: 15,
                    textAlign: 'center',
                    fontSize: 12,
                    lineHeight: '20px',
                    background: on ? ink : '#fff',
                    color: on ? '#fff' : g.shade ? ink : '#6b6b74',
                    boxShadow: `inset 0 0 0 1px ${g.shade ? ink : on ? ink : '#d0d0d5'}`,
                  }}
                >
                  {bit}
                </span>
              );
            })}
          </span>
        ));
      })}
    </div>
  );
}
