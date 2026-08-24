# micro.blog linklog migration

**Date:** 2026-08-24
**Status:** Phase 1 (cutover) — in progress
**Model:** ox-alpha

## Context

luther.io's `links` collection was fed by linklog.app — Vid's bespoke linklog (NestJS + Supabase + NextJS on Netlify/AWS AppRunner, ~$20/mo). Posting triggered a webhook that rebuilt the static Astro site. micro.blog already provides link posting, bookmarks, bookshelves, and cross-posting (POSSE) to Mastodon/Bluesky/Threads for $5/mo.

## Decision

micro.blog (hosted at **mb.luther.io**, $5 tier) becomes the system of record for links. luther.io's `links` collection consumes the micro.blog RSS feed (`PUBLIC_MICROBLOG_FEED`). Bookmarks on micro.blog are private capture and do not surface on luther.io (phase 1). Long-form writing stays in Astro.

Migration of the 95 historical linklog entries into micro.blog posts completed via micro.blog's RSS feed import; original dates preserved (verified back to 2026-02-05 via mb.luther.io archive pages).

## Accepted trade-offs

- **Rolling window**: the micro.blog feed exposes ~25 most recent posts. Older entries remain browsable at mb.luther.io/archive/ only. Rejected alternative: authenticated micro.blog API fetch at build time (token management not worth it for a firehose page).
- **Permalink link targets**: feed items link to mb.luther.io permalinks, not the external article (the feed does not carry the external URL as a field). `domain` is parsed from links inside the content HTML, falling back to `mb.luther.io`.
- **No rebuild webhook**: micro.blog has no outbound webhooks. The linklog.app webhook dies with it; new links appear only when a build runs (code push). Rebuild-trigger automation (cron → Cloudflare deploy hook) deferred — Vid researching options.
- **Title-less posts are skipped** by the loader, so future personal notes (no title) stay off luther.io without category discipline.

## Loader changes (`src/lib/linklog-loader.ts`)

- Reads `PUBLIC_MICROBLOG_FEED`; `PUBLIC_LINKBLOG_FEED` kept commented in `.env` for rollback.
- `url` = feed item `<link>` (mb.luther.io permalink); `domain` = external domain from first non-micro.blog `href` in content, else `mb.luther.io`; `description` = HTML-stripped content; ids from `<guid>` (stable).

## Execution order

1. Loader rewrite + env swap (this change).
2. AGENTS.md updates (env table, collection table, gotchas); `about.mdx` linkblog.app past tense.
3. `pnpm run fmt` + `pnpm run build`; verify `/links`, homepage feed, `rss.xml`, links OG locally.
4. Deploy; verify production.
5. Only after production verifies: final Supabase export, then pause the Supabase project (~$15/mo net saving). Rollback before this step = uncomment `PUBLIC_LINKBLOG_FEED` and redeploy.

## Deferred (future phases)

- Rebuild-trigger automation (Vid's research: GH Actions cron or Cloudflare Worker cron → deploy hook).
- `/books` section (reading / want-to-read / read) backed by micro.blog books API (`GET /books/bookshelves`, Bearer token — must be a non-`PUBLIC_` env var).
- Surfacing bookmarks via the authenticated bookmarks JSON API.
- Cross-post network setup in micro.blog UI (Bluesky, Mastodon).

## Related

- ADR: `docs/adr/0001-microblog-as-linklog-system-of-record.md`
