import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, productRepo } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <>
          <img src="/brand/logo-light.svg" alt={appName} className="h-6 w-auto dark:hidden" />
          <img src="/brand/logo-dark.svg" alt={appName} className="hidden h-6 w-auto dark:block" />
        </>
      ),
      url: '/',
    },
    links: [
      { text: 'Self-hosting', url: '/self-hosting', active: 'nested-url' },
      { text: 'Website', url: 'https://payloadbay.dev', external: true },
    ],
    githubUrl: `https://github.com/${productRepo.user}/${productRepo.repo}`,
  };
}
