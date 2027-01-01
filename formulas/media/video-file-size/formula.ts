import { check, defineFormula, f } from 'formulast';
import { duration } from '../_shared/camera';
import { bytes, readLength } from '../_shared/files';

export default defineFormula({
  title: 'Video file size',
  summary:
    'Estimates video file size from bitrate and length, or the bitrate that fits a size limit.',
  about:
    'A video’s size depends on its bitrate and running time, whatever the resolution or codec. Enter a bitrate to estimate the file, or leave it blank and give a size limit to find the bitrate to export at. With both, you also see how much footage that storage holds. Sizes use decimal units (1 GB = 1,000 MB), as drive makers do. Variable bitrate encodes and container overhead can shift the real size by a few percent.',
  tags: [
    'video size',
    'bitrate',
    'file size',
    'storage',
    'export settings',
    'mbps',
    'recording time',
    'video',
    'how big will my video be',
  ],
  equation:
    'bytes = (video + audio bitrate) × seconds ÷ 8\nvideo bitrate = size × 8 ÷ seconds − audio bitrate\nrecording time = storage × 8 ÷ total bitrate',
  inputs: {
    length: f.text({
      label: 'Length',
      maxLength: 16,
      help: 'h:mm:ss, mm:ss, or a number of minutes.',
    }),
    bitrate: f.optional(f.number({ label: 'Video bitrate', unit: 'Mbps', min: 0.01, max: 100000 })),
    audio: f.number({ label: 'Audio bitrate', unit: 'kbps', min: 0, max: 100000, default: 192 }),
    limit: f.optional(
      f.number({
        label: 'Size limit or storage',
        unit: 'GB',
        min: 0.001,
        max: 1e7,
        help: 'Without a bitrate, finds the bitrate that fits.',
      }),
    ),
  },
  outputs: {
    answer: f.text({ label: 'Result' }),
    gigabytes: f.number({ label: 'File size', unit: 'GB', decimals: 2 }),
    gibibytes: f.number({ label: 'File size in binary units', unit: 'GiB', decimals: 2 }),
    videoBitrate: f.number({ label: 'Video bitrate used', unit: 'Mbps', decimals: 2 }),
    perHour: f.text({ label: 'Size per hour' }),
    capacity: f.optional(f.text({ label: 'Recording time that fits' })),
  },
  compute: ({ length, bitrate, audio, limit }) => {
    const s = readLength(length);
    check(bitrate !== null || limit !== null, 'Enter a bitrate or a size limit.', 'bitrate');
    const a = audio * 1000;
    const v = bitrate !== null ? bitrate * 1e6 : (limit! * 8e9) / s - a;
    check(v > 0, 'The audio alone fills that size limit.', 'limit');
    const rate = (v + a) / 8;
    const b = rate * s;
    return {
      answer: bitrate !== null ? bytes(b) : `${Math.round(v / 1e4) / 100} Mbps`,
      gigabytes: b / 1e9,
      gibibytes: b / 2 ** 30,
      videoBitrate: v / 1e6,
      perHour: bytes(rate * 3600),
      capacity: bitrate !== null && limit !== null ? duration((limit * 1e9) / rate) : null,
    };
  },
  examples: [
    {
      title: '10-minute 1080p upload',
      inputs: { length: '10:00', bitrate: 8, audio: 384 },
      outputs: { answer: '629 MB', gigabytes: 0.6288, perHour: '3.77 GB' },
    },
    {
      title: 'Camera footage on a 128 GB card',
      inputs: { length: '1:00:00', bitrate: 100, audio: 0, limit: 128 },
      outputs: { answer: '45 GB', gigabytes: 45, gibibytes: 41.9095, capacity: '2 h 50 min' },
      tolerance: 0.0001,
    },
    {
      title: 'Fit two hours into 4 GB',
      inputs: { length: '2:00:00', audio: 128, limit: 4 },
      outputs: { answer: '4.32 Mbps', videoBitrate: 4.3164 },
      tolerance: 0.0001,
    },
  ],
  refusals: [
    { inputs: { length: '10:00' }, message: 'bitrate' },
    { inputs: { length: '600', limit: 0.01 }, message: 'audio alone' },
  ],
});
