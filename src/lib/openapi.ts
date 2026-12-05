import { createOpenAPI } from 'fumadocs-openapi/server';

// The document is written by scripts/sync-docs.mjs (see README). It is read at build time only.
export const openapi = createOpenAPI({
  input: { 'payload-bay': './src/generated/openapi.json' },
  // each page loads the document once from /api/openapi/payload-bay
  includeDocument: false,
});
