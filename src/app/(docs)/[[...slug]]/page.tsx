import { source } from '@/lib/source';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  EditOnGitHub,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/docs/page';
import { Pencil } from 'lucide-react';
import { notFound } from 'next/navigation';
import path from 'node:path';
import { getMDXComponents } from '@/components/mdx';
import type { Metadata } from 'next';
import { docsRepo, productRepo, defaultBranch, openapiSource } from '@/lib/shared';
import { OpenAPIPage } from '@/components/api-page';

export default async function Page(props: PageProps<'/[[...slug]]'>) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const editOnGitHub = (href: string) => (
    <EditOnGitHub href={href}>
      <Pencil className="size-3.5" />
      Edit this page
    </EditOnGitHub>
  );

  // Generated from the OpenAPI document, whose source is the contract code in the product repository.
  if (page.type === 'openapi') {
    return (
      <DocsPage full>
        <DocsTitle>{page.data.title}</DocsTitle>
        <DocsDescription>{page.data.description}</DocsDescription>
        <div className="flex flex-row flex-wrap gap-2 items-center border-b pb-6">
          <ViewOptionsPopover githubUrl={`https://github.com/${productRepo.user}/${productRepo.repo}/blob/${defaultBranch}/${openapiSource}`} />
        </div>
        <DocsBody>
          <OpenAPIPage {...page.data.getOpenAPIPageProps()} />
        </DocsBody>
        {editOnGitHub(`https://github.com/${productRepo.user}/${productRepo.repo}/edit/${defaultBranch}/${openapiSource}`)}
      </DocsPage>
    );
  }

  const MDX = page.data.body;
  const markdownUrl = `/llms.mdx${page.url === '/' ? '/index' : page.url}.md`;
  // Pages synced from the product repository link their source file there;
  // the few site-owned pages link their file in this repository.
  const githubUrl = page.data.source
    ? `https://github.com/${productRepo.user}/${productRepo.repo}/blob/${defaultBranch}/${page.data.source}`
    : `https://github.com/${docsRepo.user}/${docsRepo.repo}/blob/${defaultBranch}/home/${path.posix.basename(page.path)}`;

  return (
    <DocsPage
      toc={page.data.toc}
      full={page.data.full}
      // a page without headings (the Introduction) shows no "On this page" panel or dropdown
      tableOfContent={{ enabled: page.data.toc.length > 0 }}
      tableOfContentPopover={{ enabled: page.data.toc.length > 0 }}
    >
      <DocsTitle>{page.data.title}</DocsTitle>
      {page.data.descriptionInBody ? null : <DocsDescription className="mb-0">{page.data.description}</DocsDescription>}
      <div className="flex flex-row flex-wrap gap-2 items-center border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
        <ViewOptionsPopover markdownUrl={markdownUrl} githubUrl={githubUrl} />
      </div>
      <DocsBody>
        <MDX components={getMDXComponents()} />
      </DocsBody>
      {editOnGitHub(githubUrl.replace('/blob/', '/edit/'))}
    </DocsPage>
  );
}

export async function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: PageProps<'/[[...slug]]'>): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  return {
    title: page.url === '/' ? { absolute: 'Payload Bay documentation' } : page.data.title,
    description: page.data.description,
  };
}
