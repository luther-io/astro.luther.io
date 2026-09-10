# Matter-backed links: implementation plan

Status: ready for execution. This captures the decisions agreed with Vid on 2026-09-09.

## Outcome and scope

Replace Linklog RSS as the source of the existing Astro `links` collection with Matter's public API.
At build time, fetch items tagged `linklog` and their annotations. Render the links on the homepage,
`/links/`, and the combined RSS feed, including Vid's comments and their associated quotations.

Keep the static Astro architecture, existing navigation, external link destinations, and pagination.
This is a data-source and content-model change, not a redesign or a new collection of local articles.

Read `AGENTS.md` before starting. Use TypeScript, pnpm, oxlint, and oxfmt. Follow the installed
GitButler skill for version control. Do not commit, push, open a PR, deploy, or mutate Matter unless
separately instructed. Implement and validate the change locally.

## Settled behavior

| Concern             | Decision                                                                                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Publication         | An item must have the `linklog` tag. A highlight alone does not publish it.                                                                   |
| Reading status      | Do not restrict to the queue. Tagged items remain eligible regardless of inbox, queue, or archive status.                                     |
| Removal             | Removing the tag or deleting the item removes the link on the next successful build.                                                          |
| Date                | Map Matter's item `updated_at` to the existing `date` field. Label link dates “Updated.” Display and RSS `pubDate` only.                      |
| Ordering            | Links follow Matter's queue order (`inbox_position`, then `library_position`), never date. Superseded date ordering on 2026-09-10.            |
| Combined feed       | Dates decide where articles fall among the links; the link slots are then filled in queue order. Homepage and combined RSS share this order.  |
| Date changes        | Reading, tagging, or annotation edits change the displayed date but do not move the link.                                                     |
| Historical dates    | Do not preserve original Linklog dates. This supersedes the earlier preservation proposal.                                                    |
| Fetching            | Fetch directly during Astro content loading; no separate manual sync step.                                                                    |
| Persistence         | No committed snapshots, date registry, database, or cross-build cache dependency.                                                             |
| Annotations         | Fetch highlights and attached notes. Public rendering includes nonblank notes and their associated highlights.                                |
| Bare highlights     | Retain them in collection data if useful, but do not render them in this first version. They do not qualify an untagged item for publication. |
| Links without notes | Still publish when tagged; show the ordinary link metadata and available excerpt.                                                             |
| Failure             | After bounded retries, incomplete or failed Matter fetching fails the build. Never deploy a partial result as success.                        |

The later suggestion “tagged OR highlighted” was proposed but not approved. Do not implement it.
Vid explicitly deferred the investigation into highlights on feed items that were never queued.

## Current repository integration points

- `src/lib/linklog-loader.ts`: custom loader fetching `PUBLIC_LINKBLOG_FEED`. It only upserts entries
  and currently logs fetch errors without failing. Both behaviors need changing for Matter.
- `src/content.config.ts`: wires the `links` loader and its Zod schema.
- `src/lib/feed.ts`: maps links and original articles into `FeedItem` and sorts by date.
- `src/components/FeedList.astro`: shared listing UI and link descriptions/dates.
- `src/pages/[...page].astro` and `src/pages/links/[...page].astro`: paginated consumers.
- `src/lib/rss.ts`: shared RSS mapping; `getLinkItems()` feeds `getAllItems()`.
- `src/pages/rss.xml.ts`: combined feed. Keep its endpoint and identity.
- `src/pages/articles/rss.xml.ts`: writing-only feed; keep Matter links out of it.
- `scripts/linklog-to-matter.mjs`: existing import utility. Do not run it: it writes to Matter.
  Leave this utility and its package command intact; importing/reconciling old links is outside scope.

The local `.env` already contains `MATTER_API_TOKEN`; it was successfully used for read-only checks.
Never print its value, copy it into documentation, or use a `PUBLIC_` variable for this secret.

## API facts and evidence

Base URL: `https://api.getmatter.com/public/v1`. Authenticate GET requests with a Bearer token.

- [List tags](https://docs.getmatter.com/api/tags/list): paginated tags, with tag IDs and names.
- [List items](https://docs.getmatter.com/api/items/list): supports a tag **ID** filter,
  `status=all`, `limit=100`, and cursor pagination. Do not pass the tag name as the ID.
- [Item schema](https://docs.getmatter.com/api/items/get): includes `updated_at`, excerpt, URL,
  title, source metadata, reading status, and tags. No item-level saved/added timestamp is exposed.
- [Annotations](https://docs.getmatter.com/api/annotations/list): GET
  `/items/{item_id}/annotations`, also paginated. `text` is the highlighted passage; `note` is the
  attached comment and can be null. Annotations have their own creation/update timestamps.
- [Rate limits](https://docs.getmatter.com/api/rate-limits): currently 120 reads/minute and a
  5-request/second burst ceiling. Respect rate-limit headers and `Retry-After`.

Verified example: item `itm_92VpY`, “On the Navier-Stokes Millennium Prize Problem,” URL
`https://simonwillison.net/2026/Sep/8/on-navier-stokes/`, returned tag `linklog` and annotation
`ann_HOIu` containing both highlighted text and a written note. Use it for a read-only smoke check
if still present. Live IDs/counts are observations, never constants to bake into the implementation.

An article-level note on that same item was not exposed by the public item/annotations endpoints;
adding a note to a highlight was exposed. Do not promise support for standalone article notes.
The Orwell example had a highlight and no tag, but was in the queue; it did not establish support
for feed-only highlights. That investigation is deferred.

## Content contract

Keep `links` as the collection name. Use the Matter item ID as the Astro entry ID and preserve the
existing fields so route consumers need minimal changes. A suitable normalized data shape is:

```ts
interface LinkAnnotation {
  id: string;
  highlight: string;
  note?: string;
}

interface MatterLink {
  title: string;
  url: string;
  domain: string;
  description?: string;
  date: Date;
  source?: string;
  annotations: LinkAnnotation[];
}
```

Map title and URL from the item; derive domain from its HTTP(S) URL, removing a leading `www.`.
Map `excerpt` to optional `description`, `updated_at` to `date`, and author name or site name to
optional `source`. Normalize absent/null annotations and optional strings appropriately. The
annotations endpoint must still return a valid complete list; a missing results array is not an
empty success. Do not synthesize dates using the current build time or infer dates from position IDs.

Implement the shape in the collection's Zod schema, with `annotations` defaulting to `[]`.
Prefer inferred/shared types over independently maintained copies of the same interface.
Validate external responses at runtime. Invalid required metadata, invalid dates/URLs, or malformed
pagination must produce a clear build error rather than silently dropping entries.

## Implementation sequence

### 1. Implement the read-only Matter loader

Create `src/lib/matter-loader.ts`, with a small TypeScript API helper if separating request handling
improves clarity. Use the existing native fetch/runtime and Zod tooling; no new SDK is needed.

1. Read the private token in build-only code using an Astro-supported environment access pattern.
   Missing credentials must fail clearly. Avoid importing secret-bearing code into browser scripts.
2. Fetch all tag pages and resolve the tag named `linklog` (case-insensitive, matching the importer).
   Never hardcode the observed tag ID. A successful complete response with no such tag means no
   eligible links; do not fall back to the whole library.
3. Fetch all item pages for that tag ID, explicitly using `status=all` and `limit=100`.
   Recheck tag membership locally. Do not add an extra content-type or favorite filter.
4. Fetch all annotation pages for every eligible item. Do not request full article markdown.
5. Normalize and validate the complete result in memory. Deduplicate repeated item/annotation IDs
   from pagination and order annotations consistently by creation time, then ID. Keep each note
   attached to its own highlighted passage.
6. Only after all requests and validation succeed, replace the collection store contents using the
   supported Astro loader APIs. Clear stale entries, including old Linklog IDs and removed Matter
   items. Set each entry's digest from all normalized fields, including annotations.

Follow cursors until `has_more` is false. Detect missing/repeated cursors and fail instead of looping
or silently truncating at an arbitrary page cap. A complete empty set is valid and must clear stale
entries. Do not treat an API error as an empty set.

Use a shared request scheduler that respects both sustained and burst limits; a simple sequential
client with paced request starts is acceptable at the current scale. Set request timeouts. Retry
429 responses according to `Retry-After`, and transient network/5xx errors with bounded backoff.
Fail immediately for authentication/permission errors. Bound total retry attempts and waits; if a
required wait exceeds the chosen retry budget, fail rather than retrying sooner than instructed.
Log useful operation/status information without credentials or raw private response bodies.

Astro's ordinary content store is fine as a build artifact, but it is never authoritative. Every build
must perform a complete fetch; cached entries must not turn a failed refresh into a successful build.

### 2. Wire the collection and public rendering

Switch `links` to the Matter loader and remove the obsolete Linklog loader when no longer referenced.
Pass annotations through the link mapping in `src/lib/feed.ts`; original articles need no annotations.

In `FeedList.astro`, retain the current title, external URL, domain, and available excerpt. Label dates
as “Updated” for links only. For annotations with a nonblank note, render the highlight as a semantic
`blockquote` and the note as Vid's commentary, visually distinct from the publisher's excerpt.
Preserve useful line breaks and use escaped text, not raw HTML or unsanitized Markdown.
Show all qualifying pairs in a stable order. Bare highlights remain unrendered under the agreed rule.

Use the site's current styles and maintain a readable mobile layout for long notes/quotations.
No new detail routes, client-side API requests, or client-side authentication are needed.

### 3. Keep RSS aligned

Update `getLinkItems()` in `src/lib/rss.ts` to include the same comment/quotation pairs as the site.
A plain-text description assembled from the excerpt and clearly labelled quotation/commentary is
sufficient; use the RSS library's escaping rather than manually injecting untrusted XML/HTML.
Keep outbound links, existing feed routes, and writing-only feed behavior intact.
Use Matter `updated_at` for the existing RSS `pubDate`, as agreed for ordering. Avoid unnecessarily
changing URL-based RSS item identity when changing Astro collection IDs.

### 4. Handle empty data and build configuration

Ensure `/links/` still renders a valid empty state when there are zero eligible items. Inspect Astro's
empty pagination behavior; an unreachable `page.total === 0` branch is not sufficient. Replace the
current “feed fetch failed” message with neutral empty-state text, since failures now stop builds.
The homepage should still show original articles, and RSS should contain writing only in this case.

Vid says the site builds in GitHub Actions. At planning time this checkout contains only
`.github/workflows/lint-and-format.yml`; it does not run a build or deployment. Locate the actual
build configuration before changing CI. Wire `MATTER_API_TOKEN` from a GitHub Actions secret into
the existing build job if that workflow is available. Never copy the local token into a YAML file.
Do not invent a deployment workflow or schedule. If the real workflow is outside the checkout,
document the precise environment requirement in the implementation handoff.

The deployment must run only after a successful build; no `continue-on-error` or unconditional
deployment of partial output. A failed build preserves the existing deployed site only when this
pipeline condition is satisfied. Missing remote secret configuration is a rollout prerequisite,
not a reason to weaken loader failures.

Update `AGENTS.md` and relevant setup documentation: Matter is now the links source, the token is
required at build time, dates mean last updated, tag removal is reflected on rebuild, and API failures
are fatal. `PUBLIC_LINKBLOG_FEED` is no longer required by the site build. Leave unrelated historical
posts and the importer intact; do not remove `rss-parser` while the importer still depends on it.

## Validation and acceptance

This repository has no test suite. Do not introduce a new test dependency or framework just for this
change. Use focused mocked-fetch/store checks through a temporary TypeScript harness if needed,
plus the existing project checks. If a test suite has been added by implementation time, follow it
(Vitest, never Jest).

Verify these behaviors without altering Vid's Matter data:

| Scenario                                                                             | Expected result                                                                          |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Tagged item with a highlight and note                                                | Link appears on homepage, `/links/`, and combined RSS with the paired quotation/comment. |
| Tagged item with no annotations or only a bare highlight                             | Link remains visible with metadata/excerpt; no empty note UI or bare quotation.          |
| Untagged item with highlights                                                        | Excluded. The unapproved “tag OR highlight” rule is absent.                              |
| Tagged inbox/queue/archive items                                                     | All eligible; no queue-only filter.                                                      |
| Updated item or edited note                                                          | New text/date appears on the next build; old content is replaced.                        |
| Removed tag/item in a second mocked load                                             | Old entry disappears even with a prepopulated store.                                     |
| No matching tag or zero tagged items                                                 | Successful empty collection, valid `/links/`, writing still available.                   |
| Multiple item/annotation pages                                                       | All pages included, including notes on later annotation pages.                           |
| Missing token, 401, exhausted 429/5xx retries, malformed data, or later-page failure | Nonzero build/load failure; no successful partial replacement or stale fallback.         |
| Text containing HTML/XML characters, multiline notes, long quotations                | Readable escaped site output and parseable RSS; no script execution.                     |
| Writing-only RSS and original articles                                               | Existing content, dates, and destinations preserved.                                     |

Run `pnpm run fmt:check`, `pnpm run lint`, and `pnpm run build`, formatting the changed files first
with the existing formatter. Use the local private token for a live build smoke check. Inspect the
generated homepage, `/links/`, and RSS, including a mobile-width preview. Verify the token is absent
from `dist/` with a check that reports only pass/fail and never prints the token.

Use synthetic fixtures for empty data, removals, pagination, and failures. Do not delete tags, edit
notes, or otherwise modify the live library to test those paths. Report any pre-existing build/check
failures separately from this change, and list deployment configuration still required.

## Deferred work

- Publishing based solely on highlights, with or without the `linklog` tag.
- Discovering or supporting highlights on feed-only articles absent from the public item list.
- Standalone article notes outside highlight annotations.
- Scheduled rebuilds, webhooks, incremental sync, and persistent caches.
- Restoring original Linklog dates, reimporting missing historical items, or URL reconciliation.
- Changing the accepted `updated_at` ordering policy unless Vid later reports a problem.
