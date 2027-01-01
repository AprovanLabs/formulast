# CDN caching by setting

2027-01-01

## Decision

`CDN_MAX_AGE` makes the server send `public, max-age=0, s-maxage=N` on known pages, `/api/catalog`, and unversioned `/api/formulas/*`. It is off by default. Vercel sets one day. Former formula addresses live in `MOVED` in `runtime/curation.ts`, and the server redirects them with 308.

## Why

These answers are the same for everyone and fixed for the life of a process. Vercel's CDN keys its cache by hostname and deployment, so a long time is safe there and keeps repeat traffic off the container. A CDN in front of an ordinary container host would go on serving the old release, so the operator chooses. `s-maxage` is standard and needs no host-specific header.

Redirects belong in the server so that every host has them.

## Consequences

Browsers still revalidate on every visit. A request with a new query string misses the cache and reaches the server. On a local origin, where the answer depends on the hostname, the setting has no effect.
