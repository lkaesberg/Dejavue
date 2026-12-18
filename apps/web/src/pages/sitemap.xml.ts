import { getDb, getPublishedThreads } from '@dejavue/db';
import type { APIRoute } from 'astro';
import { GUIDES } from '../lib/marketing';
import { channelPath, threadPath } from '../lib/slug';
import { publicOrigin } from '../lib/origin';

function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c === "'" ? '&apos;' : '&quot;',
  );
}

type SitemapUrl = { loc: string; lastmod?: string };

function sitemapResponse(urls: SitemapUrl[]): Response {
  const body =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls
      .map(
        (u) => `  <url><loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`,
      )
      .join('\n') +
    '\n</urlset>\n';

  return new Response(body, {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
}

export const GET: APIRoute = async ({ locals, request }) => {
  const origin = publicOrigin(request, locals);
  const tenant = locals.tenant;

  // Apex marketing site (no subdomain) → static sitemap of the public, indexable
  // pages so Google can discover and crawl the landing + legal pages. A subdomain
  // that doesn't resolve to a published KB is kept out of the index entirely (404).
  if (!tenant) {
    if (locals.slug !== null) return new Response('Not found', { status: 404 });
    return sitemapResponse([
      ...['/', '/imprint', '/privacy', '/terms'].map((p) => ({ loc: `${origin}${p}` })),
      ...GUIDES.map((g) => ({ loc: `${origin}${g.path}`, lastmod: g.updated })),
    ]);
  }

  // Tenant KB → homepage + every channel listing + every published thread.
  // 50,000 URLs is the sitemap-protocol cap for a single file; guilds beyond
  // that need a sitemap index (deferred until any tenant approaches the limit).
  const threads = await getPublishedThreads(getDb(), tenant.guildId, 50_000);
  const lastmodOf = (t: (typeof threads)[number]) => (t.solvedAt ?? t.updatedAt)?.toISOString();
  // Threads arrive newest-solved first, so the first thread seen per channel dates it.
  const channels = new Map<string, SitemapUrl>();
  for (const t of threads) {
    const loc = `${origin}${channelPath(t)}`;
    if (!channels.has(loc)) channels.set(loc, { loc, lastmod: lastmodOf(t) });
  }
  return sitemapResponse([
    { loc: `${origin}/`, lastmod: threads[0] ? lastmodOf(threads[0]) : undefined },
    ...channels.values(),
    ...threads.map((t) => ({
      loc: `${origin}${threadPath(t)}`,
      lastmod: lastmodOf(t),
    })),
  ]);
};
