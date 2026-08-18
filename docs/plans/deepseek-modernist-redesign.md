# Modernist Redesign — deepseek plan

Full redesign of luther.io in the "Modernist / Calm Flat" design system. Sources:

- `docs/design-handoff/README.md` — design guide (fidelity, screens, behavior)
- `docs/design-handoff/design-reference/modernist-styles.css` — token sheet (authoritative values)
- `docs/design-handoff/design-reference/lutherio-v3-calm-flat.dc.html` — approved design, all six views
- `docs/design-handoff/design-reference/lutherio-mobile-board.dc.html` — mobile reference (390px frames)
- `docs/design-handoff/screenshots/` — desktop verification targets

**Principle: the handoff is a design guide, not a copy source. Repo content is the source of
truth for all text.** Do not take content verbatim from the prototype — descriptions, about copy,
project blurbs, and tags come from the content files. Chrome/UI microcopy adopted from the handoff
(verified by a human — see the copy-verification issue).

## Stack translation

The README says "add to tailwind.config" — this site uses **Tailwind v4**, so tokens go in the
`@theme` block in `src/styles/global.css` (there is no live tailwind.config).

- Fonts: **Archivo** for everything, Google Fonts link (400/600/800) in `MetaData.astro` — replaces
  JetBrains Mono + Source Serif 4.
- Breakpoints: the design uses **760px and 520px**. Implemented as `--breakpoint-md: 760px`
  (override; default 768 → 760 is negligible for legacy pages) plus a new `--breakpoint-xs: 520px`.
  New code uses `md:`/`max-md:` and `xs:`/`max-xs:`.
- Legacy token names (`--color-accent`, `--color-text`, `--color-muted`, `--color-surface`,
  `--color-border-subtle`, `--color-tag-bg`, `--color-surface-raised`, `--color-accent-hover`,
  `--font-display`/`--font-body`/`--font-accent`) are **aliased to new values** so the untouched
  `/astrowp/*` demo pages keep working.

## Tokens

| Token   | Value                                                                     |
| ------- | ------------------------------------------------------------------------- |
| bg      | `#f3f2f2` (page ground)                                                   |
| surface | `#eae9e9` (wash bands)                                                    |
| ink     | `#201e1d` (text)                                                          |
| accent  | `#ec3013`; ramp 100–900 per token sheet                                   |
| neutral | ramp 100–900 per token sheet                                              |
| divider | `color-mix(in srgb, #201e1d 40%, transparent)` — all 2px structural rules |
| muted   | `color-mix(in srgb, #201e1d 55%, transparent)`                            |

Radius 0 everywhere. No shadows. Focus: 2px solid accent, offset 2px. Selection: accent 30%.
No animations/transitions anywhere — flat and instant.

## Routes

- `/` — hero band + **ALL** unified feed (articles + links, date desc), paginated 10/page (`/2`…)
- `/articles` — **ARTICLES**-filtered feed, header band, ARTICLES pivot active (`/articles/2`…)
- `/links` — **LINKS**-filtered feed, header band (kicker `LUTHER.IO/LINKS`, H1 `Links`, sub
  "Stuff I found on the internet and made me go Hmmm..."), LINKS pivot active (`/links/2`…)
- Pivots are routes (pure static, no client state). Empty-feed fallback line when the linklog
  fetch fails at build time.
- Feed rows: number column (22px, neutral-400, tabular nums, restart per page) + meta row
  (articles: `ARTICLE` + date + read time; links: domain label in accent-700 + `↗`, external,
  `target="_blank"`) + title 18px 800 (hover accent-700) + one-sentence description 15px muted.
  1px neutral-300 separators, 22px vertical padding.
- Pagination: `← PREV` / numbered buttons / `NEXT →`; current = solid accent; others outlined
  (1px divider border, hover ink 7%); `PAGE X OF Y` label right.
- `/404` restyled to the system.
- `/astrowp/*` + `/vidluther-resume` left alone; they inherit the new chrome via `BaseLayout`.
- **Deleted**: `/blogroll/` and `/tags/*` (and `/blogroll/og.png.ts`). Redirects in `_redirects`:
  `/blogroll/* → /links 301`, `/tags/* → / 301`. Article body links to `/blogroll` survive via 301.
  Sitemap filter drops its dead `/tags/` exclusion. Tag chips become non-links.

## Data model

Projects schema gains:

- `status`: `"Active" | "Shipped" | "Experiment" | "Archive"` (Active = accent tag
  bg-accent-100/text-accent-800; others neutral tag with 1px neutral-300 border)
- `stack`: string (rendered as `date · stack` inline on the index)
- `links`: `{ label: string; url: string }[]` (project detail rail: GitHub repo ↗, live site ↗, …)

Values are **derived from existing content by the agent**, written into the six project
frontmatter files, and verified by Vid (copy-verification issue). Existing rich tags stay.
Pardonned's build steps become an ordered list in content (renders as the numbered hairline list).

## Detail pages (articles + projects)

Header band (surface): `← ALL ARTICLES` / `← ALL PROJECTS` (accent-700, 12px uppercase), kicker
(`ARTICLE · Feb 14, 2026 · 3 min read` / `PROJECT · Apr 11, 2026` + status tag), H1 46/38/30.
Body: `220px + 1fr` grid, 56px gap; rail sticky at ≥760, static and stacked first below.

Rail groups (2px divider + 14px padding each): ON THIS PAGE (anchors from `render()` headings),
TAGS (chips: 11px, 3×10px padding, neutral-100 bg, ink-800 text, 1px neutral-300 border), then
SHARE (Bluesky, Mastodon) for articles or LINKS for projects.

Prose column: max-width 70ch, 17px lh-1.65, H2 26px, H3 21px, links accent-700 underlined
(offset 3px). Blockquotes render as the pull-quote treatment (2px divider rules, 26px padding,
Archivo 800 25px). Code blocks (design gap, filled): mono font, neutral-100 bg, 1px neutral-300
border, radius 0. Figures: `grayscale(1) contrast(1.08)` on prose images/video, caption 12px
uppercase muted. Closing buttons: `Back to all articles/projects` (solid) + `See the projects` /
`Read the feed` (outlined).

**RelatedArticles stays** (design drops it; Vid kept it), adapted: numbered hairline list after
the closing buttons.

## Home hero

Kicker `WRITING & LINKS · HYDERABAD, INDIA`, H1 `Vid Luther` 52/44/36, quote (from live site),
three-column strip (ARTICLES / LINKS / ONE FEED — 1px neutral-300 vertical separators; stacks
with top hairlines below 760).

## Chrome

- Nav: sticky, opaque ground, 2px divider bottom, 16px vertical / 32px horizontal padding.
  Left `luther.io` 800 16px. Right (≥760): `ARTICLES · PROJECTS · ABOUT · GITHUB · RSS` 12px
  uppercase ls-0.14em; RSS accent-700 → `/rss.xml`. Below 760: hamburger (three 18×2px bars +
  MENU/CLOSE label), full-width panel, 16px padding, 1px neutral-300 row rules, 2px divider
  bottom, closes on select.
- Footer: surface bg, 2px divider top, 32px vertical padding. Social links
  GitHub / Threads / Bluesky / Mastodon / X + RSS (accent-700) as 12px uppercase text labels
  (no icons). Right: `© {year} Vidyut Luther · Hyderabad, India` muted 12px.
- Shell: content max-width 980px, centered, 32px side padding (20px below 520). Header bands:
  surface bg, 2px divider bottom, 56px vertical padding (36px below 520).

## Mobile (760 / 520)

Nav gap 32→16, nav pad 32→16 (520), side padding 32→20 (520), band padding 56→36 (520), hero
H1 52→44→36, article H1 46→38→30, hero strip stacks (border flips to top hairline), feed meta
gutter folds above title, rail unsticks and stacks first, toolkit 2→1 columns (520), pivots +
pagination functional at 390px. Verified against the mobile board frames.

## OG images

Re-skin the five main endpoints (`/og.png.ts`, `/articles/og.png.ts`, `/articles/[slug]/og.png.ts`,
`/projects/og.png.ts`, `/projects/[id]/og.png.ts`): Modernist tokens, Archivo TTFs bundled in
`src/lib/fonts/` (like the current JetBrains/Serif TTFs), same info hierarchy, text-only, dynamic
as today. `/astrowp/[slug]/og.png.ts` untouched; `/blogroll/og.png.ts` deleted with its page.
Photo files are NOT referenced by OG output — safe to delete in the cleanup pass.

## Behavior

Flat and instant: no entrance animations, no hover transitions, no backdrop blur, no smooth
scroll. Keep the custom scrollbar. Analytics, StructuredData, MetaData, RSS, llms.txt untouched.

## Deferred cleanup (separate issue)

After publish + a few days of stability: delete dead components (ArticlePreview, FeedArticleCard,
FeedLinkCard, InterestingPosts, BlogRollItem, Hero, HighlightedPost, Grid, Pill, ContactCTA,
CallToAction, Skills, VLMonogram, Icon.astro, IconPaths.ts, IconVL.astro — NOT WPContentCard,
still used by astrowp), drop `simple-icons`, delete photo files in `public/assets/`, remove
`PUBLIC_FEEDLAND_OPML` usage, remove dormant `remarkToc` config.

## Delivery

One PR. Issues 1–7 are ordered checkpoints (not PRs), each independently verifiable:

1. tokens + chrome (this plan's Tokens/Chrome/Mobile sections, 404)
2. unified feed + filters (Routes section)
3. article detail
4. projects index + detail (Data model section)
5. about page
6. OG images
7. deletions + redirects

Plus issue 8 (deferred cleanup) and issue 9 (go-live blocker: human copy verification).

Verification: `pnpm run build` (type-checks), `pnpm run preview`, compare against the six
screenshots + mobile board; `pnpm run fmt` + `pnpm run lint` before pushing.
