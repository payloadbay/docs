# Docs site guidance

This repository builds the Payload Bay documentation site (docs.payloadbay.dev)
with Fumadocs on Next.js static export. It contains no documentation content.
Pages are fetched anonymously (no token) from `docs/` in payloadbay/payloadbay by `scripts/sync-docs.mjs`
and written to `content/`, which is gitignored. Fix wording in the product
repository, not here.

- Edit `docs.config.json` to change groups, page order, titles, slugs or the
  exclusion list. Unmapped pages appear in a fallback group with a warning.
- `home/index.mdx` is the only authored page. Keep it short and accurate; only
  link to pages that exist.
- Use Fumadocs components and its theme variables. Do not recreate sidebar,
  search, code blocks, callouts, TOC or navigation. Colors come from the
  canonical brand theme (`src/styles/brand.css`, copied unchanged from
  payloadbay/brand); do not invent colors or logo variants.
- No em dashes, en dashes or emoji in site-owned copy; `bun run check` enforces it.
- Do not change DNS or the Pages custom domain; follow DOMAIN.md.

Validate with `bun run test`, `bun run build` and `bun run check`. Set
`DOCS_SOURCE_DIR` to a local payloadbay checkout to preview unpublished docs.
