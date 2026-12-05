import { source } from '@/lib/source';
import { DocsBody, DocsDescription, DocsTitle, EditOnGitHub } from 'fumadocs-ui/layouts/notebook/page';
import { Pencil } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getMDXComponents } from '@/components/mdx';
import { defaultBranch, docsRepo } from '@/lib/shared';

export default function Page() {
  const page = source.getPage([]);
  if (!page || page.type !== 'docs') notFound();

  const MDX = page.data.body;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX components={getMDXComponents()} />
      </DocsBody>
      <EditOnGitHub href={`https://github.com/${docsRepo.user}/${docsRepo.repo}/edit/${defaultBranch}/home/index.mdx`}>
        <Pencil className="size-3.5" />
        Edit this page
      </EditOnGitHub>
    </main>
  );
}
