import { openapi } from '@/lib/openapi';

export const revalidate = false;
export const dynamicParams = false;

// The document is served once, as a static file, instead of being embedded in every API page.
export async function GET(_req: Request, { params }: RouteContext<'/api/openapi/[id]'>) {
  return Response.json((await openapi.getSchema((await params).id)).bundled);
}

export async function generateStaticParams() {
  return Object.keys(await openapi.getSchemas()).map((id) => ({ id }));
}
