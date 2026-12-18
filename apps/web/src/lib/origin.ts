import { getEnv } from '@dejavue/core';
import { slugOnBaseDomain } from './tenantHost';

/**
 * The origin visitors actually use, for every absolute URL the site prints (canonical,
 * og:url/og:image, sitemap, robots, MCP links, the Discord card).
 *
 * Two things stand between `request.url` and that origin:
 *
 * - The scheme. The standalone Node adapter builds the request URL from the socket and
 *   ignores `x-forwarded-proto` (see astro.config.mjs), so behind our TLS-terminating
 *   proxy `request.url` says `http://…` and the live og:url, og:image and sitemap all said
 *   http. Trust the proxy's header, as middleware.ts already does for the gate cookie's
 *   Secure flag; with no header (local dev, a self-host without a proxy) keep the
 *   request's own scheme. A client that forges the header only changes the URLs in its
 *   own response.
 *
 * - The host. The adapter only lets the `Host` header into `request.url` when it matches
 *   `security.allowedDomains`, which can't list tenants' custom domains. With none
 *   configured every request URL is `localhost:4321`, and the live site printed
 *   `https://localhost:4321/…` in every canonical, og:url, JSON-LD id and sitemap entry,
 *   so Google was told each real page was a copy of an unreachable one. So read `Host`
 *   ourselves and use it only when it names a host this app serves: the base domain, a
 *   `{slug}.{base}` subdomain (`*.localhost` in dev), or the resolved tenant's own custom
 *   domain. Anything else falls back to the base domain, so a forged Host can't put a
 *   foreign origin into a canonical either.
 */
export function originFor(
  request: Request,
  opts: { baseDomain: string; customDomain?: string | null },
): string {
  const url = new URL(request.url);
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const scheme = proto === 'https' || proto === 'http' ? proto : url.protocol.replace(':', '');

  const host = (request.headers.get('host') ?? url.host).trim().toLowerCase();
  const hostname = host.split(':')[0] ?? '';
  const baseDomain = opts.baseDomain.trim().toLowerCase();
  const baseHost = baseDomain.split(':')[0] ?? '';
  const custom = opts.customDomain?.trim().toLowerCase() || null;
  const trusted =
    /^[a-z0-9.-]+(:\d{1,5})?$/.test(host) &&
    ((baseHost !== '' && hostname === baseHost) ||
      slugOnBaseDomain(hostname, baseHost) !== null ||
      (custom !== null && hostname === custom));

  if (trusted) return `${scheme}://${host}`;
  if (baseDomain) return `${scheme}://${baseDomain}`;
  url.protocol = `${scheme}:`;
  return url.origin;
}

/** {@link originFor} with the configured base domain and the request's resolved tenant. */
export function publicOrigin(
  request: Request,
  locals?: { cfg?: { customDomain?: string | null } | null } | null,
): string {
  return originFor(request, { baseDomain: getEnv().KB_BASE_DOMAIN, customDomain: locals?.cfg?.customDomain });
}
