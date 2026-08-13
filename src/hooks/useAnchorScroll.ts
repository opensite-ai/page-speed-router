import { useEffect } from 'react';
import type { AnchorScrollOptions } from '../types';
import {
  scrollToAnchor,
  scrollToAnchorWhenReady,
} from '../utils/scrollToAnchor';
import { isBrowser } from '../utils/ssrSafe';

/**
 * Scrolls to the URL's hash target for the two cases the browser cannot handle
 * on its own in a client-rendered app:
 *
 *  1. **Landing on a deep link.** The document the server sends has an empty
 *     app root, so the browser's native anchor scroll runs before the target
 *     exists and silently does nothing. This waits for the target to render.
 *  2. **A hash change the app did not initiate** (back/forward across a
 *     hashchange, or a hash set on `window.location`).
 *
 * Hash moves the app itself performs go through `useNavigation().navigateTo`,
 * which scrolls directly — this hook deliberately does not listen for
 * `routechange`, so it never double-scrolls those.
 *
 * Mount it once, near the root of the app:
 *
 * ```tsx
 * function App() {
 *   useAnchorScroll();
 *   return <Routes />;
 * }
 * ```
 */
export function useAnchorScroll(options: AnchorScrollOptions = {}): void {
  const { enabled = true, smooth = false, offset, timeoutMs } = options;

  // Initial deep link — runs once, and cancels itself if the reader scrolls.
  useEffect(() => {
    if (!enabled || !isBrowser()) return;

    const hash = window.location.hash;
    if (!hash || hash === '#') return;

    return scrollToAnchorWhenReady(hash, smooth, offset, timeoutMs);
    // Intentionally mount-only: re-running on option changes would re-scroll a
    // reader who has already moved down the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!enabled || !isBrowser()) return;

    const handleHashChange = () => {
      const hash = window.location.hash;
      if (!hash || hash === '#') return;
      scrollToAnchor(hash, smooth, offset);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [enabled, smooth, offset]);
}
