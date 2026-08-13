import { useCallback, useContext } from 'react';
import {
  NavigationAPI,
  NavigateOptions,
  QueryParamInputs,
} from '../types';
import {
  cancelPendingAnchorScroll,
  scrollToAnchor,
  scrollToAnchorWhenReady,
  scrollToTop,
} from '../utils/scrollToAnchor';
import { parseNavigationTarget } from '../utils/parseNavigationTarget';
import { isBrowser } from '../utils/ssrSafe';
import { RouterContext } from '../context/RouterContext';

/**
 * Hook that provides navigation functions
 * Works outside of RouterProvider - uses browser APIs directly
 *
 * @returns Navigation API with navigateTo, replace, and reload functions
 *
 * @example
 * ```tsx
 * function MyComponent() {
 *   const { navigateTo, replace, reload } = useNavigation();
 *
 *   const handleClick = () => {
 *     navigateTo({ path: '/about' });
 *   };
 *
 *   const handleAnchorClick = () => {
 *     navigateTo({ path: '/blog', anchor: 'comments' });
 *   };
 *
 *   return (
 *     <div>
 *       <button onClick={handleClick}>Go to About</button>
 *       <button onClick={handleAnchorClick}>Go to Blog Comments</button>
 *     </div>
 *   );
 * }
 * ```
 */
export function useNavigation(): NavigationAPI {
  const context = useContext(RouterContext);
  const scrollBehavior = context?.scrollBehavior || 'smooth';

  const navigateTo = useCallback(
    (options: NavigateOptions | string) => {
      if (!isBrowser()) return;

      // Any anchor still being waited on belongs to the PREVIOUS navigation.
      // Left alive it wakes up after this one has already moved the URL, scrolls
      // to its own (now stale) target and `replaceState`s that fragment back in:
      // the reader clicks "Services", then "Contact" before the home blocks
      // mount, and lands on Services at `/#services`. Kill it first — every
      // branch below is a new destination, including the anchor-only one.
      cancelPendingAnchorScroll();

      // Handle string shorthand
      const requested: NavigateOptions =
        typeof options === 'string' ? { path: options } : options;

      // A `#fragment` inside `path` is an ANCHOR, not part of the path. Callers
      // that pass an href through (notably @page-speed/pressable, which turns a
      // same-page `href="#section"` into "/current/path#section") relied on this
      // and got a pushState that moved the address bar without ever scrolling.
      // An explicitly supplied `anchor` still wins over an embedded one.
      const fromPath = parseNavigationTarget(requested.path ?? '');
      const path = fromPath.path;
      const anchor = requested.anchor ?? fromPath.anchor;

      const {
        replace = false,
        smooth = scrollBehavior === 'smooth',
        state,
      } = requested;

      // Handle anchor-only navigation on same page
      if (!path) {
        if (anchor) scrollToAnchor(anchor, smooth);
        return;
      }

      // Build full URL
      const fullPath = anchor ? `${path}#${anchor}` : path;

      const currentPath = window.location.pathname;
      const currentSearch = window.location.search;
      const currentHash = window.location.hash;
      const newHash = anchor ? `#${anchor}` : '';
      // "Same document" covers both "/a" and "/a?q=1" while sitting on "/a?q=1",
      // so a jump link built from the current href is recognised either way.
      const samePath =
        path === currentPath || path === `${currentPath}${currentSearch}`;

      if (samePath && (anchor || currentHash !== newHash)) {
        // Same document, hash-only move: update the URL and scroll. No route
        // actually changed, so no popstate is dispatched. Re-clicking the link
        // that is already active replaces instead of stacking history entries.
        const method =
          !replace && currentHash !== newHash ? 'pushState' : 'replaceState';
        window.history[method](state || window.history.state, '', fullPath);

        if (anchor) {
          scrollToAnchor(anchor, smooth);
        }

        // Dispatch custom event
        window.dispatchEvent(
          new CustomEvent('routechange', { detail: { path: fullPath } })
        );
        return;
      }

      // Update history
      if (replace) {
        window.history.replaceState(state || null, '', fullPath);
      } else {
        window.history.pushState(state || null, '', fullPath);
      }

      // Dispatch events to trigger updates
      window.dispatchEvent(new PopStateEvent('popstate', { state }));
      window.dispatchEvent(
        new CustomEvent('routechange', { detail: { path: fullPath } })
      );

      // Handle scrolling
      if (anchor) {
        // The destination's markup renders after this tick (and may need a
        // fetch), so wait for the target instead of firing a single setTimeout(0)
        // that almost always missed.
        scrollToAnchorWhenReady(anchor, smooth);
      } else if (currentPath !== path) {
        // Scroll to top on regular navigation (different page)
        scrollToTop(smooth);
      }
    },
    [scrollBehavior]
  );

  const replace = useCallback(
    (path: string) => {
      navigateTo({ path, replace: true });
    },
    [navigateTo]
  );

  const reload = useCallback(() => {
    if (!isBrowser()) return;
    window.location.reload();
  }, []);

  return { navigateTo, replace, reload };
}

/**
 * Hook that provides a simple navigation function
 * Convenience wrapper around useNavigation
 *
 * @returns Navigate function
 */
export function useNavigate() {
  const { navigateTo } = useNavigation();
  return navigateTo;
}

/**
 * Hook that provides a function to update query parameters
 *
 * @returns Function to update query params
 */
export function useUpdateSearchParams() {
  const { navigateTo } = useNavigation();

  return useCallback(
    (params: QueryParamInputs, replace = false) => {
      if (!isBrowser()) return;

      const currentParams = new URLSearchParams(window.location.search);

      // Update or remove params
      Object.entries(params).forEach(([key, value]) => {
        if (value === null || value === undefined) {
          currentParams.delete(key);
        } else if (Array.isArray(value)) {
          currentParams.delete(key);
          value.forEach(item => currentParams.append(key, String(item)));
        } else {
          currentParams.set(key, String(value));
        }
      });

      const search = currentParams.toString();
      const newPath = `${window.location.pathname}${search ? `?${search}` : ''}`;

      navigateTo({ path: newPath, replace });
    },
    [navigateTo]
  );
}
