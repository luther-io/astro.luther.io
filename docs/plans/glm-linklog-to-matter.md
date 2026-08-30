# LinkLog → Matter one-time backfill

**Status**: executed 2026-08-30 — 87/94 items transferred and tagged; 7 not ingestible via Matter API
**Date**: 2026-08-30
**Scope**: personal tooling — no site changes

## Context

Trial of Matter as a reading queue and potential LinkLog replacement. The linklog RSS feed
(`https://api.linklog.app/vidluther/feed`, 94 items, Feb–Aug 2026) is the source of truth; it already
feeds the site's `links` collection and the Obsidian linklog skill.

Future direction (context only, not acted on here):

- If the Matter trial succeeds, Matter may replace LinkLog as the link-saving workflow.
- micro.blog is the candidate engine for a future `/books` page on the blog (it is publish-oriented,
  which suits `/books` better than it suited `/links`).

This is deliberately disposable tooling: a one-time, idempotent backfill script, not infrastructure.

## Decisions

| Decision   | Choice                                                                     |
| ---------- | -------------------------------------------------------------------------- |
| Scope      | One-time backfill of **all** feed items (no ongoing sync)                   |
| Source     | LinkLog RSS feed (upstream truth), fetched with a browser User-Agent        |
| Status     | `queue` — evaluate Matter's queue UX before deciding archive vs queue       |
| Tag        | `linklog` on every item (provenance + filterability)                        |
| Order      | oldest → newest                                                             |
| Delivery   | committed `scripts/linklog-to-matter.mjs` + `pnpm run linklog:matter`       |
| Commit     | gated on a successful run **and** Vid's manual check in the Matter app       |

## Matter API behavior discovered during the run

These are documented because they shaped the script design and matter to the trial verdict:

- **URL canonicalization is async**: Matter strips fragments and query strings, adds/drops `www`,
  drops trailing slashes, and follows redirects — then merges the saved item into the canonical one.
  The save-time item id becomes invalid (404), which masquerades as "extraction failed." Exact-URL
  matching against the library is therefore wrong; the script matches exact → known-redirect override
  → normalized (fragment/query/www/slash-insensitive).
- **Redirect canonicalization goes far**: `docs.astro.build/en/…from-wordpress/` was stored as the
  **`/ar/` Arabic page** (locale-negotiated redirect); `kudelskisecurity.com/research/…` →
  `research.kudelskisecurity.com/2025/08/19/…`; Apple's `/en-in/` support page → locale-less
  canonical with a different path. These three are handled by `MATTER_CANONICAL_OVERRIDES` in the
  script.
- **Failed extraction = silent removal**: `POST /items` returns `201` even when background
  extraction later fails; the item is then removed from the library entirely (direct GET 404s).
  Re-saving a removed URL creates a fresh item (no dedupe against tombstones), so retries are safe.
- **Tag race**: `POST /items/{id}/tags` immediately after save can 404 while processing is under
  way. The script settles 90 s between save and tag phases instead.
- **Not ingestible via API save** (4+ attempts each): all `x.com` URLs (blocked extractor),
  `apple.com/newsroom`, `schneier.com` (this page), and two `claude.com/blog` posts (a third
  `claude.com/blog` URL succeeded — intermittent). If these matter, save them from the Matter app
  and re-run the script: it tags any present feed-URL item that lacks the tag.

## Script design (as committed)

Phased, stateless, re-runnable: (1) save items missing from the library, (2) settle for extraction +
canonicalization, (3) tag matched-but-untagged items and retry vanished ones, (4) settle and tag
recoveries, (5) final verification pass. Paced at 6.5 s per save (10/min tier), 2.5 s per tag
(30/min tier); 429s honor `Retry-After`. Exits non-zero if anything failed — re-running heals.

## Result

- 87/94 feed items in the Matter queue, tagged `linklog`.
- 7 dropped by Matter (list above) — honest trial data on Matter's API ingestion limits.

## Out of scope

Site changes, ongoing sync, Obsidian changes, new dependencies (uses existing `rss-parser`, native
fetch, `process.loadEnvFile()`).
