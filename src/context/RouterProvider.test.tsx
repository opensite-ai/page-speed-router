import React from 'react';
import { renderHook } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { RouterProvider } from './RouterProvider';
import { useParams } from '../hooks/useParams';
import { Route } from '../types';

describe('RouterProvider specificity ordering', () => {
  beforeEach(() => {
    (window.location as any).pathname = '/blog/category/news';
    (window.location as any).search = '';
  });

  const cases: Array<[string, Route[]]> = [
    [
      'specific-first registration',
      [{ path: '/blog/category/:cat' }, { path: '/blog/:slug' }],
    ],
    [
      'generic-first registration',
      [{ path: '/blog/:slug' }, { path: '/blog/category/:cat' }],
    ],
  ];

  it.each(cases)(
    'useParams resolves the most specific route (%s)',
    (_label, routes) => {
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <RouterProvider routes={routes}>{children}</RouterProvider>
      );

      const { result } = renderHook(() => useParams(), { wrapper });

      // Regardless of registration order, '/blog/category/:cat' wins over
      // '/blog/:slug' for '/blog/category/news'.
      expect(result.current).toEqual({ cat: 'news' });
    }
  );

  it('merges repeated query values without changing scalar route params', () => {
    (window.location as any).search = '?tag=openings&tag=summer&page=2';
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <RouterProvider routes={[{ path: '/blog/category/:cat' }]}>
        {children}
      </RouterProvider>
    );

    const { result } = renderHook(() => useParams(true), { wrapper });

    expect(result.current).toEqual({
      cat: 'news',
      tag: ['openings', 'summer'],
      page: '2',
    });
  });
});
