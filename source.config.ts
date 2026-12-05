import { defineConfig } from 'fumadocs-mdx/config';
import { remarkAdmonition } from 'fumadocs-core/mdx-plugins/remark-admonition';
import { remarkMdxMermaid } from 'fumadocs-core/mdx-plugins/remark-mdx-mermaid';
import { remarkSteps } from 'fumadocs-core/mdx-plugins/remark-steps';
import { remarkCallouts } from './src/lib/remark-callouts.mjs';
import { remarkConfigTables } from './src/lib/remark-config-tables.mjs';

// The pages synced from the product repository are plain Markdown. These plugins turn its
// conventions into Fumadocs components at build time, so the source files need no MDX:
//   remarkCallouts       > [!NOTE] alerts and "> **Status: ...**" quotes become <Callout>
//   remarkAdmonition     :::warn directives become <Callout>
//   remarkSteps          "## 1. Title" headings become <Steps>
//   remarkConfigTables   tables of settings or variables become <TypeTable>
//   remarkMdxMermaid     ```mermaid blocks become <Mermaid>
// remarkImage, remarkInclude and remarkNpm are part of the Fumadocs MDX defaults.
export default defineConfig({
  mdxOptions: {
    remarkPlugins: (plugins) => [remarkCallouts, remarkConfigTables, remarkAdmonition, remarkSteps, remarkMdxMermaid, ...plugins],
  },
});
