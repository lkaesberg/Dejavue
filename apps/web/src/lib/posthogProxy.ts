import { clientIp } from './clientIp';

/**
 * Same-origin relay for the marketing site's PostHog events: `dejavue.app/px/*` is
 * forwarded to PostHog's ingestion host, so content blockers that list *.posthog.com
 * don't silently erase the numbers. "/px" is deliberately bland; /analytics and
 * /tracking are on the same block lists.
 *
 * It only ever talks to the PostHog host derived from POSTHOG_HOST, so it is not an
 * open proxy: the path is appended to a fixed origin, never parsed as a URL of its own.
 *
 * The visitor's IP is passed on in X-Forwarded-For. Cookieless mode counts visitors
 * with a daily-rotating hash PostHog computes from IP and user agent; without the real
 * IP every visitor would share the server's address and collapse into one hash.
 */

export const POSTHOG_PROXY_PREFIX = '/px';

/** Events are small JSON (no replay, no autocapture); anything bigger is not ours. */
const MAX_BODY_BYTES = 1_000_000;
const UPSTREAM_TIMEOUT_MS = 10_000;

/** Request headers worth passing upstream. Cookies, Host and Origin stay here. */
const FORWARD_REQUEST_HEADERS = ['content-type', 'content-encoding', 'accept', 'user-agent'];
/** Response headers passed back. Content-Encoding/Length are not: fetch already decoded the body. */
const FORWARD_RESPONSE_HEADERS = ['content-type', 'cache-control'];

export interface PosthogUpstream {
  /** Event ingestion (`/e/`, `/i/v0/e/`, `/flags/` …). */
  api: string;
  /** Static SDK assets (`/static/*`, `/array/*`). */
  assets: string;
}

/**
 * PostHog Cloud's ingestion hosts for a configured POSTHOG_HOST. The app-facing hosts
 * (eu.posthog.com) do accept events, but the `.i.` ingestion hosts are the documented
 * proxy targets. A self-hosted PostHog serves both from its own origin.
 */
export function posthogUpstream(posthogHost: string): PosthogUpstream {
  let hostname: string;
  let origin: string;
  try {
    const url = new URL(posthogHost);
    hostname = url.hostname.toLowerCase();
    origin = url.origin;
  } catch {
    hostname = 'eu.posthog.com';
    origin = 'https://eu.posthog.com';
  }
  if (hostname === 'eu.posthog.com' || hostname === 'eu.i.posthog.com') {
    return { api: 'https://eu.i.posthog.com', assets: 'https://eu-assets.i.posthog.com' };
  }
  if (hostname === 'us.posthog.com' || hostname === 'us.i.posthog.com' || hostname === 'app.posthog.com') {
    return { api: 'https://us.i.posthog.com', assets: 'https://us-assets.i.posthog.com' };
  }
  return { api: origin, assets: origin };
}

/**
 * The upstream URL for a `/px/...` request, or null for anything outside the prefix.
 * String concatenation onto a fixed origin, so a path like `/px//evil.example` stays
 * on PostHog's host instead of being read as a protocol-relative URL.
 */
export function posthogProxyTarget(
  pathname: string,
  search: string,
  upstream: PosthogUpstream,
): string | null {
  if (!pathname.startsWith(`${POSTHOG_PROXY_PREFIX}/`)) return null;
  const rest = pathname.slice(POSTHOG_PROXY_PREFIX.length);
  const base = rest.startsWith('/static/') || rest.startsWith('/array/') ? upstream.assets : upstream.api;
  return `${base}${rest}${search}`;
}

/** Reads the request body, refusing it once it passes `max` bytes. */
async function readCapped(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > max) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

/** Relays one `/px/*` request to PostHog and returns its answer. */
export async function proxyToPosthog(
  request: Request,
  socketAddress: string | undefined,
  posthogHost: string,
): Promise<Response> {
  const url = new URL(request.url);
  const target = posthogProxyTarget(url.pathname, url.search, posthogUpstream(posthogHost));
  if (!target) return new Response('Not found', { status: 404 });

  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD, POST' } });
  }

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const ip = clientIp(request, socketAddress);
  if (ip !== 'unknown') headers.set('x-forwarded-for', ip);

  let body: Uint8Array<ArrayBuffer> | undefined;
  if (method === 'POST') {
    const read = await readCapped(request, MAX_BODY_BYTES);
    if (!read) return new Response('Payload too large', { status: 413 });
    body = read;
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return new Response('Bad gateway', { status: 502, headers: { 'cache-control': 'no-store' } });
  }

  const out = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  if (!out.has('cache-control')) out.set('cache-control', 'no-store');
  return new Response(method === 'HEAD' ? null : await upstream.arrayBuffer(), {
    status: upstream.status,
    headers: out,
  });
}
