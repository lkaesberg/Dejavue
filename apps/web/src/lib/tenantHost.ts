/**
 * The slug a Host may pick a tenant by: only `{slug}.{KB_BASE_DOMAIN}` (and
 * `{slug}.localhost` in local dev).
 *
 * Slugs are free to choose. A custom domain such as `help.acme.com` also has
 * a first label, and taking that label for a slug let whoever holds the slug
 * "help" answer for every tenant's `help.<their-domain>`: the slug lookup runs
 * before the custom-domain lookup. So a host that is not directly under the
 * base domain has no slug and is resolved as a custom domain only.
 *
 * Both arguments are lower-case and without a port.
 */
export function slugOnBaseDomain(host: string, baseDomain: string): string | null {
  const suffix = host.endsWith('.localhost') ? '.localhost' : baseDomain ? `.${baseDomain}` : null;
  if (!suffix || !host.endsWith(suffix)) return null;
  const sub = host.slice(0, -suffix.length);
  return sub && !sub.includes('.') && sub !== 'www' ? sub : null;
}
