import { describe, expect, it } from 'vitest';
import { slugOnBaseDomain } from './tenantHost';

describe('slugOnBaseDomain', () => {
  it('reads the slug of a host directly under the base domain', () => {
    expect(slugOnBaseDomain('acme.dejavue.app', 'dejavue.app')).toBe('acme');
    expect(slugOnBaseDomain('acme.localhost', 'localhost')).toBe('acme');
    expect(slugOnBaseDomain('acme.localhost', 'dejavue.app')).toBe('acme');
  });

  it('gives a custom domain no slug, whatever its first label', () => {
    // The slug "help" must not answer for another tenant's help.<their-domain>.
    expect(slugOnBaseDomain('help.acme.com', 'dejavue.app')).toBeNull();
    expect(slugOnBaseDomain('docs.support.acme.co.uk', 'dejavue.app')).toBeNull();
    expect(slugOnBaseDomain('help.notdejavue.app', 'dejavue.app')).toBeNull();
    expect(slugOnBaseDomain('127.0.0.1', 'dejavue.app')).toBeNull();
  });

  it('has no slug for the apex, www, or a deeper name', () => {
    expect(slugOnBaseDomain('dejavue.app', 'dejavue.app')).toBeNull();
    expect(slugOnBaseDomain('www.dejavue.app', 'dejavue.app')).toBeNull();
    expect(slugOnBaseDomain('a.b.dejavue.app', 'dejavue.app')).toBeNull();
    expect(slugOnBaseDomain('localhost', 'localhost')).toBeNull();
    expect(slugOnBaseDomain('acme.dejavue.app', '')).toBeNull();
  });
});
