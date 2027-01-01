import { defineFormula, f } from 'formulast';
import { ADVICE, num, pct } from '../_shared/fields';

export default defineFormula({
  title: 'CAPM expected return',
  summary: 'Estimates the return investors should require from an asset given its market risk.',
  about:
    'The capital asset pricing model (CAPM) sets an asset’s expected return at the risk-free rate plus a premium scaled by beta. It is the standard way to estimate the cost of equity. An optional extra premium can cover size or country risk. If you supply your own forecast return, the gap between the two is the expected alpha. The model treats market risk as the only priced risk, and both beta and the market premium are uncertain estimates.',
  tags: [
    'capm',
    'capital asset pricing model',
    'cost of equity',
    'expected return',
    'required return',
    'beta',
    'equity risk premium',
    'security market line',
    'what return should i expect',
  ],
  equation: 'E(R) = Rf + β × (Rm − Rf) + extra premium\nalpha = forecast return − E(R)',
  sources: [
    {
      title:
        'William F. Sharpe, “Capital Asset Prices: A Theory of Market Equilibrium under Conditions of Risk” (1964)',
      url: 'https://doi.org/10.1111/j.1540-6261.1964.tb02865.x',
    },
  ],
  caution: ADVICE,
  inputs: {
    riskFree: f.percent({ label: 'Risk-free rate', min: -5, max: 50, step: 0.25 }),
    beta: f.number({ label: 'Beta', min: -5, max: 10, step: 0.1 }),
    market: f.percent({
      label: 'Expected market return',
      min: -20,
      max: 100,
      step: 0.25,
      help: 'The total return, not the premium over the risk-free rate.',
    }),
    forecast: f.optional(f.percent({ label: 'Your forecast return', min: -100, max: 500 })),
    premium: f.percent({
      label: 'Extra premium',
      min: -20,
      max: 50,
      default: 0,
      advanced: true,
      help: 'For size, country, or company-specific risk.',
    }),
  },
  outputs: {
    expected: pct('Expected return'),
    marketPremium: pct('Market risk premium'),
    assetPremium: pct('Asset risk premium'),
    alpha: f.optional(pct('Expected alpha')),
    line: f.table({
      label: 'Security market line',
      columns: { b: num('Beta', 2), required: pct('Required return') },
    }),
  },
  chart: { type: 'line', table: 'line', x: 'b', y: ['required'], title: 'Security market line' },
  compute: ({ riskFree, beta, market, forecast, premium }) => {
    const mrp = market - riskFree;
    const at = (b: number) => riskFree + b * mrp + premium;
    const expected = at(beta);
    const lo = Math.min(0, Math.floor(beta * 4) / 4);
    const hi = Math.max(2.5, Math.ceil(beta * 4) / 4);
    const line = [];
    for (let b = lo; b <= hi; b += 0.25) line.push({ b, required: at(b) });
    return {
      expected,
      marketPremium: mrp,
      assetPremium: beta * mrp,
      alpha: forecast === null ? null : forecast - expected,
      line,
    };
  },
  examples: [
    {
      title: 'Above-average risk',
      inputs: { riskFree: 4, beta: 1.2, market: 9, forecast: 11 },
      outputs: { expected: 10, marketPremium: 5, assetPremium: 6, alpha: 1 },
    },
    {
      title: 'Defensive stock with premium',
      inputs: { riskFree: 3, beta: 0.6, market: 8, premium: 1.5, forecast: null },
      outputs: { expected: 7.5, alpha: null },
    },
  ],
});
