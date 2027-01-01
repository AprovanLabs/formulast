import { check, defineFormula, f, refuse } from 'formulast';
import { num, pct, up } from '../_shared/common';

const LIMIT = 20000;

export default defineFormula({
  title: 'Erlang C staffing',
  summary:
    'Finds how many agents a call or support queue needs to answer a target share of contacts within a set time.',
  about:
    'Use the volume and average handling time for one interval, such as the busiest half hour. Handling time includes talk, hold, and after-call work. The result is the fewest agents that meet the service level without exceeding the occupancy cap, then grossed up for shrinkage: breaks, training, meetings, and absence. Erlang C assumes contacts arrive at random, wait as long as it takes, and are handled one at a time by interchangeable agents. Because real callers hang up, it tends to overstaff. It doesn’t suit email or agents juggling several chats.',
  tags: [
    'erlang c',
    'call center staffing',
    'service level',
    'agents needed',
    'shrinkage',
    'average speed of answer',
    'workforce management',
    'staffing',
    'how many agents do i need',
  ],
  equation:
    'A = contacts × handling time ÷ interval\nB(n) = A·B(n−1) ÷ (n + A·B(n−1))\nP(wait) = n·B ÷ (n − A(1 − B))\nservice level = 1 − P(wait) × e^(−(n − A) t ÷ handling time)\naverage wait = P(wait) × handling time ÷ (n − A)\nscheduled = ceil(n ÷ (1 − shrinkage))',
  sources: [
    {
      title:
        'A. K. Erlang, Solution of some Problems in the Theory of Probabilities of Significance in Automatic Telephone Exchanges (1917)',
    },
    {
      title: 'Call Centre Helper, Erlang C formula example',
      url: 'https://www.callcentrehelper.com/erlang-c-formula-example-121281.htm',
    },
  ],
  chart: {
    type: 'line',
    table: 'options',
    x: 'agents',
    y: ['level'],
    title: 'Service level by agents',
  },
  inputs: {
    contacts: f.number({ label: 'Contacts in the interval', min: 1, max: 100000 }),
    interval: f.number({ label: 'Interval length', unit: 'min', min: 5, max: 1440, default: 30 }),
    aht: f.number({ label: 'Average handling time', unit: 's', min: 10, max: 7200 }),
    target: f.percent({ label: 'Target service level', min: 1, max: 99.9, default: 80 }),
    within: f.number({ label: 'Answered within', unit: 's', min: 0, max: 3600, default: 20 }),
    shrinkage: f.percent({
      label: 'Shrinkage',
      help: 'Share of paid time agents aren’t available for contacts.',
      min: 0,
      max: 90,
      default: 30,
    }),
    maxOcc: f.percent({ label: 'Maximum occupancy', min: 50, max: 100, default: 85 }),
  },
  outputs: {
    scheduled: f.integer({ label: 'Agents to schedule' }),
    agents: f.integer({ label: 'Agents on the queue' }),
    level: pct('Service level'),
    wait: pct('Chance of waiting'),
    asa: num('Average speed of answer', 1, 's'),
    occupancy: pct('Occupancy'),
    traffic: num('Traffic intensity', 2, 'erlangs'),
    options: f.table({
      label: 'Nearby staffing levels',
      columns: {
        agents: f.integer({ label: 'Agents' }),
        level: pct('Service level'),
        wait: pct('Chance of waiting'),
        asa: num('Average wait', 1, 's'),
        occupancy: pct('Occupancy'),
      },
    }),
  },
  compute: ({ contacts, interval, aht, target, within, shrinkage, maxOcc }) => {
    const a = (contacts * aht) / (interval * 60);
    check(
      a <= 5000,
      'That is more than 5,000 erlangs of traffic. Split the queue into smaller groups.',
      'contacts',
    );
    let b = 1;
    let n = 0;
    const next = () => {
      n++;
      b = (a * b) / (n + a * b);
      const wait = (n * b) / (n - a * (1 - b));
      return {
        agents: n,
        level: (1 - wait * Math.exp((-(n - a) * within) / aht)) * 100,
        wait: wait * 100,
        asa: (wait * aht) / (n - a),
        occupancy: (a / n) * 100,
      };
    };
    while (n + 1 <= a) next();
    const seen = [];
    let pick = next();
    seen.push(pick);
    while (pick.level < target - 1e-9 || pick.occupancy > maxOcc + 1e-9) {
      if (n >= LIMIT) refuse('No staffing level within range meets these targets.');
      pick = next();
      seen.push(pick);
    }
    const options = seen.slice(-6);
    for (let i = 0; i < 5; i++) options.push(next());
    return {
      scheduled: up(pick.agents / (1 - shrinkage / 100)),
      agents: pick.agents,
      level: pick.level,
      wait: pick.wait,
      asa: pick.asa,
      occupancy: pick.occupancy,
      traffic: a,
      options,
    };
  },
  examples: [
    {
      title: '100 calls in half an hour',
      inputs: { contacts: 100, aht: 180 },
      outputs: {
        scheduled: 20,
        agents: 14,
        level: 88.835002,
        wait: 17.413193,
        asa: 7.835937,
        occupancy: 71.428571,
        traffic: 10,
      },
    },
    {
      title: '90% in 30 seconds, no shrinkage',
      inputs: {
        contacts: 200,
        interval: 60,
        aht: 300,
        target: 90,
        within: 30,
        shrinkage: 0,
        maxOcc: 100,
      },
      outputs: { scheduled: 22, agents: 22, level: 90.917039, asa: 8.709108 },
    },
    {
      title: 'Large center held by the occupancy cap',
      inputs: { contacts: 2500, interval: 60, aht: 360, shrinkage: 25, maxOcc: 90 },
      outputs: { scheduled: 371, agents: 278, level: 98.905869, occupancy: 89.928058 },
    },
  ],
  refusals: [{ inputs: { contacts: 100000, aht: 3600 }, message: '5,000 erlangs' }],
});
