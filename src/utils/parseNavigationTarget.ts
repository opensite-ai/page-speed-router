/**
 * Splits a navigation target string into its path and anchor (hash) parts.
 *
 * `navigateTo` accepts a string shorthand, and the string callers hand it is
 * almost always a plain `href` — which may carry a fragment:
 *
 * ```
 * parseNavigationTarget('/blog/post#section')  // { path: '/blog/post', anchor: 'section' }
 * parseNavigationTarget('/blog?tag=a#section') // { path: '/blog?tag=a', anchor: 'section' }
 * parseNavigationTarget('#section')            // { anchor: 'section' }
 * parseNavigationTarget('/blog')               // { path: '/blog' }
 * parseNavigationTarget('#')                   // {}
 * ```
 *
 * Without this split the fragment was treated as part of the *path*, so the
 * hash reached the address bar (via pushState) but never reached the scroll
 * logic — the platform-wide "jump links update the URL but do not scroll" bug.
 *
 * The query string stays with the path: only the FIRST `#` separates the two,
 * matching how browsers parse a URL.
 */
export function parseNavigationTarget(target: string): {
  path?: string;
  anchor?: string;
} {
  const value = typeof target === 'string' ? target : '';
  const hashIndex = value.indexOf('#');

  if (hashIndex === -1) {
    return value ? { path: value } : {};
  }

  const path = value.slice(0, hashIndex);
  const anchor = value.slice(hashIndex + 1);

  const parsed: { path?: string; anchor?: string } = {};
  if (path) parsed.path = path;
  if (anchor) parsed.anchor = anchor;
  return parsed;
}
