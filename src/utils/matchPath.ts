import { PathMatch, Route, RouteParams } from '../types';

/**
 * Cache for compiled regex patterns to avoid recompilation
 */
const patternCache = new Map<string, RegExp>();

/**
 * Matches a pathname against a route pattern
 * @param pathname - The current pathname to match
 * @param pattern - The route pattern (e.g., '/blog/:slug')
 * @param exact - Whether to require an exact match
 * @returns Match result with extracted parameters
 */
export function matchPath(
  pathname: string,
  pattern: string,
  exact: boolean = false
): PathMatch {
  const result: PathMatch = {
    isMatch: false,
    params: {},
    path: pathname,
  };

  // Handle root path edge case
  if (pattern === '/' && exact) {
    result.isMatch = pathname === '/';
    return result;
  }

  // Get or create regex for this pattern
  const regex = getPatternRegex(pattern, exact);
  const match = pathname.match(regex);

  if (match) {
    result.isMatch = true;

    // Extract named groups as params. Captured values are URL-decoded so that
    // matchPath aligns with parseParams and with buildPath's encoding policy:
    // params are DECODED when extracted, ENCODED when built (see buildPath).
    if (match.groups) {
      const params: RouteParams = {};
      for (const key of Object.keys(match.groups)) {
        const raw = match.groups[key];
        if (raw === undefined) continue;
        try {
          params[key] = decodeURIComponent(raw);
        } catch {
          // Malformed percent-encoding (e.g. a bare '%') — keep the raw value
          // rather than throwing, so a bad URL never crashes route matching.
          params[key] = raw;
        }
      }
      result.params = params;
    }
  }

  return result;
}

/**
 * Gets or creates a regex for a route pattern
 * @param pattern - The route pattern
 * @param exact - Whether to match exactly
 * @returns Compiled RegExp
 */
function getPatternRegex(pattern: string, exact: boolean): RegExp {
  const cacheKey = `${pattern}:${exact}`;

  if (patternCache.has(cacheKey)) {
    return patternCache.get(cacheKey)!;
  }

  // Escape special regex characters except for param markers
  let regexPattern = pattern
    // Escape special characters
    .replace(/[.+*?^${}()|[\]\\]/g, '\\$&')
    // Replace :param with named capture groups
    .replace(/:(\w+)/g, '(?<$1>[^/]+)');

  // Add anchors based on exact match requirement
  if (exact) {
    regexPattern = `^${regexPattern}$`;
  } else {
    regexPattern = `^${regexPattern}`;
  }

  const regex = new RegExp(regexPattern);
  patternCache.set(cacheKey, regex);

  return regex;
}

/**
 * Extracts route parameters from a path given a pattern
 * @param pathname - The current pathname
 * @param pattern - The route pattern with parameters
 * @returns Extracted parameters
 */
export function extractParams(pathname: string, pattern: string): RouteParams {
  const match = matchPath(pathname, pattern, true);
  return match.params;
}

/**
 * Checks if a path matches any of the provided patterns
 * @param pathname - The path to check
 * @param patterns - Array of patterns to match against
 * @returns The first matching pattern and its params, or null
 */
export function findMatchingRoute(
  pathname: string,
  patterns: { path: string; exact?: boolean }[]
): PathMatch | null {
  for (const route of patterns) {
    const match = matchPath(pathname, route.path, route.exact);
    if (match.isMatch) {
      return match;
    }
  }
  return null;
}

/**
 * Builds a path from a pattern and params.
 *
 * Param values are `encodeURIComponent`-encoded (the inverse of matchPath's
 * decoding), and every occurrence of each `:key` is replaced — not just the
 * first. Replacement is boundary-safe: `:id` will not clobber `:idx` because a
 * word character (`[A-Za-z0-9_]`) may not immediately follow the key. Literal
 * suffixes such as `.html`, `-`, or `.json` are therefore substituted
 * correctly (e.g. `/file/:name.html`, `/:year-:month`, `/feed/:slug.json`),
 * matching matchPath's own `:(\w+)` param tokenization.
 *
 * @param pattern - The route pattern
 * @param params - The parameters to substitute
 * @returns The built path
 */
export function buildPath(pattern: string, params: RouteParams): string {
  let path = pattern;

  Object.entries(params).forEach(([key, value]) => {
    // Match `:key` only when it is NOT immediately followed by another word
    // character, so `:id` cannot match the `:id` prefix inside `:idx` while a
    // literal suffix like `.html`, `-`, or `.json` is still substituted.
    const token = new RegExp(`:${key}(?!\\w)`, 'g');
    path = path.replace(token, encodeURIComponent(String(value)));
  });

  return path;
}

/**
 * Sorts routes most-specific-first so that registration order no longer
 * determines which pattern wins a match. Specificity, in priority order:
 *
 *   1. Static (literal) segments beat `:param` segments — a route with more
 *      literal segments is more specific (e.g. `/blog/category/:cat` beats
 *      `/blog/:slug`).
 *   2. More segments beat fewer segments.
 *   3. Ties preserve the original registration order (stable sort).
 *
 * Applied once where routes enter the router context (see `RouterProvider`), so
 * `useParams`, `useAllParams`, `useRouteMatch`, and `findMatchingRoute` all
 * match against the ordered list without any per-loop changes. The per-route
 * `exact` flag is untouched and still honored during matching.
 *
 * @param routes - Routes in registration order
 * @returns A new array ordered most-specific-first
 */
export function sortRoutesBySpecificity(routes: Route[]): Route[] {
  const score = (path: string): { total: number; staticCount: number } => {
    const segments = path.split('/').filter(Boolean);
    let staticCount = 0;
    for (const segment of segments) {
      if (!segment.startsWith(':')) staticCount += 1;
    }
    return { total: segments.length, staticCount };
  };

  return routes
    .map((route, index) => ({ route, index, ...score(route.path) }))
    .sort((a, b) => {
      // 1. More static segments = more specific.
      if (a.staticCount !== b.staticCount) return b.staticCount - a.staticCount;
      // 2. More total segments = more specific.
      if (a.total !== b.total) return b.total - a.total;
      // 3. Stable tie-break: keep original registration order.
      return a.index - b.index;
    })
    .map(entry => entry.route);
}

/**
 * Normalizes a path by removing trailing slashes (except for root)
 * @param path - The path to normalize
 * @returns Normalized path
 */
export function normalizePath(path: string): string {
  if (path === '/') return path;
  return path.replace(/\/+$/, '');
}