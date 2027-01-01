import { check, defineFormula, f, refuse } from 'formulast';
import { allOnes, maskOf, parseAddress, parseBlock, showBlock } from '../_shared/ip';

const MAX_BLOCKS = 1000;

export default defineFormula({
  title: 'CIDR aggregation',
  summary:
    'Merges IP addresses, ranges, and CIDR blocks into the shortest list that covers them exactly.',
  about:
    'Use this to shrink firewall rules, route tables, and allow lists. Enter IPv4 or IPv6 addresses, CIDR blocks, or ranges such as 10.0.0.5-10.0.0.40. Overlapping and neighboring blocks are joined, and the result covers exactly the same addresses as the input. The single covering block is the smallest one that holds every address, gaps included, which helps when summarizing routes. Work with one address family at a time.',
  tags: [
    'cidr',
    'supernetting',
    'route summarization',
    'ip range to cidr',
    'firewall',
    'networking',
    'subnet',
    'ip address',
    'how to merge ip ranges',
  ],
  equation:
    'Two neighboring blocks of equal size merge when they fill one aligned block twice as large.',
  sources: [
    {
      title: 'RFC 4632, Classless Inter-domain Routing',
      url: 'https://www.rfc-editor.org/rfc/rfc4632',
    },
  ],
  inputs: {
    entries: f.list({
      label: 'Addresses, blocks, or ranges',
      of: f.text({ label: 'Entry', maxLength: 100 }),
      min: 1,
      max: 200,
      help: 'One per line, such as 10.0.0.0/24 or 10.0.1.0-10.0.1.99.',
    }),
  },
  outputs: {
    count: f.integer({ label: 'Blocks after merging' }),
    blocks: f.list({ label: 'Merged blocks', max: MAX_BLOCKS, of: f.text({ label: 'Block' }) }),
    given: f.integer({ label: 'Entries given' }),
    addresses: f.text({ label: 'Addresses covered' }),
    covering: f.text({ label: 'Single covering block' }),
    exact: f.boolean({ label: 'Covering block has no gaps' }),
  },
  compute: ({ entries }) => {
    let bits = 0;
    const same = (b: number) => {
      bits ||= b;
      check(bits === b, 'List IPv4 and IPv6 entries separately.', 'entries');
    };
    const ranges: [bigint, bigint][] = [];
    for (const raw of entries)
      for (const piece of raw.split(',')) {
        const e = piece.trim();
        if (!e) continue;
        const dash = e.split(/\s*[-–]\s*/);
        if (dash.length === 2) {
          const a = parseAddress(dash[0]);
          const b = parseAddress(dash[1]);
          if (!a || !b)
            refuse(`Write the range “${e}” as two addresses joined by a dash.`, 'entries');
          same(a.bits);
          same(b.bits);
          check(a.value <= b.value, `The range “${e}” ends before it starts.`, 'entries');
          ranges.push([a.value, b.value]);
        } else {
          const blk = parseBlock(e, 'entries', true);
          same(blk.bits);
          const start = blk.value & maskOf(blk.bits, blk.prefix);
          ranges.push([start, start | allOnes(blk.bits - blk.prefix)]);
        }
      }
    check(ranges.length > 0, 'Enter at least one address or CIDR block.', 'entries');
    ranges.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const merged: [bigint, bigint][] = [];
    for (const [s, e] of ranges) {
      const top = merged[merged.length - 1];
      if (top && s <= top[1] + 1n) {
        if (e > top[1]) top[1] = e;
      } else merged.push([s, e]);
    }
    const blocks: string[] = [];
    let total = 0n;
    for (const [s, e] of merged) {
      total += e - s + 1n;
      for (let at = s; at <= e; ) {
        // Largest aligned block that starts here and fits in what remains.
        let host = 0;
        while (host < bits) {
          const next = 1n << BigInt(host + 1);
          if ((at & (next - 1n)) !== 0n || at + next - 1n > e) break;
          host++;
        }
        check(
          blocks.length < MAX_BLOCKS,
          `This needs more than ${MAX_BLOCKS} blocks. Merge fewer ranges at a time.`,
          'entries',
        );
        blocks.push(showBlock(bits, at, bits - host));
        at += 1n << BigInt(host);
      }
    }
    const lo = merged[0][0];
    const diff = lo ^ merged[merged.length - 1][1];
    const host = diff === 0n ? 0 : diff.toString(2).length;
    return {
      count: blocks.length,
      blocks,
      given: ranges.length,
      addresses: total.toString(),
      covering: showBlock(bits, lo & maskOf(bits, bits - host), bits - host),
      exact: total === 1n << BigInt(host),
    };
  },
  examples: [
    {
      title: 'Tidy a firewall list',
      inputs: {
        entries: [
          '10.20.0.0/24',
          '10.20.1.0/24',
          '10.20.2.0/23',
          '10.20.1.128/25',
          '10.20.8.0-10.20.8.191',
          '10.20.8.192-10.20.9.255',
        ],
      },
      outputs: {
        count: 2,
        blocks: ['10.20.0.0/22', '10.20.8.0/23'],
        addresses: '1536',
        covering: '10.20.0.0/20',
        exact: false,
      },
    },
    {
      title: 'Range to CIDR',
      inputs: { entries: ['192.168.0.5-192.168.0.40'] },
      outputs: {
        blocks: [
          '192.168.0.5/32',
          '192.168.0.6/31',
          '192.168.0.8/29',
          '192.168.0.16/28',
          '192.168.0.32/29',
          '192.168.0.40/32',
        ],
        addresses: '36',
        covering: '192.168.0.0/26',
      },
    },
    {
      title: 'Four /24s make a /22',
      inputs: { entries: ['172.16.4.0/24', '172.16.5.0/24', '172.16.6.0/24', '172.16.7.0/24'] },
      outputs: { blocks: ['172.16.4.0/22'], exact: true },
    },
    {
      title: 'IPv6 prefixes',
      inputs: { entries: ['2001:db8::/33', '2001:db8:8000::/33', '2001:db9::1-2001:db9::ff'] },
      outputs: {
        blocks: [
          '2001:db8::/32',
          '2001:db9::1/128',
          '2001:db9::2/127',
          '2001:db9::4/126',
          '2001:db9::8/125',
          '2001:db9::10/124',
          '2001:db9::20/123',
          '2001:db9::40/122',
          '2001:db9::80/121',
        ],
        addresses: '79228162514264337593543950591',
      },
    },
  ],
  refusals: [
    { inputs: { entries: ['10.0.0.0/8', '2001:db8::/32'] }, message: 'separately' },
    { inputs: { entries: ['10.0.0.9-10.0.0.1'] }, message: 'ends before' },
  ],
});
