# Custom domain handoff

`public/CNAME` contains `docs.payloadbay.dev`. DNS has not been changed by this
implementation, and the Pages custom domain has not been set.

Follow this order so the domain is never left unclaimed:

1. Verify the `payloadbay.dev` domain in the organization Pages settings (the
   TXT challenge may already exist from the website setup).
2. In this repository's Settings > Pages, set the custom domain to
   `docs.payloadbay.dev` **before** DNS points at GitHub.
3. At Name.com add this record:

   | Type | Host | Value |
   | --- | --- | --- |
   | CNAME | docs | payloadbay.github.io |

   No other record is needed for a subdomain; the app and website records are
   not affected.
4. After DNS propagates and GitHub issues the certificate, enable Enforce HTTPS.
5. Verify the site, search, assets and the canonical URL.

The site uses root-relative URLs, so it only renders correctly on its own
domain. Until step 2 is done, the project URL https://payloadbay.github.io/docs/
will show broken assets. Review with a local preview (`bun run build` then
`bun run preview`) or the Coolify preview instead.

Source: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
