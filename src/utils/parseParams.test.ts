import { describe, expect, it } from 'vitest';
import {
  mergeParams,
  parseQueryString,
  serializeParams,
} from './parseParams';

describe('query parameter utilities', () => {
  it('keeps the existing scalar shape for keys that occur once', () => {
    expect(parseQueryString('?page=2&query=grand+opening')).toEqual({
      page: '2',
      query: 'grand opening',
    });
  });

  it('preserves repeated keys as ordered arrays', () => {
    expect(parseQueryString('?tag=news&tag=events&category=caf%C3%A9')).toEqual({
      tag: ['news', 'events'],
      category: 'café',
    });
  });

  it('serializes arrays as repeated encoded keys while retaining scalar support', () => {
    const serialized = serializeParams({
      'tag[]': ['a & b', 'c/d'],
      page: 2,
      featured: false,
      omitted: null,
    });

    const params = new URLSearchParams(serialized);
    expect(params.getAll('tag[]')).toEqual(['a & b', 'c/d']);
    expect(params.get('page')).toBe('2');
    expect(params.get('featured')).toBe('false');
    expect(params.has('omitted')).toBe(false);
    expect(serialized).toContain('tag%5B%5D=a+%26+b');
  });

  it('merges route and query params without collapsing repeated query values', () => {
    expect(
      mergeParams(
        { slug: 'route-slug', locale: 'en' },
        { slug: ['query-a', 'query-b'], page: '3' }
      )
    ).toEqual({
      slug: ['query-a', 'query-b'],
      locale: 'en',
      page: '3',
    });
  });
});
