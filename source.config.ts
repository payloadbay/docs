import { defineConfig } from 'fumadocs-mdx/config';
import { remarkCallouts } from './src/lib/remark-callouts.mjs';

export default defineConfig({
  mdxOptions: {
    remarkPlugins: (plugins) => [remarkCallouts, ...plugins],
  },
});
