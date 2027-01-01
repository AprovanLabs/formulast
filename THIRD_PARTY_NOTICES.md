# Third-party notices

Formulast is released under the MIT license in `LICENSE`. The code below belongs to its authors and keeps its own license.

## Vendored packages

These packages are stored as tarballs in `vendor/`. Each tarball contains its license file.

| Package                  | Version                | Source                                 | License |
| ------------------------ | ---------------------- | -------------------------------------- | ------- |
| `@aprovan/patchwork`     | 0.4.0                  | https://github.com/AprovanLabs/aprovan | MIT     |
| `@aprovan/rules-sandbox` | 0.2.0                  | https://github.com/AprovanLabs/aprovan | MIT     |
| `@aprovan/docs`          | 0.1.0 (commit 0fd49f7) | https://github.com/AprovanLabs/aprovan | MIT     |

- `@aprovan/patchwork` includes a build of React, Copyright (c) Meta Platforms, Inc. and affiliates, under the MIT license.
- `@aprovan/docs` includes code from other projects. Their notices are in `dist/THIRD-PARTY-NOTICES.md` inside its tarball. Formulast uses this package only at build time.

## Adapted code

`scripts/run.mjs`, `scripts/vendor.mjs`, `vendor/vendor.test.ts`, and `vendor/README.md` are adapted from Zolvery (https://github.com/AprovanLabs/zolvery), Copyright (c) 2022 zolvery, under the MIT license.

## MIT license for the code above

```
MIT License

Copyright (c) 2026 Aprovan Labs
Copyright (c) 2022 zolvery

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Time zone data

`packages/kit/src/lib/zones-data.ts` is generated from the IANA Time Zone Database (https://www.iana.org/time-zones), which is in the public domain.

## Dependencies included in builds

`pnpm build` bundles open-source packages into `dist/`, including React, the Model Context Protocol SDK, Zod, quickjs-wasi, and the Bricolage Grotesque typeface. The build collects their licenses into `dist/BUNDLED_LICENSES.txt`.

quickjs-wasi includes QuickJS, Copyright (c) 2017-2021 Fabrice Bellard and Copyright (c) 2017-2021 Charlie Gordon, under the MIT license.
