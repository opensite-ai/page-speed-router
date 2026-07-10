import { describe, it, expect } from 'vitest';
import {
  matchPath,
  buildPath,
  findMatchingRoute,
  sortRoutesBySpecificity,
} from './matchPath';
import { Route } from '../types';

describe('sortRoutesBySpecificity', () => {
  it('orders static segments ahead of :param segments', () => {
    const routes: Route[] = [
      { path: '/blog/:slug' },
      { path: '/blog/category/:cat' },
    ];

    const sorted = sortRoutesBySpecificity(routes);

    expect(sorted.map(r => r.path)).toEqual([
      '/blog/category/:cat',
      '/blog/:slug',
    ]);
  });

  it("'/blog/category/:cat' wins over '/blog/:slug' for '/blog/category/news' regardless of array order", () => {
    const forward: Route[] = [
      { path: '/blog/:slug' },
      { path: '/blog/category/:cat' },
    ];
    const reversed: Route[] = [
      { path: '/blog/category/:cat' },
      { path: '/blog/:slug' },
    ];

    for (const routes of [forward, reversed]) {
      const match = findMatchingRoute(
        '/blog/category/news',
        sortRoutesBySpecificity(routes)
      );
      expect(match?.isMatch).toBe(true);
      // The category route captured `cat`, not the slug route capturing `slug`.
      expect(match?.params).toEqual({ cat: 'news' });
    }
  });

  it("'/blog/:slug' still matches '/blog/hello'", () => {
    const routes: Route[] = [
      { path: '/blog/category/:cat' },
      { path: '/blog/:slug' },
    ];

    const match = findMatchingRoute('/blog/hello', sortRoutesBySpecificity(routes));

    expect(match?.isMatch).toBe(true);
    expect(match?.params).toEqual({ slug: 'hello' });
  });

  it('orders more segments ahead of fewer when static counts tie', () => {
    const routes: Route[] = [{ path: '/shop' }, { path: '/shop/:id' }];

    const sorted = sortRoutesBySpecificity(routes);

    expect(sorted.map(r => r.path)).toEqual(['/shop/:id', '/shop']);
  });

  it('is stable: equally-specific routes keep registration order', () => {
    const routes: Route[] = [
      { path: '/a/:x' },
      { path: '/b/:y' },
      { path: '/c/:z' },
    ];

    const sorted = sortRoutesBySpecificity(routes);

    expect(sorted.map(r => r.path)).toEqual(['/a/:x', '/b/:y', '/c/:z']);
  });

  it('does not mutate the input array', () => {
    const routes: Route[] = [
      { path: '/blog/:slug' },
      { path: '/blog/category/:cat' },
    ];
    const before = routes.map(r => r.path);

    sortRoutesBySpecificity(routes);

    expect(routes.map(r => r.path)).toEqual(before);
  });

  it('preserves the per-route exact flag', () => {
    const routes: Route[] = [
      { path: '/blog/:slug', exact: true },
      { path: '/blog/category/:cat' },
    ];

    const sorted = sortRoutesBySpecificity(routes);

    const slugRoute = sorted.find(r => r.path === '/blog/:slug');
    expect(slugRoute?.exact).toBe(true);
  });
});

describe('buildPath', () => {
  it('substitutes a single param', () => {
    expect(buildPath('/blog/:slug', { slug: 'world' })).toBe('/blog/world');
  });

  it('encodeURIComponent-encodes spaces', () => {
    expect(buildPath('/blog/:slug', { slug: 'hello world' })).toBe(
      '/blog/hello%20world'
    );
  });

  it('encodeURIComponent-encodes slashes in a value', () => {
    expect(buildPath('/blog/:slug', { slug: 'a/b' })).toBe('/blog/a%2Fb');
  });

  it('encodeURIComponent-encodes unicode', () => {
    expect(buildPath('/blog/:slug', { slug: 'café' })).toBe(
      '/blog/caf%C3%A9'
    );
  });

  it('does not let :id clobber :idx (boundary-safe)', () => {
    expect(buildPath('/:id/:idx', { id: 'A', idx: 'B' })).toBe('/A/B');
  });

  it('replaces every occurrence of a repeated :key', () => {
    expect(buildPath('/:slug/related/:slug', { slug: 'x' })).toBe(
      '/x/related/x'
    );
  });

  it('replaces params before query and hash boundaries', () => {
    expect(buildPath('/:slug?ref=:slug', { slug: 'x' })).toBe('/x?ref=x');
    expect(buildPath('/:slug#:slug', { slug: 'x' })).toBe('/x#x');
  });

  it('substitutes a param followed by a literal file extension', () => {
    expect(buildPath('/file/:name.html', { name: 'report' })).toBe(
      '/file/report.html'
    );
  });

  it('substitutes a param followed by a literal .json extension', () => {
    expect(buildPath('/feed/:slug.json', { slug: 'posts' })).toBe(
      '/feed/posts.json'
    );
  });

  it('substitutes params separated by a literal hyphen', () => {
    expect(buildPath('/:year-:month', { year: '2026', month: '07' })).toBe(
      '/2026-07'
    );
  });

  it('still protects :id from clobbering :idx before a literal suffix', () => {
    expect(buildPath('/:id-:idx.html', { id: 'A', idx: 'B' })).toBe(
      '/A-B.html'
    );
  });
});

describe('matchPath decode policy', () => {
  it('decodeURIComponent-decodes captured params (encoded space)', () => {
    const match = matchPath('/blog/hello%20world', '/blog/:slug');
    expect(match.isMatch).toBe(true);
    expect(match.params.slug).toBe('hello world');
  });

  it("decodes an encoded slash ('%2F') in a captured param", () => {
    const match = matchPath('/blog/a%2Fb', '/blog/:slug');
    expect(match.isMatch).toBe(true);
    expect(match.params.slug).toBe('a/b');
  });

  it('keeps the raw value when percent-encoding is malformed', () => {
    const match = matchPath('/blog/100%', '/blog/:slug');
    expect(match.isMatch).toBe(true);
    // A bare '%' is not valid percent-encoding; the raw value survives.
    expect(match.params.slug).toBe('100%');
  });

  it('round-trips with buildPath (encode → decode)', () => {
    const built = buildPath('/blog/:slug', { slug: 'a b/c' });
    const match = matchPath(built, '/blog/:slug');
    expect(match.params.slug).toBe('a b/c');
  });
});
