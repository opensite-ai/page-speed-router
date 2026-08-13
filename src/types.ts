// Type definitions for @page-speed/router
import { ReactNode } from 'react';

export interface UrlState {
  href: string;
  origin: string;
  protocol: string;
  host: string;
  hostname: string;
  port: string;
  pathname: string;
  search: string;
  hash: string;
}

export interface NavigateOptions {
  /**
   * Target path. May carry a query string and/or a `#fragment` — a fragment is
   * split off and treated as `anchor` (an explicit `anchor` wins).
   * Optional: `{ anchor }` alone scrolls within the current page.
   */
  path?: string;
  anchor?: string;
  replace?: boolean;
  smooth?: boolean;
  state?: any;
}

/** Options for `useAnchorScroll`. */
export interface AnchorScrollOptions {
  /** Set false to disable (e.g. behind a feature flag). Default `true`. */
  enabled?: boolean;
  /** Animate the scroll. Default `false` — a deep link should land, not glide. */
  smooth?: boolean;
  /** Offset from the top of the viewport, in pixels. */
  offset?: number;
  /** How long to wait for a target that has not rendered yet, in ms. */
  timeoutMs?: number;
}

export interface NavigationAPI {
  navigateTo: (options: NavigateOptions | string) => void;
  replace: (path: string) => void;
  reload: () => void;
}

export interface GoBackOptions {
  fallback?: string;
  delta?: number;
}

export interface GoBackAPI {
  goBack: (delta?: number) => void;
  canGoBack: boolean;
}

export type RouteParams = Record<string, string>;

/** A parsed query value: scalar for one occurrence, array for repeated keys. */
export type QueryParamValue = string | string[];

/** Parsed query parameters with backwards-compatible scalar single values. */
export type QueryParams = Record<string, QueryParamValue>;

/** Values accepted when serializing or updating query parameters. */
export type QueryParamInput =
  | string
  | number
  | boolean
  | readonly (string | number | boolean)[]
  | null
  | undefined;

/** Query parameter updates keyed by their exact wire name. */
export type QueryParamInputs = Record<string, QueryParamInput>;

export interface Route {
  path: string;
  exact?: boolean;
}

export interface RouterContextValue {
  routes?: Route[];
  initialPath?: string;
  scrollBehavior?: ScrollBehavior;
  onNavigate?: (path: string) => void;
}

export interface RouterProviderProps {
  children: ReactNode;
  initialPath?: string;
  routes?: Route[];
  scrollBehavior?: ScrollBehavior;
  onNavigate?: (path: string) => void;
}

export interface PathMatch {
  isMatch: boolean;
  params: Record<string, string>;
  path: string;
}

export type ScrollBehavior = 'smooth' | 'auto' | 'instant';

export interface ScrollOptions {
  smooth?: boolean;
  offset?: number;
}

// ─── Analytics (opt-in) ─────────────────────────────────────────────────────

export type PageViewDevice = 'mobile' | 'desktop' | 'unknown';

export interface PageView {
  /** Pathname of the viewed page */
  path: string;
  /** Pathname of the previously viewed page, null for the initial view */
  previousPath: string | null;
  /** True for the first page view after load/hydration */
  isInitial: boolean;
}

export interface UsePageViewsOptions {
  /** Set false to suspend tracking entirely (default true) */
  enabled?: boolean;
}

export interface PageViewAnalyticsPayload {
  path: string;
  /**
   * The website's UUID token (websites.token). The analytics endpoint
   * resolves websites by token even though the wire param is `website_id` —
   * never send the numeric website id here.
   */
  website_id: string;
  category: string;
  device: PageViewDevice;
  traffic_source?: string;
}

export interface PageViewAnalyticsOptions {
  /**
   * The website's UUID token (websites.token), NOT the numeric website id.
   * Tracking no-ops when absent, so consumers without a token are unaffected.
   */
  websiteToken: string | null | undefined;
  /** Analytics API origin (default https://api.dashtrack.com) */
  apiBaseUrl?: string;
  /** Page view category (default 'webpage') */
  category?: string;
  /** Set false to suspend tracking entirely (default true) */
  enabled?: boolean;
  /**
   * Inspect/extend the payload before it is sent, or return null to skip
   * reporting this particular view.
   */
  transformPayload?: (
    payload: PageViewAnalyticsPayload,
    view: PageView
  ) => PageViewAnalyticsPayload | null;
}
