# ADR 0001: micro.blog as the linklog system of record

**Status:** Accepted
**Date:** 2026-08-24

## Context

The `links` content collection on luther.io was backed by linklog.app, a bespoke NestJS/Supabase/NextJS application (~$20/mo across Supabase and deployment targets) whose only consumer was this site's feed loader. Maintaining owned infrastructure for one feature competed with the actual goal: capturing and sharing links with minimal friction, plus syndicating them to social networks (POSSE).

## Decision

Replace linklog.app with micro.blog ($5/mo, hosted at mb.luther.io) as the system of record for links. The Astro site's `linklog-loader.ts` consumes the micro.blog RSS feed (`PUBLIC_MICROBLOG_FEED`) at build time. Historical entries were imported as micro.blog posts with original dates preserved.

## Consequences

- **Rolling window**: the feed exposes ~25 recent posts; deep history lives on mb.luther.io, not luther.io.
- **Permalinks, not article links**: `/links` entries point to mb.luther.io posts; the external domain is parsed from post content.
- **No outbound webhooks** from micro.blog — site updates lag until a rebuild-trigger mechanism is built (deferred).
- **Hard to reverse**: reverting requires un-pausing Supabase and standing linklog.app back up, or building a new source. Accepted.
- **Bookmarks and bookshelves** on micro.blog are available for future phases (private in phase 1; books API needs a server-only token env var).
- Net cost saving ~$15/mo and removal of four services' maintenance burden.
