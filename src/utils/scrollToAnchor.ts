import { isBrowser } from './ssrSafe';

/**
 * Default offset for scroll positioning (in pixels)
 * Provides a small amount of padding from the top of the viewport
 */
const DEFAULT_SCROLL_OFFSET = 20;

/**
 * How long `scrollToAnchorWhenReady` keeps waiting for a target that has not
 * rendered yet, and how often it re-checks.
 */
const DEFAULT_ANCHOR_WAIT_MS = 3000;
const ANCHOR_POLL_INTERVAL_MS = 50;

/**
 * Events that mean "the reader is driving now" — once one fires we stop waiting
 * for a pending anchor rather than yanking the viewport out from under them.
 */
const USER_SCROLL_EVENTS = ['wheel', 'touchmove', 'keydown'] as const;

/**
 * Events that mean "the destination changed" — a pending anchor belongs to the
 * navigation that started it and must not survive the next one.
 */
const NAVIGATION_EVENTS = ['popstate', 'routechange'] as const;

/**
 * The single in-flight `scrollToAnchorWhenReady` poller, if any.
 *
 * At most ONE can be pending. A poller that outlives the navigation that
 * started it wakes up on a page the reader has already left, scrolls to its own
 * stale target and (via `scrollToElement`) `replaceState`s the fragment back
 * into the address bar — i.e. the reader asks for `#contact`, waits, and lands
 * on `#services` with the URL rewritten. Newest request wins.
 */
let pendingAnchorScroll: (() => void) | null = null;

/**
 * Cancels the pending anchor poller, if one is waiting.
 *
 * Call this whenever a new navigation starts. `useNavigation().navigateTo` does
 * it for every branch; `scrollToAnchor` / `scrollToAnchorWhenReady` do it for
 * themselves. Exported for hosts that drive history directly (a capture-phase
 * link shim, a second router, `useAnchorScroll`-less apps) and need the same
 * arbitration. Safe to call any number of times, and on the server.
 */
export function cancelPendingAnchorScroll(): void {
  const cancel = pendingAnchorScroll;
  pendingAnchorScroll = null;
  if (cancel) cancel();
}

/** Strips a leading `#` and percent-decodes the fragment. */
function normalizeAnchorId(anchor: string): string {
  const raw = String(anchor ?? '').replace(/^#/, '');
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Locates an anchor target by id, tolerating ids that are invalid selectors. */
function findAnchorElement(id: string): HTMLElement | null {
  const element = document.getElementById(id);
  if (element) return element;

  try {
    return document.querySelector(
      `[id="${id.replace(/(["\\])/g, '\\$1')}"]`
    ) as HTMLElement | null;
  } catch {
    return null;
  }
}

/** Scroll without the not-found warning; reports whether a target was found. */
function tryScrollToAnchor(id: string, smooth: boolean, offset: number): boolean {
  const element = findAnchorElement(id);
  if (!element) return false;

  scrollToElement(element, smooth, offset);
  return true;
}

/**
 * Smoothly scrolls to an anchor element on the page
 * @param anchor - The ID of the element to scroll to (with or without #)
 * @param smooth - Whether to use smooth scrolling animation
 * @param offset - Offset from the top of the viewport in pixels
 * @returns `true` when a matching element was found and scrolled to
 */
export function scrollToAnchor(
  anchor: string,
  smooth: boolean = true,
  offset: number = DEFAULT_SCROLL_OFFSET
): boolean {
  if (!isBrowser()) return false;

  // This is a newer request than anything still waiting: an older poller that
  // fired after this scroll would move the viewport (and the URL) back.
  cancelPendingAnchorScroll();

  const id = normalizeAnchorId(anchor);
  if (!id) return false;

  if (tryScrollToAnchor(id, smooth, offset)) return true;

  console.warn(`[page-speed/router] Anchor element not found: #${id}`);
  return false;
}

/**
 * Scrolls to an anchor that may not exist yet.
 *
 * In a client-rendered app the anchor target is usually NOT in the DOM at the
 * moment the URL gains its hash: the browser's own anchor scroll runs against
 * an empty root on first paint, and a route change swaps the page's blocks a
 * tick (or a fetch) later. This retries until the target appears, the deadline
 * passes, or the reader starts scrolling on their own.
 *
 * Only one poller is ever pending: starting a new one cancels the previous one,
 * and any `popstate` / `routechange` after it starts cancels it too, so a slow
 * target can never hijack the scroll (or the URL) of a later navigation.
 *
 * @returns a cancel function (safe to call more than once)
 */
export function scrollToAnchorWhenReady(
  anchor: string,
  smooth: boolean = true,
  offset: number = DEFAULT_SCROLL_OFFSET,
  timeoutMs: number = DEFAULT_ANCHOR_WAIT_MS
): () => void {
  const noop = () => {};
  if (!isBrowser()) return noop;

  // Newest request wins — never let two pollers race for the viewport.
  cancelPendingAnchorScroll();

  const id = normalizeAnchorId(anchor);
  if (!id) return noop;

  // Fast path: same-page anchors are already rendered.
  if (tryScrollToAnchor(id, smooth, offset)) return noop;

  let timer: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  // Navigation events are ignored until the first poll tick: `navigateTo`
  // announces its navigation *before* starting the poller, but a caller that
  // does it in the other order must not cancel its own pending scroll.
  let navigationArmed = false;

  const stop = () => {
    if (done) return;
    done = true;
    // Only clear the registry when this poller still owns it — a caller holding
    // a stale cancel fn must not take out the poller that superseded it.
    if (pendingAnchorScroll === stop) pendingAnchorScroll = null;
    if (timer !== undefined) clearTimeout(timer);
    if (typeof window === 'undefined') return;
    USER_SCROLL_EVENTS.forEach((event) =>
      window.removeEventListener(event, stop)
    );
    NAVIGATION_EVENTS.forEach((event) =>
      window.removeEventListener(event, onNavigation)
    );
  };

  const onNavigation = () => {
    if (navigationArmed) stop();
  };

  USER_SCROLL_EVENTS.forEach((event) =>
    window.addEventListener(event, stop, { passive: true })
  );
  NAVIGATION_EVENTS.forEach((event) =>
    window.addEventListener(event, onNavigation)
  );

  const deadline = Date.now() + timeoutMs;
  const attempt = () => {
    if (done) return;
    // The environment can go away underneath a pending timer (page unload, or a
    // test runner tearing down its DOM). Bail instead of throwing.
    if (!isBrowser()) return stop();
    navigationArmed = true;
    if (tryScrollToAnchor(id, smooth, offset)) return stop();
    if (Date.now() >= deadline) {
      console.warn(`[page-speed/router] Anchor element not found: #${id}`);
      return stop();
    }
    timer = setTimeout(attempt, ANCHOR_POLL_INTERVAL_MS);
  };

  timer = setTimeout(attempt, ANCHOR_POLL_INTERVAL_MS);
  pendingAnchorScroll = stop;
  return stop;
}

/**
 * Scrolls to a specific element
 * @param element - The element to scroll to
 * @param smooth - Whether to use smooth scrolling
 * @param offset - Offset from the top in pixels
 */
function scrollToElement(
  element: HTMLElement,
  smooth: boolean,
  offset: number
): void {
  const elementPosition = element.getBoundingClientRect().top;
  const offsetPosition = elementPosition + window.pageYOffset - offset;

  // Perform the scroll
  window.scrollTo({
    top: offsetPosition,
    behavior: smooth ? 'smooth' : 'auto',
  });

  // Update URL hash without jumping
  const id = element.id;
  if (id && window.history.replaceState) {
    // Preserve existing state
    const currentState = window.history.state;
    window.history.replaceState(currentState, '', `#${id}`);
  }

  // Set focus for accessibility (after scroll completes)
  if (smooth) {
    // Wait for smooth scroll to complete (approximate)
    setTimeout(() => {
      element.focus({ preventScroll: true });

      // If element can't receive focus, add tabindex temporarily
      if (document.activeElement !== element) {
        const originalTabIndex = element.getAttribute('tabindex');
        element.setAttribute('tabindex', '-1');
        element.focus({ preventScroll: true });

        // Remove temporary tabindex on blur
        element.addEventListener('blur', () => {
          if (originalTabIndex === null) {
            element.removeAttribute('tabindex');
          } else {
            element.setAttribute('tabindex', originalTabIndex);
          }
        }, { once: true });
      }
    }, 500);
  } else {
    element.focus({ preventScroll: true });
  }
}

/**
 * Scrolls to the top of the page
 * @param smooth - Whether to use smooth scrolling
 */
export function scrollToTop(smooth: boolean = true): void {
  if (!isBrowser()) return;

  window.scrollTo({
    top: 0,
    behavior: smooth ? 'smooth' : 'auto',
  });
}

/**
 * Gets the current scroll position
 * @returns The current Y scroll position
 */
export function getScrollPosition(): number {
  if (!isBrowser()) return 0;
  return window.pageYOffset || document.documentElement.scrollTop || 0;
}