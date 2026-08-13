import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  cancelPendingAnchorScroll,
  scrollToAnchor,
  scrollToAnchorWhenReady,
} from './scrollToAnchor';

function mountTarget(id: string, top = 500): HTMLElement {
  const el = document.createElement('h2');
  el.id = id;
  el.getBoundingClientRect = () => ({ top }) as DOMRect;
  el.focus = vi.fn();
  document.body.appendChild(el);
  return el;
}

function expectedTop(top: number, offset = 20): number {
  return top + (window.pageYOffset || 0) - offset;
}

describe('scrollToAnchor', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('scrolls to the target and reports success', () => {
    mountTarget('section-one');

    expect(scrollToAnchor('#section-one', false)).toBe(true);
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: expectedTop(500),
      behavior: 'auto',
    });
  });

  it('accepts an id with or without the leading hash', () => {
    mountTarget('section-one');

    expect(scrollToAnchor('section-one', false)).toBe(true);
  });

  it('decodes a percent-encoded fragment', () => {
    mountTarget('café-notes');

    expect(scrollToAnchor('#caf%C3%A9-notes', false)).toBe(true);
  });

  it('reports failure (and warns) when the target does not exist', () => {
    expect(scrollToAnchor('#nope', false)).toBe(false);
    expect(console.warn).toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('ignores an empty fragment', () => {
    expect(scrollToAnchor('#', false)).toBe(false);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});

describe('scrollToAnchorWhenReady', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('scrolls synchronously when the target already exists', () => {
    mountTarget('ready-now');

    scrollToAnchorWhenReady('#ready-now', false);

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: expectedTop(500),
      behavior: 'auto',
    });
  });

  it('waits for a target that renders after the call', () => {
    vi.useFakeTimers();

    scrollToAnchorWhenReady('#renders-later', false);
    expect(window.scrollTo).not.toHaveBeenCalled();

    vi.advanceTimersByTime(200);
    expect(window.scrollTo).not.toHaveBeenCalled();

    mountTarget('renders-later', 300);
    vi.advanceTimersByTime(100);

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: expectedTop(300),
      behavior: 'auto',
    });
  });

  it('gives up (and warns once) after the timeout', () => {
    vi.useFakeTimers();

    scrollToAnchorWhenReady('#never', false, 20, 500);
    vi.advanceTimersByTime(5000);

    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('stops waiting once the reader scrolls', () => {
    vi.useFakeTimers();

    scrollToAnchorWhenReady('#late', false);
    window.dispatchEvent(new Event('wheel'));

    mountTarget('late');
    vi.advanceTimersByTime(1000);

    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('can be cancelled by the caller', () => {
    vi.useFakeTimers();

    const cancel = scrollToAnchorWhenReady('#cancelled', false);
    cancel();
    cancel(); // idempotent

    mountTarget('cancelled');
    vi.advanceTimersByTime(1000);

    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});

// Regression: a pending poller used to outlive the navigation that started it.
// It waits up to 3s, and on success `scrollToElement` also does
// `replaceState(state, '', '#id')` — so a poller from navigation N could scroll
// to (and re-address) its own target after navigation N+1 had already moved on.
describe('pending anchor arbitration', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
  });

  afterEach(() => {
    cancelPendingAnchorScroll();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('lets the newest request supersede a pending one', () => {
    scrollToAnchorWhenReady('#first', false);
    vi.advanceTimersByTime(200);

    scrollToAnchorWhenReady('#second', false);

    mountTarget('first', 300);
    mountTarget('second', 800);
    vi.advanceTimersByTime(1000);

    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: expectedTop(800),
      behavior: 'auto',
    });
  });

  it('does not let a stale cancel fn take out the poller that replaced it', () => {
    const cancelFirst = scrollToAnchorWhenReady('#first', false);
    scrollToAnchorWhenReady('#second', false);

    cancelFirst(); // the first caller cleaning up after itself, late

    mountTarget('second', 800);
    vi.advanceTimersByTime(1000);

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: expectedTop(800),
      behavior: 'auto',
    });
  });

  it('is cancelled by cancelPendingAnchorScroll()', () => {
    scrollToAnchorWhenReady('#pending', false);

    cancelPendingAnchorScroll();
    cancelPendingAnchorScroll(); // idempotent

    mountTarget('pending');
    vi.advanceTimersByTime(1000);

    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('is cancelled by a synchronous scrollToAnchor for a different target', () => {
    scrollToAnchorWhenReady('#late', false);
    mountTarget('now', 100);

    expect(scrollToAnchor('#now', false)).toBe(true);

    mountTarget('late', 900);
    vi.advanceTimersByTime(1000);

    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: expectedTop(100),
      behavior: 'auto',
    });
  });

  it.each(['popstate', 'routechange'])(
    'is cancelled by a later %s (back/forward, or another router)',
    (eventType) => {
      scrollToAnchorWhenReady('#late', false);
      vi.advanceTimersByTime(50); // first poll tick — now navigation-aware

      window.dispatchEvent(new Event(eventType));

      mountTarget('late', 900);
      vi.advanceTimersByTime(1000);

      expect(window.scrollTo).not.toHaveBeenCalled();
    }
  );

  it('ignores navigation events fired in the same tick it started (no self-cancel)', () => {
    // A caller that pushes state and announces it AFTER starting the poller
    // (the reverse of navigateTo's order) must not cancel its own scroll.
    scrollToAnchorWhenReady('#late', false);
    window.dispatchEvent(new Event('routechange'));

    mountTarget('late', 900);
    vi.advanceTimersByTime(1000);

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: expectedTop(900),
      behavior: 'auto',
    });
  });
});
