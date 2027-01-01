# A cost-based budget for public MCP

2027-01-01

This amends [one image, swappable hosts](2027-01-01-swappable-hosts.md) on how MCP is limited.

## Decision

`/mcp` takes one message per request and refuses JSON-RPC batches. Each request is charged in units of 25 ms or 16 KiB, whichever costs more, with a floor of 1 and of 5 for `what_if`. The server takes the floor up front and charges the rest afterwards, into debt if need be. One bucket limits each client and another limits all clients together, both in the process's memory. Answers are read whole and compressed.

On Vercel the firewall rule stays a per-IP limit, now 300 requests in 10 minutes, and `deploy/vercel/settings.env` sets lower rates. Building the image runs `pnpm check`.

## Why

Counting requests treated a 100-row analysis like a ping. Measured time and size cover every tool, including ones added later, without a price list. MCP dropped batching in 2025, and `what_if` replaces it.

The free plan allows one firewall rate limit with a window of at most 10 minutes. Requests it turns away are free, while requests the server turns away still count as invocations. Keeping that rule per IP at the edge stops one client from using up invocations. Asking the firewall from inside the server would share a total across instances, but would give up that protection, add host-specific code, and still remember only 10 minutes.

Vercel's Deployment Checks can be set only in the project. Running `pnpm check` in the image build gates every host on lint, types, and unit tests at little cost.

## Consequences

The shared budget is per instance and resets on restart, so it slows heavy use and doesn't guarantee a monthly total. Enough clients can use it up for everyone. Browser tests gate a release only when a Deployment Check requires them. Buffering answers relies on no MCP stream staying open.
