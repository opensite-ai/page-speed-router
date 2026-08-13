import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useNavigation, useNavigate, useUpdateSearchParams } from './useNavigation';
import { cancelPendingAnchorScroll } from '../utils/scrollToAnchor';

// `src/test/setup.ts` wraps the real lookup (it stubs `focus` on the result).
// Several tests below reassign `document.getElementById` to a fixed mock and do
// not restore it, so hold onto the wrapper for the tests that need real DOM
// lookups.
const domGetElementById = document.getElementById;

// A cross-page anchor leaves a poller waiting for up to 3s. Real timers would
// let it fire after the environment is torn down.
afterEach(() => {
  cancelPendingAnchorScroll();
});

describe('useNavigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (window.location as any).pathname = '/';
    (window.location as any).search = '';
    (window.location as any).hash = '';
  });

  it('should provide navigation functions', () => {
    const { result } = renderHook(() => useNavigation());

    expect(result.current.navigateTo).toBeDefined();
    expect(result.current.replace).toBeDefined();
    expect(result.current.reload).toBeDefined();
  });

  it('should navigate to a new path', () => {
    const { result } = renderHook(() => useNavigation());

    act(() => {
      result.current.navigateTo({ path: '/about' });
    });

    expect(window.history.pushState).toHaveBeenCalledWith(
      null,
      '',
      '/about'
    );
    expect(window.scrollTo).toHaveBeenCalled();
  });

  it('should navigate with string shorthand', () => {
    const { result } = renderHook(() => useNavigation());

    act(() => {
      result.current.navigateTo('/products');
    });

    expect(window.history.pushState).toHaveBeenCalledWith(
      null,
      '',
      '/products'
    );
  });

  it('should navigate with anchor', () => {
    const { result } = renderHook(() => useNavigation());

    const mockElement = document.createElement('div');
    mockElement.id = 'section1';
    const originalGetElementById = document.getElementById;
    document.getElementById = vi.fn().mockReturnValue(mockElement);

    act(() => {
      result.current.navigateTo({ path: '/blog', anchor: 'section1' });
    });

    expect(window.history.pushState).toHaveBeenCalledWith(
      null,
      '',
      '/blog#section1'
    );

    // Note: The actual scrollToAnchor will be called with a timeout
    // so we can't immediately assert on getElementById being called

    // Restore
    document.getElementById = originalGetElementById;
  });

  it('should replace current history entry', () => {
    const { result } = renderHook(() => useNavigation());

    act(() => {
      result.current.replace('/new-path');
    });

    expect(window.history.replaceState).toHaveBeenCalledWith(
      null,
      '',
      '/new-path'
    );
  });

  it('should reload the page', () => {
    const { result } = renderHook(() => useNavigation());

    act(() => {
      result.current.reload();
    });

    expect(window.location.reload).toHaveBeenCalled();
  });

  // Regression: Pressable turns a same-page `href="#section"` into
  // "/current/path#section" and calls navigateTo with that string. The whole
  // string used to be treated as a path, so the hash reached the address bar
  // but the page never scrolled (and then scrolled to TOP, because
  // "/blog/post#section" !== "/blog/post").
  describe('same-document hash navigation', () => {
    const mountTarget = (id: string, top = 400) => {
      const el = document.createElement('h2');
      el.id = id;
      el.getBoundingClientRect = () => ({ top }) as DOMRect;
      el.focus = vi.fn();
      document.body.appendChild(el);
      return el;
    };

    beforeEach(() => {
      document.body.innerHTML = '';
      (window.location as any).pathname = '/blog/post';
    });

    it('scrolls to a fragment embedded in the string shorthand', () => {
      mountTarget('section-two');
      const { result } = renderHook(() => useNavigation());

      act(() => {
        result.current.navigateTo('/blog/post#section-two');
      });

      expect(window.history.pushState).toHaveBeenCalledWith(
        null,
        '',
        '/blog/post#section-two'
      );
      expect(window.scrollTo).toHaveBeenCalledWith({
        top: 400 + (window.pageYOffset || 0) - 20,
        behavior: 'smooth',
      });
      // …and specifically NOT the scroll-to-top of a cross-page navigation.
      expect(window.scrollTo).not.toHaveBeenCalledWith({
        top: 0,
        behavior: 'smooth',
      });
    });

    it('does not dispatch popstate for a hash-only move', () => {
      mountTarget('section-two');
      const dispatch = vi.spyOn(window, 'dispatchEvent');
      const { result } = renderHook(() => useNavigation());

      act(() => {
        result.current.navigateTo('/blog/post#section-two');
      });

      const types = dispatch.mock.calls.map(([event]) => (event as Event).type);
      expect(types).toContain('routechange');
      expect(types).not.toContain('popstate');
    });

    it('recognises the current page when the href carries the query string', () => {
      (window.location as any).search = '?page=2';
      mountTarget('section-two');
      const { result } = renderHook(() => useNavigation());

      act(() => {
        result.current.navigateTo('/blog/post?page=2#section-two');
      });

      expect(window.history.pushState).toHaveBeenCalledWith(
        null,
        '',
        '/blog/post?page=2#section-two'
      );
      (window.location as any).search = '';
    });

    it('replaces rather than stacking history when the hash is already active', () => {
      (window.location as any).hash = '#section-two';
      mountTarget('section-two');
      const { result } = renderHook(() => useNavigation());

      act(() => {
        result.current.navigateTo('/blog/post#section-two');
      });

      expect(window.history.pushState).not.toHaveBeenCalled();
      expect(window.history.replaceState).toHaveBeenCalledWith(
        null,
        '',
        '/blog/post#section-two'
      );
      expect(window.scrollTo).toHaveBeenCalled();
    });

    it('keeps treating a fragment on a DIFFERENT path as a real navigation', () => {
      const { result } = renderHook(() => useNavigation());

      act(() => {
        result.current.navigateTo('/other-page#section-two');
      });

      expect(window.history.pushState).toHaveBeenCalledWith(
        null,
        '',
        '/other-page#section-two'
      );
      // The destination has not rendered yet, so nothing scrolls synchronously —
      // and it must not scroll to top either, or it would fight the anchor.
      expect(window.scrollTo).not.toHaveBeenCalled();
    });

    it('lets an explicit anchor option win over one embedded in the path', () => {
      mountTarget('explicit');
      const { result } = renderHook(() => useNavigation());

      act(() => {
        result.current.navigateTo({ path: '/blog/post#embedded', anchor: 'explicit' });
      });

      expect(window.history.pushState).toHaveBeenCalledWith(
        null,
        '',
        '/blog/post#explicit'
      );
    });

    it('ignores a bare "#" target', () => {
      const { result } = renderHook(() => useNavigation());

      act(() => {
        result.current.navigateTo('#');
      });

      expect(window.history.pushState).not.toHaveBeenCalled();
      expect(window.history.replaceState).not.toHaveBeenCalled();
    });
  });

  // Regression: the cross-page branch starts a poller that waits up to 3s for
  // the destination to render, and discarded its cancel function. A second
  // navigation made while it waited did not stop it, so the abandoned poller
  // later found ITS target, scrolled there, and (via `scrollToElement`)
  // `replaceState`d ITS fragment over the URL the new navigation had pushed.
  describe('stale anchor poller cancellation', () => {
    const mountTarget = (id: string, top: number) => {
      const el = document.createElement('h2');
      el.id = id;
      el.getBoundingClientRect = () => ({ top }) as DOMRect;
      el.focus = vi.fn();
      document.body.appendChild(el);
      return el;
    };
    const expectedTop = (top: number) => top + (window.pageYOffset || 0) - 20;

    beforeEach(() => {
      document.body.innerHTML = '';
      document.getElementById = domGetElementById;
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      vi.useFakeTimers();
    });

    afterEach(() => {
      cancelPendingAnchorScroll();
      vi.useRealTimers();
      vi.restoreAllMocks();
      document.body.innerHTML = '';
    });

    it('never scrolls to (or re-addresses) an anchor the reader navigated away from', () => {
      (window.location as any).pathname = '/pricing';
      const { result } = renderHook(() => useNavigation());

      // 1. Shared navbar "Services" → "/#services". The homepage blocks are not
      //    mounted yet, so the fast path misses and a poller starts.
      act(() => {
        result.current.navigateTo('/#services');
      });
      expect(window.history.pushState).toHaveBeenCalledWith(
        null,
        '',
        '/#services'
      );
      (window.location as any).pathname = '/';
      (window.location as any).hash = '#services';

      // 2. 200ms later — blocks still not rendered — the reader clicks "Contact".
      act(() => {
        vi.advanceTimersByTime(200);
      });
      act(() => {
        result.current.navigateTo('/#contact');
      });
      expect(window.history.pushState).toHaveBeenLastCalledWith(
        null,
        '',
        '/#contact'
      );
      (window.location as any).hash = '#contact';

      // 3. The homepage blocks finally mount, bringing BOTH sections with them.
      mountTarget('services', 900);
      mountTarget('contact', 1800);
      act(() => {
        vi.advanceTimersByTime(3000);
      });

      // The abandoned poller must not move the viewport…
      expect(window.scrollTo).not.toHaveBeenCalledWith({
        top: expectedTop(900),
        behavior: 'smooth',
      });
      expect(window.scrollTo).not.toHaveBeenCalledWith({
        top: expectedTop(900),
        behavior: 'auto',
      });
      // …nor rewrite the fragment the second navigation pushed. (Asserted on the
      // raw call list: `scrollToElement` passes the *current* history state as
      // the first argument, which is `null` here, and `expect.anything()` does
      // not match null.)
      const replacedUrls = (
        window.history.replaceState as unknown as { mock: { calls: any[][] } }
      ).mock.calls.map((call) => call[2]);
      expect(replacedUrls).not.toContain('#services');
    });

    it('still waits for the anchor when no later navigation supersedes it', () => {
      (window.location as any).pathname = '/pricing';
      const { result } = renderHook(() => useNavigation());

      act(() => {
        result.current.navigateTo('/#services');
      });
      (window.location as any).pathname = '/';

      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(window.scrollTo).not.toHaveBeenCalled();

      mountTarget('services', 900);
      act(() => {
        vi.advanceTimersByTime(100);
      });

      expect(window.scrollTo).toHaveBeenCalledWith({
        top: expectedTop(900),
        behavior: 'smooth',
      });
    });
  });

  it('should handle anchor-only navigation on same page', () => {
    (window.location as any).pathname = '/blog';

    const { result } = renderHook(() => useNavigation());

    const mockElement = document.createElement('div');
    mockElement.id = 'comments';
    document.getElementById = vi.fn().mockReturnValue(mockElement);

    act(() => {
      result.current.navigateTo({ anchor: 'comments' });
    });

    expect(document.getElementById).toHaveBeenCalledWith('comments');
    expect(window.scrollTo).toHaveBeenCalled();
  });
});

describe('useNavigate', () => {
  it('should return navigateTo function', () => {
    const { result } = renderHook(() => useNavigate());

    expect(typeof result.current).toBe('function');

    act(() => {
      result.current({ path: '/test' });
    });

    expect(window.history.pushState).toHaveBeenCalledWith(null, '', '/test');
  });
});

describe('useUpdateSearchParams', () => {
  beforeEach(() => {
    (window.location as any).pathname = '/products';
    (window.location as any).search = '?category=electronics';
  });

  it('should update query parameters', () => {
    const { result } = renderHook(() => useUpdateSearchParams());

    act(() => {
      result.current({ sort: 'price' });
    });

    expect(window.history.pushState).toHaveBeenCalledWith(
      null,
      '',
      '/products?category=electronics&sort=price'
    );
  });

  it('should preserve unrelated repeated parameters when merging updates', () => {
    (window.location as any).search = '?tag=news&tag=events&category=food';
    const { result } = renderHook(() => useUpdateSearchParams());

    act(() => {
      result.current({ page: 2 });
    });

    expect(window.history.pushState).toHaveBeenCalledWith(
      null,
      '',
      '/products?tag=news&tag=events&category=food&page=2'
    );
  });

  it('should replace a key with repeated values when given an array', () => {
    (window.location as any).search = '?tag=legacy&category=food';
    const { result } = renderHook(() => useUpdateSearchParams());

    act(() => {
      result.current({ tag: ['news', 'events'] });
    });

    expect(window.history.pushState).toHaveBeenCalledWith(
      null,
      '',
      '/products?category=food&tag=news&tag=events'
    );
  });

  it('should remove all values for an empty-array update', () => {
    (window.location as any).search = '?tag=news&tag=events&category=food';
    const { result } = renderHook(() => useUpdateSearchParams());

    act(() => {
      result.current({ tag: [] });
    });

    expect(window.history.pushState).toHaveBeenCalledWith(
      null,
      '',
      '/products?category=food'
    );
  });

  it('should remove query parameters when value is null', () => {
    const { result } = renderHook(() => useUpdateSearchParams());

    act(() => {
      result.current({ category: null });
    });

    expect(window.history.pushState).toHaveBeenCalledWith(null, '', '/products');
  });

  it('should replace history when specified', () => {
    const { result } = renderHook(() => useUpdateSearchParams());

    act(() => {
      result.current({ page: '2' }, true);
    });

    expect(window.history.replaceState).toHaveBeenCalledWith(
      null,
      '',
      '/products?category=electronics&page=2'
    );
  });
});
