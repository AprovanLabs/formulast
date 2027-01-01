# One image, swappable hosts

2027-01-01

## Decision

Every host runs the image from `deploy/Dockerfile`. The server knows nothing about any host. It can serve frames and the site on one port, told apart by hostname, when `FRAME_PORT` equals `PORT`. Vercel runs the image unchanged on its container runtime, with the settings kept in `deploy/vercel/`. A Vercel firewall rule limits MCP across instances.

## Why

Production starts on Vercel and may move to a shared container host. Reusing the image keeps one way to build and run the server, and leaves workers, WebAssembly, and the catalog on disk as they are. Vercel passes the `Host` header through and sets `X-Forwarded-For` itself, so settings are enough and no adapter is needed.

The firewall rule needs no database or secret and turns away excess traffic before it costs compute. Asking the firewall from inside the server would add a round trip to each call and put Vercel's code on the request path.

## Consequences

Moving hosts is a change of settings and DNS. Vercel's container runtime and services are in beta. The settings and the firewall rule live in the project, outside `vercel.json`, so `deploy/vercel/` records them and tests check them. The server accepts `/mcp` only in its plain spelling. Only `main` deploys automatically. The MCP server no longer advertises tool list changes, so no client holds an idle stream open.
