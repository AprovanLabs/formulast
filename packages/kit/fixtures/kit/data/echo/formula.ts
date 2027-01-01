import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'JSON echo',
  summary: 'Returns any JSON value and names its type.',
  about: 'A fixture for tests. It accepts any JSON value, including null.',
  tags: ['json', 'echo'],
  inputs: { doc: f.json({ label: 'Document' }) },
  outputs: {
    kind: f.text({ label: 'Kind' }),
    copy: f.json({ label: 'Copy of document' }),
  },
  compute: ({ doc }) => ({ kind: doc === null ? 'nothing' : typeof doc, copy: doc }),
  examples: [
    { title: 'Object', inputs: { doc: { a: 1 } }, outputs: { kind: 'object' } },
    { title: 'Null', inputs: { doc: null }, outputs: { kind: 'nothing', copy: null } },
  ],
});
