import { describe, it, expect } from 'vitest';
import { parseNavigationTarget } from './parseNavigationTarget';

describe('parseNavigationTarget', () => {
  it('returns the path unchanged when there is no fragment', () => {
    expect(parseNavigationTarget('/blog')).toEqual({ path: '/blog' });
  });

  it('splits a fragment off the path', () => {
    expect(parseNavigationTarget('/blog/post#section')).toEqual({
      path: '/blog/post',
      anchor: 'section',
    });
  });

  it('keeps the query string with the path', () => {
    expect(parseNavigationTarget('/blog?tag=a&page=2#section')).toEqual({
      path: '/blog?tag=a&page=2',
      anchor: 'section',
    });
  });

  it('treats a hash-only target as an anchor with no path', () => {
    expect(parseNavigationTarget('#section')).toEqual({ anchor: 'section' });
  });

  it('splits on the FIRST hash only', () => {
    expect(parseNavigationTarget('/a#b#c')).toEqual({ path: '/a', anchor: 'b#c' });
  });

  it('returns nothing meaningful for a bare "#" or empty target', () => {
    expect(parseNavigationTarget('#')).toEqual({});
    expect(parseNavigationTarget('')).toEqual({});
  });
});
