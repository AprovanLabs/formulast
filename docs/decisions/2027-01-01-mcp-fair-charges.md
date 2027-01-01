# Fair charges and bounded validation for MCP

2027-01-01

This amends [a cost-based budget for public MCP](2027-01-01-mcp-budget.md).

## Decision

A request is charged for its own work: the time its calculations ran on a worker and the time spent handling it. The pool keeps one queue and gives each worker a single call at a time, which makes that time measurable.

Each client runs up to 4 requests at once. Further requests wait in a bounded queue and are admitted against the budget when their turn comes.

One request costs at most 120 units. The shared budget takes from each client no more than that client's rate and burst, and the client alone owes the rest.

Every JSON Schema goes through one validator that stops at the first problem. Error messages are capped, the part of a message outside tool arguments has its own size and depth limits, and inputs kept outside a run must have a fitting outline and size.

## Why

Elapsed time included waiting behind other requests, so the same calls cost several times more when sent together. Since most of the cost is known only afterwards, a whole burst could also be admitted before any of it was charged. Queueing lets ordinary parallel use through and checks each request against what the earlier ones spent.

The costliest analysis measured was about 100 units, so the cap leaves legitimate calls alone. Limiting each client's draw on the shared budget keeps one client's overruns from delaying everyone else, while steady use is still counted in full.

One clear problem is enough to correct a request, and its cost doesn't depend on the size of the input.

## Consequences

Work beyond a client's allowance isn't counted against the shared budget, so the total can run slightly over. Clients that share an address share the 4 turns. The validator reads draft-07 keywords and refuses to start on one it doesn't know.
