# Matter incremental annotation sync

**Date:** 2026-09-20
**Status:** implemented

Local `pnpm run dev` and `pnpm run build` were painfully slow, and intermittently failed
outright. Investigation found two unrelated causes with the same symptom.

---

## Problem 1 — Micro.blog build failures (resolved, no code)

The build was failing at 5–9s, before Matter's loader ever finished:

```
[microblog-bookshelves] Micro.blog /books/bookshelves request failed: connection to micro.blog timed out
Micro.blog /books/bookshelves request failed after 3 attempts: connection to micro.blog timed out.
```

Not a rate limit, and not the `microblog-loader.ts` changes in flight at the time — those only
added the `networkFailureReason` mapping that made the failure legible.

**Cause.** micro.blog takes ~250–500ms to connect. Node's `autoSelectFamilyAttemptTimeout`
(Happy Eyeballs) defaulted to **250ms**, so Node abandoned the working IPv4 connection, fell
through to micro.blog's AAAA record — unreachable on this network — and reported `ETIMEDOUT`
at ~0.27s. All three retry attempts raced the same dead address in under a second, so the 30s
retry budget never engaged. `curl` was unaffected because its Happy Eyeballs fallback is more patient.

Measured, 8 requests per config on Node v24.13.0:

| Config                  | Result      |
| ----------------------- | ----------- |
| default (250ms)         | ok=4 fail=4 |
| `attemptTimeout=2000ms` | ok=8 fail=0 |
| `autoSelectFamily=off`  | ok=8 fail=0 |

**Resolution.** Node 26 raised the default to 500ms. No application code changed.

| Node                | default `autoSelectFamilyAttemptTimeout` |
| ------------------- | ---------------------------------------- |
| v24.13.1 / v24.14.0 | 250ms                                    |
| v26.8.2 / v26.9.0   | **500ms**                                |

The fix landed in Node 26 and was **not** backported to 24.x. Cloudflare Workers Builds defaults
to Node 24.18.0, and reads `.nvmrc` — so **`.nvmrc` pinning v26.9.0 is what keeps production
deploys green**, not just local dev. CI already follows it via `node-version-file`.

Verified: 12/12 requests clean and a full green build on v26.9.0, unpatched.

## Problem 2 — Matter loader: 57s per run

Every run made **86 API requests** for 84 links: 1 tags + 1 items + one annotations request per
item. `matter-api.ts` paces every request at `MIN_INTERVAL_MS` (546ms) to stay under Matter's
120 reads/min. Measured at **57s — 84% of a 1m 8s build** — paid on every dev server start and
every build.

### Why skipping annotation fetches is safe

Matter's OpenAPI spec defines an item's `updated_at` as:

> Last change to this item or its associated data (status, reading progress, favorites, tags,
> **annotations**, or content re-extraction).

So an unchanged `updated_at` _proves_ the annotations are unchanged. This is a provable skip, not
a staleness window — no TTL to choose.

There is no bulk annotations endpoint, and `include` only accepts `markdown`, so annotations must
be fetched per item. The savings have to come from not asking at all.

### Design

Per run:

1. `listTags()` + `listItemsByTag()` — **unchanged**, 2–3 requests. Deliberately _not_ using
   `updated_since`: the full list is what proves an item still carries the `linklog` tag, so
   untagging or deleting one is still caught immediately.
2. Read the cache from `meta.get("annotation-cache")` and `JSON.parse` it. Any failure warns and
   falls back to a full sync.
3. Per item: reuse cached annotations when `cache[id].updatedAt === item.updated_at`, else fetch.
4. Validate every entry **before** touching the store — unchanged.
5. `store.clear()` and repopulate — unchanged.
6. Write the new cache, built only from items seen this run, so dropped items evict themselves.
   Written last, so a failed build never poisons the next one.

Cache shape, in the collection's `meta` store (`string → string`, hence explicit JSON):

```json
{
  "itm_96n3I": {
    "updatedAt": "2026-09-20T08:22:34Z",
    "annotations": [{ "id": "ann_HR21", "highlight": "…" }]
  }
}
```

`updatedAt` is stored verbatim as Matter sends it and compared as an exact string. A parsed `Date`
would round-trip to a different format (`…:34Z` → `…:34.000Z`) and never match.

### Results

Measured end to end, Node v26.9.0:

| Build                    | Matter requests              | Build time |
| ------------------------ | ---------------------------- | ---------- |
| Cold cache / first run   | 86 (0 reused, 84 fetched)    | 1m 10s     |
| Steady state (local)     | **2** (84 reused, 0 fetched) | **9.32s**  |
| One item changed         | 3 (83 reused, 1 fetched)     | ~10s       |
| Production (always cold) | 86                           | ~1m 10s    |

Invalidation was verified by tampering with one cached `updatedAt` in the store and confirming the
next build refetched exactly that item.

### Decisions

- **Fatal-on-failure is unchanged.** Any API failure still fails the build. The cache is only
  consulted for items the live item list just confirmed are current, so stale data is never served
  as a fallback.
- **Same code path in production.** "Fresh" means provably current, not re-downloaded. Cloudflare
  builds in a clean container so it always misses the cache and does a full sync anyway — keeping
  one path means the fast one is the one exercised daily.
- **Cold cache in production accepted.** The store lives in `node_modules/.astro/data-store.json`
  (not the `.astro/` directory, which holds generated types and a stale copy of the file), so it is
  never committed. Committing derived data would invite merge conflicts and a stale-cache-in-git
  failure mode far worse than a 57s deploy.
- **No cache version constant.** Because production never reads this cache, a schema change can
  only spoil a _local_ preview. `rm -rf node_modules/.astro` is the fix.
- **Corrupt cache falls back to a full sync**, with a warning. It costs one slow build, never
  correctness — failing hard would contradict the point of the feature.
- **Micro.blog retry budget left alone.** Node 26 removed the trigger. The budget still assumes
  slow failures rather than instant ones, which is worth remembering if it resurfaces.

### Considered and rejected

- **TTL response cache** — trades correctness for speed and needs an arbitrary staleness window,
  where `updated_at` gives the same saving with none.
- **`updated_since` on the item list** — would hide untagged and deleted links until something
  else changed them. Saves 1–2 requests out of 86.
- **Caching annotations in `store` instead of `meta`** — would mean reading entries before
  `store.clear()` and treating the display schema as cache state.
- **Offline/skip-network dev mode** — unnecessary at ~2s, and the only option here that can serve
  genuinely stale data.

## Files

- `src/lib/matter-loader.ts` — the change
- `AGENTS.md` — Node pin, and the links-collection caching contract
- `.nvmrc` — `v24.13.0` → `v26.9.0`

Validation is `pnpm run build` (type check included); the project has no test suite.
