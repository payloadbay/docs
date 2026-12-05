# Payload Bay documentation

Source of the documentation site at https://docs.payloadbay.dev, built with
[Fumadocs](https://fumadocs.dev) on Next.js static export and published to GitHub Pages.

The documentation itself lives in [`docs/`](https://github.com/payloadbay/payloadbay/tree/master/docs)
in the product repository and is written as plain Markdown next to the code.
This repository holds no content: `scripts/sync-docs.mjs` fetches it at build
time, takes each title from the first H1, rewrites relative links to site routes,
drops internal notes (dated reviews, audits, plans, specs) and generates the
navigation from `docs.config.json`.

## Develop

Bun 1.3.14:

```sh
bun install --frozen-lockfile
bun run dev      # sync from master, then start the dev server
bun run build    # sync, then static export to out/
bun run check    # internal links, anchors, dash and emoji check on out/
bun run test     # sync script unit tests
```

Environment variables for the sync step:

| Variable | Purpose |
| --- | --- |
| `DOCS_SOURCE_DIR` | Use a local payloadbay checkout (or its `docs/` folder) instead of fetching |
| `DOCS_REF` | Branch, tag or commit of payloadbay/payloadbay to fetch (default `master`) |
| `DOCS_SOURCE_REPO` | Override the source repository (`owner/name`) |

## Deployment

`.github/workflows/pages.yml` builds and deploys on push to `master`, on
`repository_dispatch` of type `docs-updated`, on manual dispatch and hourly as a
fallback. For the product repository to trigger it, add a workflow that runs on
pushes to `docs/**` on `master` and calls
`POST /repos/payloadbay/docs/dispatches` with `{"event_type":"docs-updated"}`,
authenticated by a fine-grained token (secret `DOCS_DISPATCH_TOKEN`) limited to
the `payloadbay/docs` repository with the Contents: write permission.
See DOMAIN.md for DNS and the custom domain.

## Brand

`src/styles/brand.css`, `public/brand/` and the favicon are copied unchanged
from [payloadbay/brand at fd74f583b088dbd2986994951b142e12415af172](https://github.com/payloadbay/brand/tree/fd74f583b088dbd2986994951b142e12415af172).
Inter comes from `@fontsource-variable/inter` (OFL notice in `public/brand/INTER-LICENSE.txt`).

This source is AGPL-3.0-only; see LICENSE.
