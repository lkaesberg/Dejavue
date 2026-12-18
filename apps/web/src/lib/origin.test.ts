import { describe, expect, it } from 'vitest';
import { originFor } from './origin';

const req = (url: string, headers: Record<string, string> = {}): Request => new Request(url, { headers });
const base = { baseDomain: 'dejavue.app' };

describe('originFor', () => {
  it("uses the proxy's scheme, not the socket's", () => {
    expect(originFor(req('http://dejavue.app/c/x', { 'x-forwarded-proto': 'https' }), base)).toBe(
      'https://dejavue.app',
    );
    expect(
      originFor(req('http://help.acme.com/', { 'x-forwarded-proto': 'https,http' }), {
        ...base,
        customDomain: 'help.acme.com',
      }),
    ).toBe('https://help.acme.com');
  });

  it('keeps the request scheme and port without the header', () => {
    expect(originFor(req('http://demo.localhost:4321/search?q=a'), { baseDomain: 'localhost:4321' })).toBe(
      'http://demo.localhost:4321',
    );
  });

  it('ignores a header that is not a web scheme', () => {
    expect(originFor(req('http://dejavue.app/', { 'x-forwarded-proto': 'javascript' }), base)).toBe(
      'http://dejavue.app',
    );
  });

  // The adapter puts localhost:4321 into request.url unless Host is in allowedDomains;
  // the real host only arrives in the Host header.
  it('takes the host from the Host header, not the adapter fallback url', () => {
    const fromProxy = (host: string) =>
      req('http://localhost:4321/c/x', { host, 'x-forwarded-proto': 'https' });
    expect(originFor(fromProxy('dejavue.app'), base)).toBe('https://dejavue.app');
    expect(originFor(fromProxy('demo.dejavue.app'), base)).toBe('https://demo.dejavue.app');
    expect(originFor(fromProxy('help.acme.com'), { ...base, customDomain: 'help.acme.com' })).toBe(
      'https://help.acme.com',
    );
  });

  it('never prints a host this app does not serve', () => {
    const forged = (host: string) => req('http://localhost:4321/', { host, 'x-forwarded-proto': 'https' });
    // A custom domain that isn't the resolved tenant's.
    expect(originFor(forged('evil.example'), base)).toBe('https://dejavue.app');
    expect(originFor(forged('help.acme.com'), { ...base, customDomain: 'help.other.com' })).toBe(
      'https://dejavue.app',
    );
    // Two labels under the base domain is not a tenant slug.
    expect(originFor(forged('a.b.dejavue.app'), base)).toBe('https://dejavue.app');
    // Not a hostname at all.
    expect(originFor(forged('dejavue.app/x"><script>'), base)).toBe('https://dejavue.app');
  });
});
