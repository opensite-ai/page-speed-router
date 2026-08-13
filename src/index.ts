/**
 * @page-speed/router
 * Lightweight SSR-compatible routing for the PageSpeed ecosystem
 */

// Context & Provider
export { RouterProvider } from './context/RouterProvider';
export { RouterContext } from './context/RouterContext';

// Core Hooks
export {
  useUrl,
  usePathname,
  useSearchParams,
  useHash,
} from './hooks/useUrl';

export {
  useNavigation,
  useNavigate,
  useUpdateSearchParams,
} from './hooks/useNavigation';

export { useAnchorScroll } from './hooks/useAnchorScroll';

export {
  useGoBack,
  useBack,
  useGoForward,
} from './hooks/useGoBack';

export {
  useParams,
  useParam,
  useAllParams,
} from './hooks/useParams';

export {
  useRouteMatch,
  useIsActive,
  useMultiMatch,
} from './hooks/useRouteMatch';

// Analytics (opt-in — tree-shaken away unless imported)
export { usePageViews } from './analytics/usePageViews';
export {
  usePageViewAnalytics,
  PageViewAnalytics,
} from './analytics/usePageViewAnalytics';
export { getDeviceType } from './analytics/getDeviceType';

// Utilities
export {
  scrollToAnchor,
  scrollToAnchorWhenReady,
  cancelPendingAnchorScroll,
  scrollToTop,
  getScrollPosition,
} from './utils/scrollToAnchor';

export { parseNavigationTarget } from './utils/parseNavigationTarget';

export {
  matchPath,
  extractParams,
  findMatchingRoute,
  buildPath,
  normalizePath,
  sortRoutesBySpecificity,
} from './utils/matchPath';

export {
  parseParams,
  serializeParams,
  parseQueryString,
  mergeParams,
  validateParams,
} from './utils/parseParams';

export {
  isBrowser,
  isSSR,
  ssrSafe,
  browserOnly,
  safeWindow,
} from './utils/ssrSafe';

// Types
export type {
  UrlState,
  NavigateOptions,
  AnchorScrollOptions,
  NavigationAPI,
  GoBackOptions,
  GoBackAPI,
  RouteParams,
  QueryParamValue,
  QueryParams,
  QueryParamInput,
  QueryParamInputs,
  Route,
  RouterContextValue,
  RouterProviderProps,
  PathMatch,
  ScrollBehavior,
  ScrollOptions,
  PageView,
  PageViewDevice,
  UsePageViewsOptions,
  PageViewAnalyticsPayload,
  PageViewAnalyticsOptions,
} from './types';
