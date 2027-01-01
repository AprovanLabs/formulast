import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Half',
  summary: 'Divides a number in two equal parts.',
  about: 'A fixture for tests. It halves a number and refuses the number thirteen.',
  tags: ['half', 'divide'],
  inputs: { value: f.number({ label: 'Value', min: 0, max: 1000 }) },
  outputs: { result: f.number({ label: 'Result' }) },
  compute: ({ value }) => {
    check(value !== 13, 'Thirteen is unlucky.', 'value');
    return { result: value / 2 };
  },
  examples: [
    { title: 'Ten', inputs: { value: 10 }, outputs: { result: 5 } },
    { title: 'Three', inputs: { value: 3 }, outputs: { result: 1.5 } },
  ],
});
