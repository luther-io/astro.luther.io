# luther.io 2027 redesign — ISA

## Ideal State

luther.io has a new look for 2027: a white page, serif editorial headings, sans-serif
navigation and metadata, cobalt links and focus rings, light borders. The nav is
Articles · Photos · Books · About everywhere. Every post type the Micropub CMS publishes
(articles, photos, notes, replies, bookmarks) has a layout made for it, not a generic row.

The homepage opens with a short intro, then the newest article and the newest photo post
side by side, then a mixed Latest stream of everything, newest first. Articles read in one
comfortable column with room for wide figures and a contents rail when the piece is long
enough. Photo posts show each frame whole; galleries let you step through frames, enlarge
them, and see that frame's camera details once the CMS supplies them. Every page has a
1200 × 630 share card in the same style. The retired AstroWP demo and its project entry are
gone, and the codebase carries nothing that existed only to keep them alive. No other URL
or feed breaks, and every retired URL redirects somewhere useful.

Design reference: the MagicPath handoff (`mpath/luther-io-handoff/`, not committed; project
`481432597881323520`, revisions in its `magicpath-revisions.json`).

## Constraints

- Static Astro output only; no server runtime, no client framework. Gallery is plain JS + `<dialog>`.
- Existing URLs and feeds keep working; anything retired gets a `_redirects` entry.
- Ships as one cutover from a single branch, built page by page; `pnpm run build`, `fmt:check`,
  `lint` and `node --test scripts/test-cms-site.ts` pass before merge.
- The redesign does not wait on CMS work. EXIF and resized images arrive later via a loader update.
- The site parses no EXIF and does no geocoding itself; photo metadata comes from CMS post data.
- The photo panel never prints GPS coordinates. Stripping GPS from files is out of scope
  (separate CMS spike).
- Light theme only.

## Decisions

- 2026-12-09 — Why: a new look for 2027, and the current design can't present the CMS's new
  post types well.
- 2026-12-09 — Build page by page on one branch, one public cutover — small reviewable steps
  without a mixed-style live site.
- 2026-12-09 — Projects, Bookmarks, Notes, Replies, GitHub, RSS leave the nav and move to the
  footer; all pages kept and restyled.
- 2026-12-09 — No pinning: feature slots always show the newest article and newest photo post
  (handoff text was wrong).
- 2026-12-09 — Notes appear in Latest automatically when any exist; empty types are omitted.
- 2026-12-09 — EXIF and resized images (fixed widths for `srcset`) are the CMS's job; the loader
  is updated when the CMS ships them. Until then the panel is hidden and originals load lazily.
- 2026-12-09 — Location removed from the photo panel: OutPost sends no `location`, and post text
  isn't parsed.
- 2026-12-09 — Fonts: Source Serif 4 (headings, OG titles) + Archivo (nav, metadata), self-hosted.
- 2026-12-09 — Articles index becomes one year-grouped page; `/articles/N/` redirect to
  `/articles/`. Photos index and homepage keep 10-per-page pagination.
- 2026-12-09 — Six handoff OG patterns replace all existing cards; notes use the reply/text
  treatment, project details use the article pattern.
- 2026-12-09 — Defaults: contents rail at ≥3 `h2`; per-post hashed accent colours dropped;
  handoff bundle in `mpath/` not committed.
- 2026-12-09 — AstroWP removed entirely: the `/astrowp/` demo, its OG endpoint, WordPress types
  and card, the `astrowp` project entry, the About page link, `PUBLIC_WP_API_URL`, the legacy
  colour aliases and the sitemap filter. `/astrowp/*` and `/projects/astrowp/` 301 to
  `/projects/`. Replaces the earlier "astrowp stays on old styles" default.
- 2026-12-09 — Playwright added as a dev dependency for the overflow, gallery and screenshot
  checks. Each page slice compares Playwright screenshots against the MagicPath references at
  desktop and 390 px; no separate human design review before cutover.
- 2026-12-09 — The EXIF panel and resized images wait for the CMS to send them; added ISC-37 for
  resized images, which no criterion covered.

## Ideal State Criteria

Shell

- **ISC-1** — Every page's primary nav is exactly Articles, Photos, Books, About, in that order —
  eval: assert: scan `dist/**/*.html` nav links.
- **ISC-2** — Footer links Projects, Bookmarks, Notes, Replies, GitHub and RSS on every page —
  eval: assert: scan `dist`.
- **ISC-3** — Headings render in Source Serif 4, nav/metadata in Archivo, links and focus in
  cobalt, page ground white — eval: judge: Playwright screenshots vs the MagicPath references at
  desktop and 390 px.
- **ISC-4** — No page has horizontal overflow at 390 px or 320 px — eval: test: Playwright
  `scrollWidth <= clientWidth` across one page per template.
- **ISC-5** — All interactive elements are reachable by keyboard with a visible focus ring —
  eval: question set: tab through home, article, gallery, photos index.

Home and Latest

- **ISC-6** — The article feature shows the newest published article (local or CMS) — eval:
  test: `test-cms-site.ts`.
- **ISC-7** — The photo feature shows the newest published photo post with its cover and photo
  count — eval: test.
- **ISC-8** — A feature slot is omitted when its type has no published items — eval: test:
  fixture with zero photos.
- **ISC-9** — Latest merges all published kinds newest first, each row showing kind and date —
  eval: test.
- **ISC-10** — Reply rows show the target context and bookmark rows the source domain — eval:
  test.
- **ISC-11** — With zero bookmarks (or notes), the stream renders with no empty sections or
  labels for that kind — eval: test.
- **ISC-12** — Homepage paginates 10 per page; existing `/2/`… URLs resolve; pages 2+ show only
  the stream — eval: assert: `dist`.

Articles

- **ISC-13** — `/articles/` is one page grouped by year, newest first, with title, summary, date
  and reading time where available — eval: assert.
- **ISC-14** — Every previously built `/articles/N/` URL has a redirect to `/articles/` — eval:
  assert: `_redirects` vs pre-redesign `dist` path list.
- **ISC-15** — Article pages with ≥3 `h2` show a desktop contents rail and a collapsible "On this
  page" control on phones; others show neither — eval: test.
- **ISC-16** — The Pardonned article's heading anchors work and its wide figures exceed the text
  column on desktop — eval: question set.
- **ISC-17** — Article detail renders the full source body (no truncation) — eval: assert: word
  count vs source.

Photos

- **ISC-18** — Photos index leads with a large cover tile, full width at 390 px, and shows
  caption, date and gallery count where applicable; paginates 10 per page — eval: judge + assert.
- **ISC-19** — Photo detail shows each frame at its natural aspect ratio (no cropping) — eval:
  question set.
- **ISC-20** — Galleries offer thumbnails, previous/next (including arrow keys) and an enlarged
  `<dialog>` view — eval: test: Playwright on Red Fort's four photos.
- **ISC-21** — When EXIF is present for a frame, the panel shows the available fields among
  camera, lens, focal length, aperture, shutter, ISO and capture time, and updates on frame
  change; beside the frame on desktop, below on mobile — eval: test with fixture EXIF data.
- **ISC-22** — The panel is omitted when a frame has no displayable fields, and never prints GPS
  — eval: test: single-image post without metadata.
- **ISC-23** — Publication date and capture time are labelled distinctly — eval: assert.
- **ISC-24** — Non-hero photos load lazily — eval: assert: `loading="lazy"` on photos after the
  first.
- **ISC-37** — When the CMS supplies resized versions, photo pages use them in `srcset` and never
  load the original for display — eval: test: fixture post with resized versions.

Open Graph

- **ISC-25** — Every page's `og:image` is an absolute URL returning a 1200 × 630 PNG — eval:
  assert: crawl `dist`, check dimensions.
- **ISC-26** — Each of the six patterns renders per the handoff (home, article with reading time,
  photo cover + title, section, bookmark domain, reply target) — eval: judge vs Open Graph ·
  Templates.
- **ISC-27** — Notes use the text treatment; project details use the article pattern; photo posts
  without a usable cover fall back to text — eval: assert.
- **ISC-28** — A 120-character title fits without overflow, and the photo overlay is readable on
  light and dark covers — eval: question set on generated fixtures.
- **ISC-29** — `og:title`/`og:description` match each page's `<title>` and meta description —
  eval: assert.

Preservation

- **ISC-30** — Every URL in the pre-redesign `dist` either still builds or has a redirect — eval:
  assert: path-list diff.
- **ISC-31** — `/rss.xml`, `/articles/rss.xml`, `llms.txt`, `llms-full.txt` content is unchanged
  except for the removed AstroWP project — eval: assert: diff before/after.
- **ISC-32** — Build, `fmt:check`, `lint` and `test-cms-site.ts` pass — eval: test.

AstroWP removal

- **ISC-33** — No `/astrowp/` pages or OG images are built, and `/projects/` lists no AstroWP
  entry — eval: assert: `dist`.
- **ISC-34** — `/astrowp/`, `/astrowp/*` and `/projects/astrowp/` 301 to `/projects/` — eval:
  assert: `_redirects`.
- **ISC-35** — No page links to `/astrowp/` or `/projects/astrowp` — eval: assert: link scan of
  `dist`.
- **ISC-36** — The repo has no WordPress code, `PUBLIC_WP_API_URL` reference, legacy colour
  aliases, or astrowp sitemap filter — eval: assert:
  `rg -i "astrowp|PUBLIC_WP_API_URL|wp-types|WPContentCard|--color-text|--color-tag-bg"` returns
  nothing outside `docs/`.

## Status

Checked 2026-12-09 on the built site (`pnpm run build`), with the URL/feed baseline
check, Playwright overflow and gallery checks, and `test-cms-site.ts`.

- ISC-1, ISC-2, ISC-4 … ISC-15, ISC-17 … ISC-20, ISC-24, ISC-25, ISC-29 … ISC-36 — passing.
- ISC-3, ISC-5, ISC-16, ISC-18, ISC-19, ISC-23, ISC-26 … ISC-28 — implemented and
  checked by hand against the handoff CSS; the rendered MagicPath reference images were
  not available locally, so the visual comparison could not be done pixel by pixel.
- ISC-21, ISC-22, ISC-37 — blocked on the CMS sending per-photo EXIF and resized images
  (GitHub issue #201); the photo panel and `srcset` wait for that shape.
