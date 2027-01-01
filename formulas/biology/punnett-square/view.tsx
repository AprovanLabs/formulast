import { formatNumber } from 'formulast';
import { Headline, Section, Table, type ViewProps } from 'formulast/ui';

const TINTS = [
  '#dbe7f5',
  '#f6e3d6',
  '#dcebdc',
  '#efe6c8',
  '#e8dff0',
  '#d9eeee',
  '#f3dbe3',
  '#e6e6e6',
  '#ffffff',
];
const tint = (n: number) => TINTS[(n - 1) % TINTS.length];

interface Cell {
  row: string;
  column: string;
  genotype: string;
  group: number;
}
interface Pheno {
  phenotype: string;
  pattern: string;
  fraction: string;
  chance: number;
}

export default function View({ outputs: o, spec }: ViewProps) {
  const cells = o.cells as Cell[];
  const phenos = o.phenotypes as Pheno[];
  const n = Math.round(Math.sqrt(cells.length));
  const head = {
    display: 'grid',
    placeItems: 'center',
    fontWeight: 600,
    color: 'var(--muted)',
    minHeight: 28,
  };
  return (
    <>
      <Headline
        label="Phenotype ratio"
        value={<span data-output="phenotypeRatio">{o.phenotypeRatio}</span>}
        note={<span data-output="cross">{o.cross}</span>}
      />
      <div
        role="img"
        aria-label={`Punnett square for ${o.cross}: ${cells.map((c) => c.genotype).join(', ')}`}
        style={{
          display: 'grid',
          gridTemplateColumns: `2.5em repeat(${n}, minmax(0, 1fr))`,
          gap: 2,
          maxWidth: n === 2 ? 280 : 400,
          width: '100%',
          margin: '0 auto',
          fontSize: 15,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div />
        {cells.slice(0, n).map((c, i) => (
          <div key={i} style={head}>
            {c.column}
          </div>
        ))}
        {cells.map((c, i) => [
          i % n === 0 ? (
            <div key={`h${i}`} style={head}>
              {c.row}
            </div>
          ) : null,
          <div
            key={i}
            title={phenos[c.group - 1].phenotype}
            style={{
              display: 'grid',
              placeItems: 'center',
              aspectRatio: '1',
              background: tint(c.group),
              border: '1px solid var(--edge)',
              color: '#18181b',
            }}
          >
            {c.genotype}
          </div>,
        ])}
      </div>
      <Section title="Phenotypes">
        <table className="fx-table" style={{ width: '100%' }}>
          <tbody>
            {phenos.map((p, i) => (
              <tr key={i}>
                <td>
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-block',
                      width: 12,
                      height: 12,
                      marginRight: 8,
                      verticalAlign: -1,
                      background: tint(i + 1),
                      border: '1px solid var(--edge)',
                    }}
                  />
                  {p.phenotype} <span style={{ color: 'var(--muted)' }}>{p.pattern}</span>
                </td>
                <td className="fx-num">{p.fraction}</td>
                <td className="fx-num">{formatNumber(p.chance, { decimals: 2 })}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title={`Genotypes (${o.genotypeRatio})`}>
        <Table columns={spec.outputs.genotypes.columns ?? {}} rows={o.genotypes} />
      </Section>
    </>
  );
}
