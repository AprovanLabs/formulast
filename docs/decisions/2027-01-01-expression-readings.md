# Reading temperatures, turns, and units in context

2027-01-01

## Decision

The unit evaluator in `formulast/lib/expr` reads ambiguous values from their context.

- A temperature compared or combined with a temperature difference counts as a difference.
- Kelvin beside °C or °F is a difference. Kelvin minus kelvin stays a temperature in kelvin. A °C or °F value converted to kelvin stays an absolute temperature.
- The bridge between cycles and angles follows the power of the unit and survives arithmetic. The reciprocal of a speed in rpm is the period of one turn, and a plain rate converted to rpm counts cycles. A frequency multiplied by a written `2*pi` is an angular frequency.
- A tight fraction before a unit is read as a division when only that fits the target unit. A dotted unit after a divisor multiplies when it measures the same thing as the divisor.

## Why

Each case has one reading that people usually mean, and the literal reading gave results that looked plausible and were wrong.

## Consequences

- `spinFactor` takes an optional power from `spinPower`. Without it, the result is unchanged.
- `Quantity` may carry `spinPower` and `absolute`.
- These readings live in the evaluator. Code that evaluates the syntax tree itself has to apply them too.
