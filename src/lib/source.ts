import { llms, loader, type LoaderPlugin } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';
import { BookOpen, Braces, Cable, FolderGit2, Rocket, Server } from 'lucide-react';
import { createElement } from 'react';
import { docsRoute } from './shared';
import { openapi } from './openapi';
import config from '../../docs.config.json';

const docs = defineDocs({
  dir: 'content',
  docs: {
    // `source` is the path of the page inside the product repository docs/ folder.
    schema: pageSchema.extend({ source: z.string().optional(), descriptionInBody: z.boolean().optional() }),
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
  meta: {
    schema: metaSchema,
  },
});

// Icons named in the generated meta.json files (docs.config.json "icon").
const icons = { BookOpen, Braces, Cable, FolderGit2, Rocket, Server };

// The API reference folder holds the synced overview page and the generated operation pages.
// Its meta.json comes from the generated pages, so the root-folder (tab) settings from
// docs.config.json are applied here.
function apiReferenceFolder(): LoaderPlugin {
  const group = config.groups.find((entry) => 'rest' in entry && entry.rest);

  return {
    name: 'api-reference-folder',
    transformStorage({ storage }) {
      const file = storage.read(`${group?.slug}/meta.json`);
      if (!group || file?.format !== 'meta') return;

      const generated = (file.data.pages ?? []).filter((page) => page !== 'index');
      file.data = { ...file.data, title: group.title, description: group.description, icon: group.icon, root: true, pages: ['index', ...generated] };
    },
  };
}

// The entry page of the site (docs.config.json "entry") sits in its group's tab but is served at "/".
function entryPage(): LoaderPlugin {
  const group = config.groups.find((entry) => 'entry' in entry && entry.entry);

  return {
    name: 'entry-page',
    transformStorage({ storage }) {
      if (!group || !('entry' in group)) return;
      const file = storage.read(`${group.slug}/${group.entry}.mdx`);
      if (file?.format === 'page') file.slugs = [];
    },
  };
}

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    // One page per operation, grouped by tag, below /api-reference.
    openapi: await openapi.staticSource({ baseDir: 'api-reference', groupBy: 'tag', meta: true }),
  },
  {
    baseUrl: docsRoute,
    // method badges next to the operations in the sidebar
    plugins: [openapi.loaderPlugin(), apiReferenceFolder(), entryPage()],
    icon(name) {
      if (name && name in icons) return createElement(icons[name as keyof typeof icons]);
    },
  },
);

export const docsLlms = llms(source, {
  renderPage: async (page) => {
    if (page.type === 'openapi') {
      // Each API page describes its own operation: emit that operation, not the whole document.
      const document = page.data.getSchema().bundled;
      const operations = (page.data.getOpenAPIPageProps().operations ?? []).map(({ path, method }) => ({
        path,
        method: method.toUpperCase(),
        operation: document.paths?.[path]?.[method as 'get'],
      }));
      return `# ${page.data.title} (${page.url})

${page.data.description ?? ''}

${JSON.stringify(operations, null, 2)}`;
    }

    return `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`;
  },
  // link to the files under `/llms.mdx`
  renderUrl: (item) => (/^\/.*\.(md|txt)$/.test(item.url) ? `/llms.mdx${item.url}` : item.url),
});
