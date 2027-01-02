<p align="center">
  <a href="https://payloadbay.dev">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/payloadbay/brand/master/dist/logo/payloadbay-logo-dark-transparent.svg">
      <img src="https://raw.githubusercontent.com/payloadbay/brand/master/dist/logo/payloadbay-logo-transparent.svg" alt="Payload Bay" width="420">
    </picture>
  </a>
</p>

<p align="center">
  <strong>The source of docs.payloadbay.dev</strong>
</p>

<p align="center">
  <a href="https://github.com/payloadbay/docs/actions/workflows/pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/payloadbay/docs/pages.yml?branch=master&style=flat-square&label=site&labelColor=09182B" alt="Documentation site on master"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-156FDE?style=flat-square&labelColor=09182B" alt="License: AGPL-3.0"></a>
</p>

<p align="center">
  <a href="https://docs.payloadbay.dev"><strong>Read the documentation</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/payloadbay/payloadbay/tree/master/docs"><strong>Edit a page</strong></a>
  &nbsp;·&nbsp;
  <a href="https://payloadbay.dev"><strong>Website</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/orgs/payloadbay/discussions"><strong>Discussions</strong></a>
  &nbsp;·&nbsp;
  <a href="https://donate.payloadbay.dev"><strong>Donate</strong></a>
</p>

# Payload Bay documentation site

[Payload Bay](https://github.com/payloadbay/payloadbay) is an open-source webhook gateway: it receives webhooks, stores them and delivers them to your app, even if the app is offline or has no public address.

This repository builds the documentation site with [Fumadocs](https://fumadocs.dev) and Next.js and publishes it to GitHub Pages. The text itself is not here: it lives in [`docs/`](https://github.com/payloadbay/payloadbay/tree/master/docs) of the product repository, as plain Markdown next to the code.

## Edit a page

Choose **Edit this page** on the site. It opens the file in `payloadbay/payloadbay`, the only place its text lives. A merged change appears on the site within about half an hour.

A few pages, such as the introduction, belong to the site and are in [`home/`](home). Their edit link leads to this repository.

## Develop

You need Bun 1.3.14.

```sh
bun install --frozen-lockfile
bun run dev      # sync from master, then start the dev server
bun run build    # sync, then static export to out/
bun run check    # internal links, anchors, edit links, dash and emoji check on out/
bun run test     # sync script unit tests
```

Environment variables for the sync step:

| Variable | Purpose |
| --- | --- |
| `DOCS_SOURCE_DIR` | Use a local payloadbay checkout (or its `docs/` folder) instead of fetching |
| `DOCS_REF` | Branch, tag or commit of payloadbay/payloadbay to fetch (default `master`) |
| `DOCS_SOURCE_REPO` | Override the source repository (`owner/name`) |
| `PAYLOADBAY_OPENAPI_URL` | Fetch the OpenAPI document from this URL instead of generating it (see below) |

## How the sync works

`scripts/sync-docs.mjs` fetches the Markdown at build time. It takes each title and summary from the first H1 and paragraph, rewrites relative links to site routes, drops internal notes (dated reviews, audits, plans, specs) and generates the navigation from `docs.config.json`.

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

## Theme and layout

The site uses the stock Fumadocs `neutral` preset and the built-in Docs
layout (the one fumadocs.dev uses). The site has no separate landing page: `/` is the
Introduction page (`home/introduction.mdx`), the first page of the group whose
`entry` names it in `docs.config.json`. `src/app/global.css` overrides one thing: the primary colour, set to the
Payload Bay blue. Do not override other `--color-fd-*` variables, font sizes or
link styles; change the preset or layout instead.

## Deployment

`.github/workflows/pages.yml` builds and deploys on push to `master`, on manual
dispatch (Actions > Docs > Run workflow, optionally with another product ref) and
every 30 minutes. The product repository is public and the sync fetches it
anonymously, so the site needs no token, secret or dispatch from the product
repository. A merged change to `docs/` appears within about half an hour.
Scheduled runs always build `master` of the product repository.
See [`DOMAIN.md`](DOMAIN.md) for DNS and the custom domain.

## Brand

`public/brand/` and the favicon are copied unchanged
from [payloadbay/brand at fd74f583b088dbd2986994951b142e12415af172](https://github.com/payloadbay/brand/tree/fd74f583b088dbd2986994951b142e12415af172).
The primary colour in `src/app/global.css` is the accent of that brand theme.

## Contributing

Read the [contribution guidelines](https://github.com/payloadbay/.github/blob/master/CONTRIBUTING.md) before you start something larger, and [report security problems privately](https://github.com/payloadbay/.github/security/policy).

## License

The source of this site is licensed under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`).
