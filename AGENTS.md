# AGENTS.md — @page-speed/router

This package is the dependency-light, SSR-safe routing layer used by OpenSite renderers. Route matching, parameter decoding, navigation, and query-shape preservation are public library contracts.

## Dynamic feed query rules

- Read `../../docs/dynamic-feeds/FEED_CONTRACT.md` before changing route/query behavior used by feeds.
- `parseQueryString` returns a string for one occurrence and an ordered `string[]` for repeated occurrences of the same exact key. Preserve repeated bare keys and bracketed keys without collapsing, deduplicating, or silently renaming them.
- `serializeParams` emits every array element as a repeated exact key. Do not add feed-specific bracket conversion here; `@page-speed/blocks` owns the canonical feed wire spelling.
- Keep these shapes intact through `useUrl`, `useParams`, `useAllParams`, `RouterProvider`, and query-update helpers. Query params override route params only at the existing merge boundary.
- Route behavior remains SSR-safe and URL values remain encoded/decoded at the established build/match boundaries.

## Verification and release boundary

- Run `pnpm test`, `pnpm lint`, and `pnpm build` for query or route changes.
- Add round-trip tests covering one value, repeated values, bare keys, bracketed keys, and route/query collisions.
- Do not npm-publish. Hand the verified branch, version impact, and consumer publish order to Jordan.
