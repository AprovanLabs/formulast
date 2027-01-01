import { Figures, Headline, type ViewProps } from 'formulast/ui';

const verdict = (ok: boolean) => (ok ? 'Pass' : <span style={{ color: '#b42318' }}>Fail</span>);

export default function View({ outputs: o, set }: ViewProps) {
  return (
    <>
      <Headline
        label="Contrast ratio"
        value={<span data-output="ratio">{o.ratio.toFixed(2)} : 1</span>}
      />
      <div
        style={{
          background: o.surface,
          color: o.text,
          border: '1px solid #e4e4e7',
          padding: '16px 20px',
        }}
      >
        <div style={{ fontSize: 24, fontWeight: 600 }}>Large heading</div>
        <div>The quick brown fox jumps over the lazy dog.</div>
      </div>
      <Figures
        items={[
          { label: 'AA, normal text (4.5)', value: verdict(o.aa) },
          { label: 'AA, large text (3)', value: verdict(o.aaLarge) },
          { label: 'AAA, normal text (7)', value: verdict(o.aaa) },
          { label: 'AAA, large text (4.5)', value: verdict(o.aaaLarge) },
        ]}
      />
      <div>
        <button
          type="button"
          className="fx-link"
          onClick={() => {
            set('foreground', o.surface);
            set('background', o.text);
          }}
        >
          Swap colors
        </button>
      </div>
    </>
  );
}
