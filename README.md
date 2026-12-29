# Payload Bay documentation

Source of the documentation site at https://docs.payloadbay.dev, built with
[Fumadocs](https://fumadocs.dev) on Next.js static export and published to GitHub Pages.

The documentation itself lives in [`docs/`](https://github.com/payloadbay/payloadbay/tree/master/docs)
in the product repository and is written as plain Markdown next to the code.
This repository holds no content: `scripts/sync-docs.mjs` fetches it at build
time, takes each title and summary from the first H1 and paragraph, rewrites relative links to site routes,
drops internal notes (dated reviews, audits, plans, specs) and generates the
navigation from `docs.config.json`. The API reference is generated from the
OpenAPI document (see below).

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
| `PAYLOADBAY_OPENAPI_URL` | Fetch the OpenAPI document from this URL instead of generating it (see below) |

## Theme and layout

The site uses the stock Fumadocs `neutral` preset and the built-in Docs
layout (the one fumadocs.dev uses). The site has no separate landing page: `/` is the
Introduction page (`home/introduction.mdx`), the first page of the group whose
`entry` names it in `docs.config.json`. `src/app/global.css` overrides one thing: the primary colour, set to the
Payload Bay blue. Do not override other `--color-fd-*` variables, font sizes or
link styles; change the preset or layout instead.

## Navigation

Each group in `docs.config.json` becomes a root folder, which Fumadocs shows as a
sidebar tab (`icon` is a Lucide icon name from `src/lib/source.ts`). One source file
can feed several pages: an entry with `sections` (H2 headings) and/or `preamble`
takes only those parts, and anchors in other pages follow to the page that holds
the heading. A listed section that no longer exists in the product repository is left
out with a warning on the workflow run, and the rest of the site is still published;
update `docs.config.json` when that happens. Links to a section that no page takes go
to the file on GitHub. `docs/api.md` is split this way into the API overview and
several guides.
An entry with `append` adds an authored snippet from `home/snippets/` to the page.

## API reference

The OpenAPI 3.1 document is not a file in the product repository: the app generates
it from `packages/contracts/src/openapi.ts`, the code that serves `/api/openapi.json`.
`scripts/sync-docs.mjs` fetches `packages/contracts` together with `docs/` at the
same ref, copies it into `.openapi-src/` and runs `scripts/emit-openapi.ts` with Bun
to write `src/generated/openapi.json` (not committed). The document contains the public
contract only, so the build needs no credentials. Set `PAYLOADBAY_OPENAPI_URL` to use a
published document instead. `fumadocs-openapi` then generates one page per operation,
with the playground, below `/api-reference`. The playground sends requests from the
reader's browser to the instance URL the reader enters; there is no proxy.

## Markdown to components

The synced pages are plain Markdown and stay that way. Remark plugins in
`source.config.ts` apply Fumadocs components at build time:

| Source Markdown | Result |
| --- | --- |
| `> [!NOTE]` alerts, `> **Status: ...**` quotes, `:::warn` directives | `Callout` |
| `## 1. Title` headings | `Steps` |
| Tables headed Variable or Label that have a Default or Stored as column | `TypeTable` |
| `mermaid` code blocks | `Mermaid` |
| Images | zoomable `Image` |

Authored pages (`home/`) are MDX and may use any component registered in
`src/components/mdx.tsx`: Cards, Tabs (with `persist`), Accordions, Files, Banner,
Steps, TypeTable, Mermaid. Validate Links and Last Modified Time are not used:
`bun run check` already validates every link and anchor in the built HTML, and the
fetch is a single shallow clone, so there is no per-file git history to read.

## Deployment

`.github/workflows/pages.yml` builds and deploys on push to `master`, on manual
dispatch (Actions > Docs > Run workflow, optionally with another product ref) and
every 30 minutes. The product repository is public and the sync fetches it
anonymously, so the site needs no token, secret or dispatch from the product
repository. A merged change to `docs/` appears within about half an hour.
Scheduled runs always build `master` of the product repository.
See DOMAIN.md for DNS and the custom domain.

## Brand

`public/brand/` and the favicon are copied unchanged
from [payloadbay/brand at fd74f583b088dbd2986994951b142e12415af172](https://github.com/payloadbay/brand/tree/fd74f583b088dbd2986994951b142e12415af172).
The primary colour in `src/app/global.css` is the accent of that brand theme.

This source is AGPL-3.0-only; see LICENSE.

## Editing pages

Every page has an "Edit this page" link. For synced pages it opens the source
file in `payloadbay/payloadbay` (`docs/<path>` on `master`), which is the only
place their text lives. The few site-owned pages in `home/` link to this
repository. `bun run check` verifies every such link against the synced files.
