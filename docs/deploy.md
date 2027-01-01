# Deploying

`pnpm build` writes everything to `dist/`. Run it with Node 24 and `node dist/server.mjs`, or build the image:

```sh
docker build -f deploy/Dockerfile -t formulast .
```

Building the image runs `pnpm check`. The server keeps nothing on disk and needs no secrets. Every host runs this same image, and only its settings differ.

By default the server listens on two ports: one for the site and MCP, and one for frames. Set `FRAME_PORT` equal to `PORT` to serve both on one port. Requests for the hostname in `FRAME_ORIGIN` then reach only frames, and all others reach only the site.

| Setting            | Default                               | Meaning                                                            |
| ------------------ | ------------------------------------- | ------------------------------------------------------------------ |
| `HOST`             | `127.0.0.1` (`0.0.0.0` in the image)  | Address to bind                                                    |
| `PORT`             | `3800`                                | Site and MCP port                                                  |
| `FRAME_PORT`       | `PORT + 1`                            | Frame port. Equal to `PORT` to share one port.                     |
| `PUBLIC_ORIGIN`    | `http://127.0.0.1:PORT`               | Public origin of the site                                          |
| `FRAME_ORIGIN`     | `http://localhost:FRAME_PORT`         | Public origin of frames. Must differ from `PUBLIC_ORIGIN`.         |
| `EXTRA_ORIGINS`    | none                                  | Comma-separated further origins that may show frames               |
| `TRUST_PROXY`      | off                                   | `1` reads the client address from the last `X-Forwarded-For` entry |
| `RATE_PER_MINUTE`  | `120`                                 | Units of MCP work per client per minute                            |
| `TOTAL_PER_MINUTE` | `600`, or `RATE_PER_MINUTE` if higher | Units of MCP work per minute for all clients together              |
| `CDN_MAX_AGE`      | off                                   | Seconds a CDN may keep pages and catalog data                      |
| `CATALOG`          | `dist/catalog`                        | Folder of the built catalog to serve                               |

A separate registrable domain for frames gives the strongest isolation. Keep the response headers the server sends, especially `Content-Security-Policy`. Both ports answer `/health`.

## Check a deployment

```sh
node deploy/smoke.mjs https://www.example.com https://frames.example.net
```

This loads a page, a formula, its frame, and an embed, confirms frames stay off the site's origin, and calls MCP. `deploy/smoke.sh <image>` starts a local image both ways below and runs the same check. CI runs it on every change.

## Behind a proxy

Route one hostname to `PORT` and another to `FRAME_PORT`, and set both origins:

```sh
PUBLIC_ORIGIN=https://example.com FRAME_ORIGIN=https://frames.example.net TRUST_PROXY=1
```

Set `TRUST_PROXY=1` only when every request passes through a proxy that appends to `X-Forwarded-For`. One long-running process counts MCP work in memory.

## Caching

Pages, `/api/catalog`, and `/api/formulas/*` are the same for every visitor and change only with a release or new settings. By default browsers and caches ask the server each time. `CDN_MAX_AGE` lets a CDN in front keep them for that many seconds, while browsers still ask each time. `/mcp`, `/health`, and pages that don't exist are never kept.

Set a long time only when the CDN starts empty with every release, as Vercel's does. Otherwise use a few minutes, or clear the CDN after each release. A stale page can point at scripts the new release no longer has, and a stale catalog at an old frame origin. The CDN must keep each hostname's answers apart, which CDNs do by default.

## MCP budget

`/mcp` is public, so the server meters it. A unit is 25 ms of work or 16 KiB transferred, and [the MCP limits](mcp.md#limits) explain the rest. `RATE_PER_MINUTE` bounds one client and `TOTAL_PER_MINUTE` bounds all of them. When the total runs out, every client gets 429 until it refills, and the site keeps working. One client draws on the total no faster than its own rate and burst allow. Anything beyond that it owes alone.

Both counts live in the memory of one process. Each instance has its own, and a restart clears them. Where several instances run, also limit `/mcp` in front of them.

### On a container host

`deploy/compose.yml` runs one capped, read-only container on a Docker network it shares with a reverse proxy, and publishes no port. `deploy/formulast.caddy` is an example proxy for it.

```sh
tag=formulast:$(git rev-parse --short=12 HEAD)
docker build --platform linux/amd64 -f deploy/Dockerfile -t "$tag" .
docker save "$tag" | gzip | ssh host 'gunzip | sudo docker load'
```

On the host, in a folder with `compose.yml`:

```sh
echo "FORMULAST_IMAGE=formulast:<commit>" > .env
cp formulast.env.example formulast.env    # then set both origins
docker network create formulast           # once, unless the host provides it
docker compose up -d --wait
```

Attach the proxy to the same network. It forwards the site to `formulast:3800` and frames to `formulast:3801`. The container is capped at 384 MB and, by default, half a CPU. `FORMULAST_CPUS` and `FORMULAST_NETWORK` in `.env` change the CPU cap and the network.

## On Vercel

`vercel.json` builds `deploy/Dockerfile` and runs it unchanged. The build runs `pnpm check`, so a commit that fails lint, types, unit tests, or formula checks is never released. Vercel sends every hostname to one port, passes the `Host` header through, and sets `X-Forwarded-For` itself. The settings and the firewall rule are kept in `deploy/vercel/`.

1. Import the repository as a Vercel project with `main` as its production branch.
2. Add two domains to the project, one for the site and one for frames. A second `*.vercel.app` domain works for frames and is a separate site.
3. Set these environment variables for Production: `PORT=3800`, `FRAME_PORT=3800`, `TRUST_PROXY=1`, `RATE_PER_MINUTE=60`, `TOTAL_PER_MINUTE=120`, and `CDN_MAX_AGE=86400` from `deploy/vercel/settings.env`, then `PUBLIC_ORIGIN`, `FRAME_ORIGIN`, and optionally `EXTRA_ORIGINS`. Vercel sends traffic to port 80 unless `PORT` is set in the project.
4. Add the firewall rule in `deploy/vercel/firewall.json`, with `PATCH /v1/security/firewall/config` or in the dashboard: path equals `/mcp` and method is not `OPTIONS`, 300 requests per 600 seconds per IP, fixed window, answer 429.
5. To hold releases for the browser tests too, require the GitHub check `Lint, types, tests, and build` under Deployment Checks in the project's settings. `vercel.json` has no setting for this.
6. Deploy and run `deploy/smoke.mjs`.

Every push to `main` deploys. Other branches don't, because a preview has no frame origin of its own and each build takes several minutes.

Vercel runs several instances and stops idle ones. The firewall rule counts each client's requests across all of them in each region, and turns away the excess before it costs anything. The firewall's 429 has a body of its own and neither `Retry-After` nor CORS headers. The server accepts `/mcp` only in that exact spelling, so no other path slips past the rule.

Inside each instance, the server charges by cost and holds all clients to `TOTAL_PER_MINUTE`. At 120 units a minute that is at most about 3 seconds of work or 2 MB a minute per instance. More instances allow more, and nothing here keeps a monthly total. On a plan with a fixed allowance, watch usage, or lower both rates and the firewall limit together.

Changed settings take effect with the next deployment.

## Switch hosts

Nothing is stored, so moving needs no migration. Both hosts can run side by side while you move.

### From Vercel to a container host

1. Choose a frame hostname you control. A `*.vercel.app` name can't leave Vercel. Frames are loaded only by the site, so changing theirs breaks no links or embeds.
2. Start the container with the same `PUBLIC_ORIGIN` and the new `FRAME_ORIGIN`. Leave out `CDN_MAX_AGE` unless a CDN sits in front of the new host. To test before DNS moves, add a temporary hostname to `EXTRA_ORIGINS`.
3. Point the site's DNS at the new host and run `deploy/smoke.mjs`.
4. Stop automatic deploys to Vercel: disconnect the repository in the project's Git settings. To drop Vercel for good, delete `vercel.json`, `deploy/vercel/`, and the settings it supplies to `deploy/smoke.sh`.

### From a container host to Vercel

1. Set up the project as above, with the site's final origin in `PUBLIC_ORIGIN` and a `*.vercel.app` domain in `EXTRA_ORIGINS`.
2. Check the deployment on that domain.
3. Add the site's domain to the project and point DNS at Vercel. The same deployment serves both.
4. Stop the old container once traffic has moved.

### Another host

Most hosts need only the settings above. If a host routes one port to the container, set `FRAME_PORT` equal to `PORT` and make sure its proxy passes the `Host` header through. If several instances run, limit `/mcp` in front of them. When a host needs more than the settings offer, add a general setting to `apps/server/src/config.ts` and keep the host's own files in a folder beside `deploy/vercel/`.
