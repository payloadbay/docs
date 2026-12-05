import { source } from '@/lib/source';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  EditOnGitHub,
  MarkdownCopyButton,
} from 'fumadocs-ui/layouts/notebook/page';
import { Pencil } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getMDXComponents } from '@/components/mdx';
import type { Metadata } from 'next';
import { docsRepo, productRepo, defaultBranch, openapiSource } from '@/lib/shared';
import { OpenAPIPage } from '@/components/api-page';

export default async function Page(props: PageProps<'/[...slug]'>) {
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
        <DocsBody>
          <OpenAPIPage {...page.data.getOpenAPIPageProps()} />
        </DocsBody>
        {editOnGitHub(`https://github.com/${productRepo.user}/${productRepo.repo}/edit/${defaultBranch}/${openapiSource}`)}
      </DocsPage>
    );
  }

  const MDX = page.data.body;
  const markdownUrl = `/llms.mdx${page.url}.md`;
  // Pages synced from the product repository edit their source file there;
  // the few site-owned pages edit their file in this repository.
  const editUrl = page.data.source
    ? `https://github.com/${productRepo.user}/${productRepo.repo}/edit/${defaultBranch}/${page.data.source}`
    : `https://github.com/${docsRepo.user}/${docsRepo.repo}/edit/${defaultBranch}/home/${page.url.split('/').pop()}.mdx`;

  return (
    <DocsPage toc={page.data.toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      {page.data.descriptionInBody ? null : <DocsDescription className="mb-0">{page.data.description}</DocsDescription>}
      <div className="flex flex-row gap-2 items-center border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
      </div>
      <DocsBody>
        <MDX components={getMDXComponents()} />
      </DocsBody>
      {editOnGitHub(editUrl)}
    </DocsPage>
  );
}

export async function generateStaticParams() {
  // the landing page at "/" is rendered by app/(home)
  return source.generateParams().filter((params) => params.slug.length > 0);
}

export async function generateMetadata(props: PageProps<'/[...slug]'>): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  return {
    title: page.data.title,
    description: page.data.description,
  };
}
