# Payload Bay documentation

Source of the documentation site at https://docs.payloadbay.dev, built with
[Fumadocs](https://fumadocs.dev) on Next.js static export and published to GitHub Pages.

The documentation itself lives in [`docs/`](https://github.com/payloadbay/payloadbay/tree/master/docs)
in the product repository and is written as plain Markdown next to the code.
This repository holds no content: `scripts/sync-docs.mjs` fetches it at build
time, takes each title and summary from the first H1 and paragraph, rewrites relative links to site routes,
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

`.github/workflows/pages.yml` builds and deploys on push to `master`, on manual
dispatch (Actions > Docs > Run workflow, optionally with another product ref) and
every 30 minutes. The product repository is public and the sync fetches it
anonymously, so the site needs no token, secret or dispatch from the product
repository. A merged change to `docs/` appears within about half an hour.
Scheduled runs always build `master` of the product repository.
See DOMAIN.md for DNS and the custom domain.

## Brand

`src/styles/brand.css`, `public/brand/` and the favicon are copied unchanged
from [payloadbay/brand at fd74f583b088dbd2986994951b142e12415af172](https://github.com/payloadbay/brand/tree/fd74f583b088dbd2986994951b142e12415af172).
Inter comes from `@fontsource-variable/inter` (OFL notice in `public/brand/INTER-LICENSE.txt`).

This source is AGPL-3.0-only; see LICENSE.

## Editing pages

Every page has an "Edit this page" link. For synced pages it opens the source
file in `payloadbay/payloadbay` (`docs/<path>` on `master`), which is the only
place their text lives. The few site-owned pages in `home/` link to this
repository. `bun run check` verifies every such link against the synced files.
