# Deploying

`pnpm build` writes everything to `dist/`. Run it with Node 24 and `node dist/server.mjs`, or build the image:

```sh
docker build -f deploy/Dockerfile -t formulast .
```

The server keeps nothing on disk and needs no secrets. It listens on two ports: one for the site and MCP, and one for frames.

| Setting           | Default                              | Meaning                                                            |
| ----------------- | ------------------------------------ | ------------------------------------------------------------------ |
| `HOST`            | `127.0.0.1` (`0.0.0.0` in the image) | Address to bind                                                    |
| `PORT`            | `3800`                               | Site and MCP port                                                  |
| `FRAME_PORT`      | `PORT + 1`                           | Frame port                                                         |
| `PUBLIC_ORIGIN`   | `http://127.0.0.1:PORT`              | Public origin of the site                                          |
| `FRAME_ORIGIN`    | `http://localhost:FRAME_PORT`        | Public origin of frames. Must differ from `PUBLIC_ORIGIN`.         |
| `EXTRA_ORIGINS`   | none                                 | Comma-separated further origins that may show frames               |
| `TRUST_PROXY`     | off                                  | `1` reads the client address from the last `X-Forwarded-For` entry |
| `RATE_PER_MINUTE` | `120`                                | MCP requests per client per minute                                 |
| `CATALOG`         | `dist/catalog`                       | Folder of the built catalog to serve                               |

## Behind a proxy

Route one hostname to `PORT` and another to `FRAME_PORT`, and set both origins:

```sh
PUBLIC_ORIGIN=https://example.com FRAME_ORIGIN=https://frames.example.net TRUST_PROXY=1
```

A separate registrable domain for frames gives the strongest isolation. Keep the response headers the server sends, especially `Content-Security-Policy`. Both ports answer `/health`.

Set `TRUST_PROXY=1` only when every request passes through a proxy that appends to `X-Forwarded-For`.
