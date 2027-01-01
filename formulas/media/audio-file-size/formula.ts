import { defineFormula, f } from 'formulast';
import { bytes, readLength } from '../_shared/files';

export default defineFormula({
  title: 'Audio file size',
  summary: 'Works out the size of uncompressed or compressed audio from its format and length.',
  about:
    'Uncompressed PCM audio, as in WAV and AIFF files, uses sample rate × bit depth × channels bits every second. Compressed formats such as MP3, AAC, and Opus are sized by their bitrate alone. Lossless compression like FLAC usually lands between 50% and 70% of the uncompressed size, depending on the material. Multiply by the number of tracks to plan storage for a multitrack session. Sizes use decimal units and leave out small file headers.',
  tags: [
    'audio size',
    'wav',
    'mp3',
    'pcm',
    'sample rate',
    'bit depth',
    'bitrate',
    'podcast',
    'recording',
    'how big is an audio file',
  ],
  equation:
    'PCM bitrate = sample rate × bit depth × channels\nbytes = bitrate × seconds ÷ 8 × tracks',
  inputs: {
    length: f.text({
      label: 'Length',
      maxLength: 16,
      help: 'h:mm:ss, mm:ss, or a number of minutes.',
    }),
    format: f.choice({
      label: 'Format',
      default: 'pcm',
      options: { pcm: 'Uncompressed (WAV, AIFF)', compressed: 'Compressed (MP3, AAC, Opus)' },
    }),
    sampleRate: f.choice({
      label: 'Sample rate',
      default: 'r48000',
      when: { format: 'pcm' },
      options: {
        r22050: '22.05 kHz',
        r44100: '44.1 kHz',
        r48000: '48 kHz',
        r88200: '88.2 kHz',
        r96000: '96 kHz',
        r192000: '192 kHz',
      },
    }),
    bitDepth: f.choice({
      label: 'Bit depth',
      default: 'b24',
      when: { format: 'pcm' },
      options: { b8: '8-bit', b16: '16-bit', b24: '24-bit', b32: '32-bit' },
    }),
    channels: f.integer({
      label: 'Channels',
      min: 1,
      max: 64,
      default: 2,
      help: '1 for mono, 2 for stereo.',
      when: { format: 'pcm' },
    }),
    bitrate: f.number({
      label: 'Compressed bitrate',
      unit: 'kbps',
      min: 6,
      max: 10000,
      default: 192,
      when: { format: 'compressed' },
    }),
    tracks: f.integer({ label: 'Number of tracks', min: 1, max: 1000, default: 1, advanced: true }),
  },
  outputs: {
    size: f.text({ label: 'File size' }),
    megabytes: f.number({ label: 'File size in MB', unit: 'MB', decimals: 2 }),
    mebibytes: f.number({ label: 'File size in binary units', unit: 'MiB', decimals: 2 }),
    dataRate: f.number({ label: 'Bitrate per track', unit: 'kbps', decimals: 1 }),
    perMinute: f.text({ label: 'Size per minute' }),
    perHour: f.text({ label: 'Size per hour' }),
  },
  compute: ({ length, format, sampleRate, bitDepth, channels, bitrate, tracks }) => {
    const s = readLength(length);
    const bps =
      format === 'pcm' ? +sampleRate.slice(1) * +bitDepth.slice(1) * channels : bitrate * 1000;
    const rate = (bps / 8) * tracks;
    const b = rate * s;
    return {
      size: bytes(b),
      megabytes: b / 1e6,
      mebibytes: b / 2 ** 20,
      dataRate: bps / 1000,
      perMinute: bytes(rate * 60),
      perHour: bytes(rate * 3600),
    };
  },
  examples: [
    {
      title: 'One hour at 48 kHz, 24-bit',
      inputs: { length: '1:00:00' },
      outputs: { size: '1.04 GB', megabytes: 1036.8, dataRate: 2304, perMinute: '17.3 MB' },
    },
    {
      title: '74-minute CD audio',
      inputs: { length: '74', sampleRate: 'r44100', bitDepth: 'b16' },
      outputs: { megabytes: 783.216, mebibytes: 746.933, dataRate: 1411.2 },
      tolerance: 0.001,
    },
    {
      title: 'Four-minute MP3 at 320 kbps',
      inputs: { length: '4:00', format: 'compressed', bitrate: 320 },
      outputs: { size: '9.6 MB', megabytes: 9.6 },
    },
    {
      title: '16 mono tracks',
      inputs: { length: '30:00', channels: 1, tracks: 16 },
      outputs: { size: '4.15 GB', megabytes: 4147.2 },
    },
  ],
  refusals: [{ inputs: { length: 'a while' }, message: '4:30' }],
});
