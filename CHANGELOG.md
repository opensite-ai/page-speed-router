# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Query parsing and hooks now preserve repeated keys as ordered arrays while retaining strings
  for keys that occur once. Query serialization and `useUpdateSearchParams` accept arrays and
  emit repeated keys without dropping unrelated repeated parameters.

## [1.2.2] - 2026-08-13

### Fixed

- **`navigateTo` now scrolls for jump links (platform-wide "anchor links change the
  URL but never scroll" bug).** A `#fragment` inside `path` was treated as part of
  the path, so `navigateTo('/blog/post#section')` — exactly what
  `@page-speed/pressable` produces for a same-page `href="#section"` — pushed the
  hash into the address bar, never scrolled, and then *scrolled to top* because
  `'/blog/post#section' !== location.pathname`. The fragment is now split off and
  handled as an anchor. An explicitly supplied `anchor` still wins over an embedded
  one, and the "same document" test also matches `pathname + search`, so a jump link
  built from the current href is recognised on a filtered/paginated URL.
- Same-document hash moves no longer dispatch a synthetic `popstate` (no route
  changed), and re-activating the hash that is already current uses `replaceState`
  instead of stacking duplicate history entries.
- Cross-page navigation to a URL with a fragment waits for the destination to render
  instead of firing a single `setTimeout(..., 0)` that almost always ran before the
  target existed.
- **A pending anchor wait can no longer hijack a later navigation.** The poller lived
  for up to 3s and was only stopped by the reader scrolling, so a second navigation
  made while it waited left it running: it then found *its* target, scrolled there and
  (via the `replaceState` inside `scrollToElement`) rewrote the fragment the newer
  navigation had just pushed — click "Services", click "Contact" before the homepage
  blocks mount, land on Services at `/#services`. Only one poller is pending at a time
  now (newest wins), `navigateTo` cancels any pending one on every branch, and a
  `popstate` / `routechange` after the poller starts cancels it too (browser
  back/forward, or a second router driving history). A pending poller also bails
  instead of throwing if the document goes away underneath it (page unload).

### Added

- `scrollToAnchorWhenReady(anchor, smooth?, offset?, timeoutMs?)` — scrolls to an
  anchor that has not rendered yet, polling until it appears, the timeout elapses,
  or the reader starts scrolling (whichever comes first). Returns a cancel function.
- `useAnchorScroll(options?)` — mount once near the app root to handle **landing on a
  deep link**. In a client-rendered app the browser's native anchor scroll runs
  against an empty root on first paint and silently does nothing; this waits for the
  target. Also handles `hashchange` (back/forward across hashes). It deliberately
  ignores `routechange`, so it never double-scrolls app-initiated hash moves.
- `parseNavigationTarget(target)` — the path/anchor split, exported for consumers
  that need the same parsing.
- `cancelPendingAnchorScroll()` — cancels the pending anchor wait. `navigateTo`,
  `scrollToAnchor` and `scrollToAnchorWhenReady` call it themselves; exported for hosts
  that drive `history` directly (a capture-phase link shim, a second router) and need
  to take part in the same arbitration.

### Changed

- `scrollToAnchor` returns `boolean` (was `void`) reporting whether a target was
  found, and percent-decodes the fragment before lookup. Purely additive for
  existing callers.
- `NavigateOptions.path` is now optional, matching the long-standing runtime
  behavior of `navigateTo({ anchor })` (anchor-only, same page).

## [1.2.0] - 2026-07-09

### Added

- `sortRoutesBySpecificity(routes)` - Orders routes most-specific-first so that
  **registration order no longer determines which pattern wins a match**.
  Static (literal) segments beat `:param` segments; more segments beat fewer;
  ties preserve the original registration order (stable). `RouterProvider`
  applies this once as routes enter the context, so `useParams`,
  `useAllParams`, `useRouteMatch`, and `findMatchingRoute` all benefit. The
  per-route `exact` flag is unaffected and still honored. Example:
  `/blog/category/:cat` now always beats `/blog/:slug` for
  `/blog/category/news`, regardless of the order the routes were registered in.

### Changed

- **`matchPath` now decodes captured params (minor behavior change).**
  Previously `matchPath` returned raw regex-captured values (e.g. `%20`, `%2F`
  left encoded); it now `decodeURIComponent`s each captured param, aligning it
  with `parseParams` and inverting `buildPath`. Malformed percent-encoding
  (e.g. a bare `%`) is tolerated — the raw value is kept rather than throwing.
  Consumers that were manually decoding `matchPath` params should stop doing so.
- `buildPath` now `encodeURIComponent`-encodes param values and replaces
  **every** occurrence of each `:key` (previously only the first, un-encoded).
  Replacement is boundary-safe, so `:id` no longer clobbers `:idx`.

Encoding policy (documented in `docs/API.md`): params are **DECODED when
extracted, ENCODED when built**.

## [1.1.0] - 2026-06-12

### Added

#### Page View Analytics (opt-in)

- `usePageViews(onPageView, options?)` - Backend-agnostic page view observer:
  fires once for the initial load and once per client-side navigation
  (`routechange` + `popstate`), with consecutive-path dedup so the double
  event dispatched by `navigateTo` and hash-only changes never double-count
- `usePageViewAnalytics(options)` - Reports page views to the DashTrack
  analytics engine (`POST /website_page_views`). Requires `websiteToken`
  (the website's UUID `token`, NOT the numeric website id); supports
  `apiBaseUrl`, `category`, `enabled`, and `transformPayload` options.
  Payload is explicitly nested under the `website_page_view` wrapper key.
  Visitor IP is derived server-side (no client-side IP lookup)
- `PageViewAnalytics` - Declarative component wrapper (renders nothing)
- `getDeviceType()` - SSR-safe device detection ('mobile' | 'desktop' | 'unknown')
- New exported types: `PageView`, `PageViewDevice`, `UsePageViewsOptions`,
  `PageViewAnalyticsPayload`, `PageViewAnalyticsOptions`

All analytics exports are fully opt-in: consumers that do not import them are
unaffected (tree-shaken away, no behavior change, no bundle growth).

## [1.0.2] - 2026-03-10

### Fixed

- Fixed ESM imports to include `.js` file extensions as required by Node.js ESM
- Added script to automatically fix import paths after TypeScript compilation
- Resolved "Cannot find module" errors in ESM environments
- Ensured all exports (useNavigation, useUrl, isBrowser, etc.) are properly accessible

## [1.0.1] - 2026-03-10

### Fixed

- Fixed CommonJS build to use proper CommonJS syntax instead of ESM
- Fixed `isBrowser` export not being available in CommonJS environments
- Replaced simple file copying with esbuild for proper CommonJS transpilation
- Fixed "Named export 'isBrowser' not found" error in Node.js CommonJS contexts

## [1.0.0] - 2026-03-10

### Added

#### Core Routing Hooks

- `useUrl()` - Get current URL information (href, pathname, search, hash, origin, host, protocol, port)
- `useNavigation()` - Programmatic navigation with smooth anchor scrolling support
- `useGoBack()` - Safe back navigation with configurable fallback path
- `useParams()` - Extract dynamic route parameters from URL patterns
- `useRouteMatch()` - Check if current path matches a route pattern

#### Utility Hooks

- `usePathname()` - Get current pathname
- `useSearchParams()` - Parse query string into object
- `useHash()` - Get current hash without #
- `useUpdateSearchParams()` - Programmatically update query parameters
- `useParam()` - Get single route parameter value
- `useAllParams()` - Get route and query params separately
- `useIsActive()` - Check if route pattern is currently active
- `useMultiMatch()` - Match against multiple route patterns
- `useNavigate()` - Simplified navigation function
- `useBack()` - Simplified back navigation
- `useGoForward()` - Forward navigation

#### Components

- `RouterProvider` - Optional context provider for dynamic routes and configuration
- Most hooks work without provider (direct browser API access)

#### Utilities

- `matchPath()` - Match paths against route patterns
- `buildPath()` - Build paths from patterns and parameters
- `scrollToAnchor()` - Smooth scroll to anchor elements with offset support
- `scrollToTop()` - Scroll to page top
- `parseQueryString()` - Parse query strings into objects
- `serializeParams()` - Serialize objects to query strings
- `parseParams()` - Extract route params from patterns
- `normalizePath()` - Normalize URL paths
- SSR helper functions (`isBrowser()`, `isSSR()`, `ssrSafe()`, `browserOnly()`)

### Features

- **Ultra-lightweight**: 2.94 KB minified + gzipped
- **SSR-compatible**: Built for server-side rendering with proper hydration
- **Tree-shakable**: Import only what you need
- **Native browser APIs**: Uses History API and window.location
- **Zero dependencies**: Only React as peer dependency
- **TypeScript support**: Full type safety with exported types
- **Smooth scrolling**: Automatic anchor detection and smooth scrolling
- **Rails integration**: Works with Rails 7+ entry points
- **CDN-ready**: UMD build available for CDN deployment

### Performance

- Bundle size: < 3KB gzipped (achieved: 2.94 KB)
- Tree-shakable architecture for optimal bundle sizes
- Optimized for Core Web Vitals
- 60fps smooth scrolling animations
- Memoized route matching for performance
- No unnecessary re-renders

---

## License

[BSD-3-Clause](https://github.com/opensite-ai/page-speed-router/LICENSE) © [OpenSite AI](https://opensite.ai)
