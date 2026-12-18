import { describe, expect, it } from 'vitest';
import { posthogProxyTarget, posthogUpstream } from './posthogProxy';

describe('posthogUpstream', () => {
  it('maps the EU app host to the EU ingestion and asset hosts', () => {
    expect(posthogUpstream('https://eu.posthog.com')).toEqual({
      api: 'https://eu.i.posthog.com',
      assets: 'https://eu-assets.i.posthog.com',
    });
  });

  it('maps the US hosts to the US ingestion hosts', () => {
    expect(posthogUpstream('https://us.i.posthog.com').api).toBe('https://us.i.posthog.com');
    expect(posthogUpstream('https://app.posthog.com').assets).toBe('https://us-assets.i.posthog.com');
  });

  it('keeps a self-hosted PostHog on its own origin', () => {
    expect(posthogUpstream('https://posthog.example.com/')).toEqual({
      api: 'https://posthog.example.com',
      assets: 'https://posthog.example.com',
    });
  });
});

describe('posthogProxyTarget', () => {
  const eu = posthogUpstream('https://eu.posthog.com');

  it('forwards events to the ingestion host with the query string', () => {
    expect(posthogProxyTarget('/px/e/', '?ver=1.438.2&compression=gzip-js', eu)).toBe(
      'https://eu.i.posthog.com/e/?ver=1.438.2&compression=gzip-js',
    );
  });

  it('forwards static assets to the asset host', () => {
    expect(posthogProxyTarget('/px/static/array.js', '', eu)).toBe(
      'https://eu-assets.i.posthog.com/static/array.js',
    );
    expect(posthogProxyTarget('/px/array/phc_x/config', '', eu)).toBe(
      'https://eu-assets.i.posthog.com/array/phc_x/config',
    );
  });

  it('never leaves the PostHog host', () => {
    expect(new URL(posthogProxyTarget('/px//evil.example/x', '', eu)!).host).toBe('eu.i.posthog.com');
  });

  it('ignores paths outside the prefix', () => {
    expect(posthogProxyTarget('/pxe/', '', eu)).toBeNull();
    expect(posthogProxyTarget('/px', '', eu)).toBeNull();
    expect(posthogProxyTarget('/', '', eu)).toBeNull();
  });
});
