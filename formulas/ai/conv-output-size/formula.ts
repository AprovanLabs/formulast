import { check, defineFormula, f } from 'formulast';

const dim = (label: string, def?: number, min = 1, max = 100000) =>
  f.integer({ label, min, max, default: def });

export default defineFormula({
  title: 'Convolution output size',
  summary: 'Works out the output shape of a convolution, pooling, or transposed convolution layer.',
  about:
    'Use this to check that layers in a convolutional network fit together. The same arithmetic covers 1D, 2D, and 3D convolutions and pooling, one axis at a time. Leave the width blank for square inputs. “Same” padding picks the total padding that makes the output equal the input divided by the stride, rounded up, as TensorFlow does; it may be uneven between the two sides. Transposed convolutions follow the PyTorch definition.',
  tags: [
    'convolution',
    'conv2d',
    'cnn',
    'output shape',
    'padding',
    'stride',
    'pooling',
    'transposed convolution',
    'receptive field',
    'what size is my conv output',
  ],
  equation:
    'effective kernel k′ = d (k − 1) + 1\nout = floor((n + 2p − k′) ÷ s) + 1\ntransposed out = (n − 1) s − 2p + k′ + output padding',
  sources: [
    {
      title: 'Dumoulin and Visin, A guide to convolution arithmetic for deep learning (2016)',
      url: 'https://arxiv.org/abs/1603.07285',
    },
  ],
  inputs: {
    layer: f.choice({
      label: 'Layer type',
      default: 'conv',
      options: { conv: 'Convolution or pooling', transposed: 'Transposed convolution' },
    }),
    height: dim('Input height (or length)'),
    width: f.optional(
      f.integer({ label: 'Input width', min: 1, max: 100000, help: 'Blank means square.' }),
    ),
    kernel: dim('Kernel size', 3, 1, 10000),
    stride: dim('Stride', 1, 1, 10000),
    paddingMode: f.choice({
      label: 'Padding mode',
      default: 'explicit',
      options: { explicit: 'Fixed amount', same: 'Same (auto)' },
    }),
    padding: f.integer({
      label: 'Padding per side',
      min: 0,
      max: 10000,
      default: 0,
      when: { paddingMode: 'explicit' },
    }),
    dilation: f.integer({ label: 'Dilation', min: 1, max: 1000, default: 1, advanced: true }),
    outputPadding: f.integer({
      label: 'Output padding',
      min: 0,
      max: 10000,
      default: 0,
      when: { layer: 'transposed' },
    }),
    ceil: f.boolean({
      label: 'Round up (ceil mode)',
      default: false,
      advanced: true,
      when: { layer: 'conv', paddingMode: 'explicit' },
    }),
  },
  outputs: {
    shape: f.text({ label: 'Output shape' }),
    outHeight: f.integer({ label: 'Output height' }),
    outWidth: f.integer({ label: 'Output width' }),
    effective: f.integer({ label: 'Effective kernel size' }),
    totalPadding: f.integer({ label: 'Total padding on height' }),
    positions: f.integer({ label: 'Output positions' }),
  },
  compute: ({
    height,
    width,
    kernel,
    stride: s,
    paddingMode,
    padding,
    layer,
    dilation,
    outputPadding,
    ceil,
  }) => {
    const k = dilation * (kernel - 1) + 1;
    const solve = (n: number, field: string) => {
      if (layer === 'transposed') {
        check(
          paddingMode === 'explicit',
          'Choose a fixed padding for transposed convolution.',
          'paddingMode',
        );
        check(
          outputPadding < Math.max(s, dilation),
          'Output padding must be smaller than the stride or the dilation.',
          'outputPadding',
        );
        const out = (n - 1) * s - 2 * padding + k + outputPadding;
        check(out >= 1, 'Too much padding: the output would be empty.', 'padding');
        return { out, pad: 2 * padding };
      }
      if (paddingMode === 'same') {
        const out = Math.ceil(n / s);
        return { out, pad: Math.max(0, (out - 1) * s + k - n) };
      }
      const span = n + 2 * padding - k;
      check(
        span >= 0,
        `A kernel spanning ${k} does not fit in ${n + 2 * padding} with this padding.`,
        field,
      );
      let out = (ceil ? Math.ceil(span / s) : Math.floor(span / s)) + 1;
      // As in common frameworks, drop a last window that would start inside the right padding.
      if (ceil && (out - 1) * s >= n + padding) out--;
      return { out, pad: 2 * padding };
    };
    const h = solve(height, 'height');
    const w = solve(width ?? height, 'width');
    return {
      shape: `${h.out} × ${w.out}`,
      outHeight: h.out,
      outWidth: w.out,
      effective: k,
      totalPadding: h.pad,
      positions: h.out * w.out,
    };
  },
  examples: [
    {
      title: 'ResNet stem',
      inputs: { height: 224, kernel: 7, stride: 2, padding: 3 },
      outputs: { shape: '112 × 112', positions: 12544 },
    },
    {
      title: 'AlexNet first layer',
      inputs: { height: 227, kernel: 11, stride: 4 },
      outputs: { outHeight: 55 },
    },
    {
      title: 'Dilated, non-square',
      inputs: { height: 64, width: 48, kernel: 3, dilation: 2, padding: 1, stride: 2 },
      outputs: { outHeight: 31, outWidth: 23, effective: 5 },
    },
    {
      title: 'Same padding',
      inputs: { height: 28, kernel: 5, stride: 2, paddingMode: 'same' },
      outputs: { outHeight: 14, totalPadding: 3 },
    },
    {
      title: 'Upsampling with transposed conv',
      inputs: { height: 16, kernel: 4, stride: 2, padding: 1, layer: 'transposed' },
      outputs: { outHeight: 32 },
    },
    {
      title: 'Ceil mode pooling',
      inputs: { height: 10, kernel: 3, stride: 2, ceil: true },
      outputs: { outHeight: 5 },
    },
  ],
  refusals: [{ inputs: { height: 2, kernel: 5 }, message: 'does not fit' }],
});
