# Docs site guidance

This repository builds the Payload Bay documentation site (docs.payloadbay.dev)
with Fumadocs on Next.js static export. It contains no documentation content.
Pages are fetched anonymously (no token) from `docs/` in payloadbay/payloadbay by `scripts/sync-docs.mjs`
and written to `content/`, which is gitignored. Fix wording in the product
repository, not here.

- Edit `docs.config.json` to change groups, page order, titles, slugs or the
  exclusion list. Unmapped pages appear in a fallback group with a warning.
- `home/` holds the authored pages (the Introduction served at `/`, contributing,
  snippets). There is no marketing landing page; payloadbay.dev is the website. Keep them
  short and accurate; only link to pages that exist.
- Use Fumadocs components and its theme. Do not recreate sidebar, search, code
  blocks, callouts, TOC or navigation. The theme is the stock `neutral` preset with
  one override, the brand blue as `--color-fd-primary`; do not add other colours,
  font sizes or link styles. See the README sections on theme, navigation, the API
  reference and Markdown to components.
- The OpenAPI document is generated from the product repository's contract code at
  build time; never commit a copy and never put tokens in the build.
- No em dashes, en dashes or emoji in site-owned copy; `bun run check` enforces it.
- Do not change DNS or the Pages custom domain; follow DOMAIN.md.

Validate with `bun run test`, `bun run build` and `bun run check`. Set
`DOCS_SOURCE_DIR` to a local payloadbay checkout to preview unpublished docs.
