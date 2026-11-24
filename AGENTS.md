# AGENTS.md — Agentic Coding Guide

Static Astro 7 site for luther.io, with TypeScript strict mode, Tailwind CSS v4, and MDX content.

`output: "static"` with **no adapter installed** — every route is prerendered to `./dist/`, which is
served as static assets by Cloudflare Workers (`wrangler.jsonc`). There is no server runtime, so
server islands, SSR, and on-request rendering are not available. Anything that looks like it fetches
"per request" actually runs once at build time.

---

## Build & Dev Commands

```bash
pnpm install           # Install dependencies (pnpm 10.28.2, Node v26.9.0 — see .nvmrc)
pnpm run dev           # Start dev server at localhost:4321
pnpm run build         # astro build → ./dist/, then astro check --noSync (type check)
pnpm run preview       # Preview production build locally
pnpm run astro ...     # Run Astro CLI commands (e.g. astro add, astro check)
```

There is **no test suite** in this project. Validation is type checking and a successful build.

The build runs content loaders once. The subsequent type check reuses generated types with
`--noSync`; both steps must succeed before deployment.

## Lint & Format Commands

```bash
pnpm run lint          # Run oxlint (uses .eslintignore to exclude files)
pnpm run fmt           # Format with oxfmt (writes changes)
pnpm run fmt:check     # Check formatting without writing (used in CI)
```

CI runs `pnpm run fmt:check` then `pnpm run lint` on every PR to `main` and `gitbutler/workspace`.
**CI does not build or type-check** — run `pnpm run build` locally before pushing, or a broken build
reaches production without ever failing a check.

There are no pre-commit hooks. Nothing formats your code for you — run `pnpm run fmt` yourself before
committing, or CI will reject the PR.

---

## Code Style

Tooling in force — do not introduce alternatives without asking:

| Concern         | Tool                                                                               |
| --------------- | ---------------------------------------------------------------------------------- |
| Language        | TypeScript (`astro/tsconfigs/strict`, `strictNullChecks`, `checkJs`)               |
| Linter          | oxlint (no config file; `.eslintignore` excludes `src/components/Analytics.astro`) |
| Formatter       | oxfmt (`.oxfmtrc.json`)                                                            |
| Package manager | pnpm 10.28.2                                                                       |
| Tests           | none                                                                               |

### TypeScript

- Strict mode with `strictNullChecks`; `checkJs: true` applies strict checking to `.js` files too.
- Explicit types on function parameters and return values.
- Use `as const` for literal narrowing (e.g. `type: "article" as const`).
- `tsconfig.json` `include` covers only `src/**/*.{d.ts,js,ts}` — `.astro` files are typed by
  `astro check`, not by `tsc`.

### Imports

- Path aliases: `@components/*`, `@layouts/*`, `@pages/*`. An `@assets/*` alias is declared but
  `src/assets/` does not exist — it resolves to nothing.
- `src/lib/` has **no alias** — use relative imports (e.g. `../lib/og`).
- Import types separately: `import type { ... } from "..."`.

### Naming

- **PascalCase**: `.astro` component files (e.g. `EntryList.astro`)
- **camelCase**: variables, functions, TypeScript files (e.g. `feed.ts`, `og-fonts.ts`)
- **kebab-case**: URL slugs, content filenames

### Formatting

- 2-space indentation; oxfmt is authoritative. Run `pnpm run fmt` before committing.

### Error Handling

- Provide fallbacks for optional fields; prefer `?.` and `??` over manual null checks.
- Wrap async data fetches (external RSS, WordPress API) in `try/catch` with a `console.error`
  fallback — these run at build time, and an unhandled throw fails the whole build.

---

## Version Control

Use `but` (GitButler CLI) instead of `git` for version control operations. The working branch is
`gitbutler/workspace`.

```bash
but status                # Workspace overview
but diff                  # Inspect uncommitted changes
but commit -m "message"   # Commit changes
but push                  # Push branch
but absorb                # Amend changes into current commit
but -h                    # Help / list commands
```

Commit messages follow conventional commits with an optional scope:

```
feat(scope): summary
fix(scope): summary
chore(deps): bump astro from 6.1.3 to 6.1.6
docs(about): update background and add toolkit section
```

PRs squash-merge into `main` with the PR number appended by GitHub.

---

## Architecture

### Content Collections (`src/content.config.ts`)

Three file-backed collections using the Content Layer `glob()` loader with pattern
`**/[^_]*.{md,mdx}`, plus three API-backed collections with custom loaders:

| Collection       | Base / Source                        | Schema                                                                                                                                                                                                                                                                                          |
| ---------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `articles`       | `src/content/articles/`              | `title`, `description`, `publishDate`, `tags[]`, optional `img`/`img_alt`, optional `relatedArticles` (references other articles)                                                                                                                                                               |
| `projects`       | `src/content/projects/`              | same, minus `relatedArticles`                                                                                                                                                                                                                                                                   |
| `pages`          | `src/content/pages/`                 | `title`, `description`, optional `img`/`img_alt` — no date or tags                                                                                                                                                                                                                              |
| `bookshelves`    | Micro.blog Books API                 | `title`, `type`, `position`, `books[]` — `src/lib/microblog-loader.ts`                                                                                                                                                                                                                          |
| `bookmarks`      | Micro.blog Bookmarks API             | `title`, `url`, `domain`, `date`, optional `summary`, `tags[]`, `position` — `src/lib/microblog-bookmarks-loader.ts`                                                                                                                                                                            |
| `microblogPosts` | Micro.blog Micropub (`mb.luther.io`) | `uid`, `kind` (`article \| note \| photo \| link`), `title`, `hasTitle`, `summary?`, `description`, `listExcerpt?`, `captionHtml?`, `bodyHtml?`, `reference?`, `publishDate`, `tags[]`, `sourceUrl`, `plainText`, `readMinutes`, `imageCount`, `photos[]` — `src/lib/microblog-posts-loader.ts` |

Query via `getCollection("articles")` / `getCollection("projects")` / `getCollection("pages")` /
`getCollection("bookmarks")` / `getCollection("microblogPosts")`.

`bookshelves` is another API-backed collection (`src/lib/microblog-loader.ts`), queried with
`getCollection("bookshelves")`. Each entry contains a shelf title, type, position, and ordered
books (ID, title, authors, URL, optional cover, ISBN, and completion year). Only Micro.blog's `reading`, `to-read`,
and `finished` shelf types are published, in that order; custom shelves are excluded. Shelf IDs
are discovered at build time. Books retain API order and are not added to the homepage or RSS.

**Slugs are explicit and authoritative.** Every entry carries a `slug:` field in frontmatter, which
the loader uses as the entry `id`. URLs are `/articles/<slug>/`, so filenames are cosmetic:

- Renaming a file does **not** change its URL.
- Changing `slug:` **does**, and breaks inbound links and search rankings. Add a `_redirects` entry
  if you must.

**Drafts**: there is no `draft:` field. The only exclusion mechanism is the `[^_]` in the loader
glob — prefix a filename with `_` to hide it from the build.

**Filename convention**: `YYYY-MM-DD--<slugified-title>.md[x]`. `pnpm run rename:articles` normalises
filenames from `publishDate` + `title` and injects a missing `slug:`. It is dry-run by default; pass
`--apply` to write, `--collection <name>` to target something other than articles.

**Legacy frontmatter**: posts migrated from Jekyll still carry `show_date`, `author_profile`, `toc`,
`date`, and `header.og_image` keys. The Zod schema ignores them. Don't copy them into new posts.

Article images live beside the content in `src/content/articles/images/`.

### Routing

- `/[...page].astro`, `/articles/[...page].astro` — paginated feed lists (local articles + Micro.blog
  posts, newest first) rendered by `EntryList.astro` from `src/lib/feed.ts`
- `/articles/[id].astro`, `/projects/[id].astro` — detail pages via `getStaticPaths()`
- `/projects.astro`, `/about.astro`, `/404.astro`
- `/bookmarks/[...page].astro` — paginated Micro.blog bookmarks list (`/bookmarks/`, `/bookmarks/og.png.ts`)
- `/books.astro` — Micro.blog bookshelf display; `/books/og.png.ts` generates its social image.
- `/astrowp/index.astro`, `/astrowp/[slug].astro` — headless-WordPress demo; both `noindex`, and
  excluded from the sitemap
- `/rss.xml.ts` and `/articles/rss.xml.ts` (both carry local articles, Micro.blog posts, and projects),
  `/llms.txt.ts`, `/llms-full.txt.ts` (both include local articles, Micro.blog posts, and projects),
  `/vidluther-resume.md`
- OG image endpoints mirror the routes — nine of them: `/og.png.ts`, `/about/og.png.ts`,
  `/articles/og.png.ts`, `/articles/[slug]/og.png.ts`, `/bookmarks/og.png.ts`, `/projects/og.png.ts`,
  `/projects/[id]/og.png.ts`, `/books/og.png.ts`, `/astrowp/[slug]/og.png.ts`

### Navigation & Social Links

All nav and social links are centralised in `src/shared/links.js`. Edit there to update everywhere —
`Footer`, `Nav`, and the `Person` JSON-LD `sameAs` array all read from it. Per-section page and card
copy lives alongside it in `src/shared/sections.ts` (see **Section Copy**).

### SEO & Structured Data

- `src/components/MetaData.astro` — canonical link, optional `noindex`, OG + Twitter cards,
  favicon/manifest, `llms.txt` alternate link. Default image is `https://luther.io/og.png`.
- `src/components/StructuredData.astro` — site-wide `WebSite` + `Person` JSON-LD.
- `src/layouts/ContentLayout.astro` — per-page `BlogPosting` (articles) or `CreativeWork` (projects)
  JSON-LD, selected by the `schemaType` prop.

**"Vidyut Luther" is the canonical entity name** for SEO, with `alternateName: ["Vid Luther", "Vid"]`.
Several commits went into making this consistent across StructuredData, the footer, the about page,
the resume, and `llms.txt`. Keep new surfaces consistent with it.

---

## Key Patterns

### Accent Colors

Deterministic per-content-item colour from a title-string hash → HSL, in
`src/lib/content-utils.ts`. Applied as the CSS variable `--accent-color` and used inline via
`style={...}`.

```ts
function generateAccentColor(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${hash % 360}, 70%, 50%)`;
}
```

### OG Images

Shared generator in `src/lib/og.ts` using Satori + Sharp. The font is **Archivo** — latin-subset
`.woff` files bundled in `src/lib/fonts/` at weights 400/600/800, loaded through a module-level
cache in `src/lib/og-fonts.ts`. Non-latin titles render as blank glyphs rather than throwing.

Every card goes through one internal `renderCard()` (for standard text cards with `boxSizing: "border-box"` so 64px padding fits the `1200×630` frame) or `generatePhotoOgImage()` (for Micro.blog `kind: "photo"` posts). Four card shapes are exposed: `generateOgImage` (kicker, title, optional description, optional big count), `generateProfileOgImage` (the homepage name card), `generatePhotoOgImage` (Split Modernist card: left `640px` editorial panel + right `560px` full-color Sharp collage), and `generateLinkOgImage` (editorial link/quote card with a compact Swiss reference callout box).

**Endpoints return the response, they do not build it.** Call `ogImageResponse()`, `profileOgImageResponse()`, `photoOgImageResponse()`, or `linkOgImageResponse()` from `src/lib/og.ts`; an `og.png.ts` file should contain card data and nothing else — no `new Response`, no `Content-Type`, no `prerender`. Dimensions live in `src/lib/og-format.ts` (`OG_IMAGE_WIDTH`/`HEIGHT`/`CONTENT_TYPE`), which `MetaData.astro` imports so the advertised `og:image:width`/`height` cannot drift from what is rendered. That module is separate from `og.ts` purely to keep satori and sharp out of every page's module graph.

Card copy comes from `src/shared/sections.ts` — see **Section copy** below. `titleSize` also scales
the title's clamp height (`titleSize * 3.3`), so lowering it reduces how many lines survive.

### The Feed

`src/lib/feed.ts` owns what a feed row is (`FeedItem`, including `kind`, `photos?`, and `referenceDomain?`) and exposes
`getFeedItems()`, which combines local `articles` and `microblogPosts` into a single source-agnostic,
strictly newest-first chronological list (enforcing slug uniqueness across both collections via
`assertUniqueArticleSlugs`).

`EntryList` owns the feed's presentation: `/` and `/articles/` pass `<EntryList feed="all"|"articles" page={page} />`
and the component derives its entry count header, range/page labels, pagination hrefs, and empty state
with no filter tabs or source badges (rows show date + `Photo` / `<N> photos` and a small full-color
thumbnail strip of up to 4 square thumbnails for `kind === "photo"` entries, `<domain> ↗` for
`kind === "link"` entries, date + reading time for titled articles, or date only for notes). Pagination hrefs come from `Section.path` (`src/shared/sections.ts`),
never `page.url.prev`/`next`, so every link keeps the trailing slash that is the site's canonical form.

### Section Copy

`src/shared/sections.ts` holds the strings each section's page **and** its OG card both need:
`pageTitle`, `description`, `heading`, `blurb`, `cardKicker`, optional `kicker` and `countLabel`,
plus `path` and `ogImagePath()`. These used to be typed twice — once in the page, once in
`og.png.ts` — and had already drifted apart on books, projects and about.

Two deliberate distinctions: `kicker` is the page's editorial label while `cardKicker` names the URL
on the card (they coincide only by chance, and projects computes its page label from a count, so it
has no `kicker`); `description` is the meta description while `blurb` is the on-page and on-card
one-liner. `/about` is not a section entry — its card reads the `pages` collection, the same source
its page reads.

### Tailwind CSS

Tailwind v4 loaded via the `@tailwindcss/vite` plugin (not PostCSS). Design tokens live in an
`@theme {}` block in `src/styles/global.css` — that file is the source of truth:

```
--font-display / --font-body /        --color-bg: #f3f2f2
--font-accent  / --font-heading:      --color-surface: #eae9e9
  all "Archivo", system-ui, sans-serif --color-ink: #201e1d

--color-accent: #ec3013               --color-accent-100…900 ramp
--color-divider: ink @ 40%             --color-neutral-100…900 ramp
--color-muted:   ink @ 55%
```

`--color-text`, `--color-surface-raised`, `--color-border-subtle`, `--color-accent-hover` and
`--color-tag-bg` are **legacy aliases**, kept only so the untouched `/astrowp` demo pages still
render. Don't reach for them in new code.

`@tailwindcss/typography`, `/forms`, and `/container-queries` are in `package.json` but **not
loaded** — v4 requires an `@plugin` directive in CSS and `global.css` has none. Prose styling is
hand-rolled in a `:global(.prose …)` block at the bottom of `src/layouts/ContentLayout.astro`, so
`prose-*` variant classes elsewhere in the codebase do nothing. Tracked in
[#133](https://github.com/vidluther/astro.luther.io/issues/133).

### Astro Component Structure

```astro
---
// 1. Imports (types first, then components, then lib)
import type { CollectionEntry } from "astro:content";
import MyComponent from "@components/MyComponent.astro";

// 2. Props interface
interface Props {
  entry: CollectionEntry<"articles">;
}

// 3. Destructure props
const { entry } = Astro.props;
---

<!-- 4. Template -->
<article>...</article>
```

Use `class:list` for conditional classes; use `define:vars` to pass server values to scoped styles.

---

## Environment Variables

`.env` is gitignored. Create from scratch:

```
SITE_URL                      # Base URL (defaults to https://luther.io if unset)
PUBLIC_WP_API_URL             # WordPress REST API URL (astrowp pages)
MB_APP_TOKEN                  # Micro.blog app token — REQUIRED by the build (bookshelves,
                              # bookmarks, and microblogPosts loaders). Set as a private Cloudflare
                              # build secret. Never PUBLIC_.
```

All of these are read at **build time**. Changing a feed URL requires a rebuild, not just a redeploy.

---

## Gotchas

- **`microblogPosts` is loaded from Micro.blog Micropub (`mb.luther.io`) at build time.** Its
  loader (`src/lib/microblog-posts-loader.ts`, client in `src/lib/microblog-api.ts`) requires
  `MB_APP_TOKEN`, discovers the `mb.luther.io` destination via `q=config`, paginates published
  `mp-channel=default` `h-entry` items (`q=source`), renders Markdown via `renderMarkdown()`,
  parses `<blockquote class="quoteback">` embeds into Swiss reference metadata/cards before
  sanitizing, and sanitizes the resulting HTML with `sanitize-html` (stripping scripts such as
  `quoteback.js` and unsafe attributes) before storing entries. Each post is classified into
  `kind`: `"article" | "note" | "photo" | "link"` (`"article"` category overrides to `"article"`;
  `"photo"`/`"photos"` category with images, untitled posts with images, or titled posts with
  images, `0` headings, and `<= 60` words classify as `"photo"`; `"link"`/`"quote"` category with
  a reference or posts with a reference (`quoteback`, `in-reply-to`, or `bookmark-of`), `0`
  headings, and `<= 250` words of commentary classify as `"link"`), with structured `photos[]`,
  stripped `captionHtml?`, `reference?`, `bodyHtml?`, and explicit `summary?` stored alongside.
  Posts are first-class articles unified with local articles across `/`, `/articles/`,
  `/articles/<slug>/` (`ContentLayout.astro` with an `Article` kicker or `Note` kicker for text
  posts and inline `.quoteback` card styling; `PhotoLayout.astro` with a static full-color gallery,
  no 220px rail, and `Photo:` / `<N> Photos:` `og:title` for photo posts; `LinkLayout.astro` with
  a single-column layout placing the Swiss Reference Card above commentary and an explicit
  `summary` subtitle when present; no `Micro.blog` badge, external `Source` link, or detail-page
  `Share` section), `RelatedArticles`, generated OG images (`photoOgImageResponse` for photo posts,
  `linkOgImageResponse` for link posts), `/rss.xml`, `/articles/rss.xml`, `/llms.txt`, and
  `/llms-full.txt` (using sanitized `plainText` in `llms-full.txt`). API, validation, pagination,
  or slug collision errors fail the build.
- **`bookmarks` is loaded from Micro.blog Bookmarks (`GET /posts/bookmarks`) at build time.** Its
  loader (`src/lib/microblog-bookmarks-loader.ts`, client in `src/lib/microblog-api.ts`) requires
  `MB_APP_TOKEN`, paginates in full via `before_id` (newest first by `_microblog.date_favorited`,
  falling back to `date_published`), decodes HTML entities in bookmark `url`s, and strips private
  `post_archived_links` reader links when extracting titles from `content_html`. Bookmarks render
  only at `/bookmarks/` (with `/bookmarks/og.png`) and are excluded from `/`, RSS, and `llms*.txt`.
  API, pagination, or validation failures fail the build.
- **Bookshelves refresh on each build**, with no schedule, client-side API calls, or write-back to
  Micro.blog. The loader follows same-endpoint JSON Feed pagination, checks book counts, and
  validates the complete selected shelf set before replacing the store. Missing/invalid tokens,
  malformed/incomplete responses, and exhausted bounded retries fail the build. A successful empty
  response clears old entries; failures never publish empty/partial data as success. Covers are
  loaded from the supplied public image URLs, with a text fallback when absent or broken. Finished
  books display only “Read in YYYY”, using the calendar year of `date_published` (the field Epilogue
  uses for its finished-date editor). Missing or invalid timestamps produce no year label. January 1
  can be used in Micro.blog when only the year is known; the site never displays a month or day.
  Other shelves have no date labels. Blurbs, reviews, and reading goals are not displayed.
- **Node 26 is required, and the `.nvmrc` pin guards production.** Node ≤24 defaults
  `autoSelectFamilyAttemptTimeout` to 250ms, which is shorter than micro.blog's ~250–500ms connect;
  Node then abandons the working IPv4 connection, falls through to an unreachable IPv6 address, and
  fails with `ETIMEDOUT` in ~0.27s — roughly half the time, failing the build. Node 26 raised the
  default to 500ms; it was never backported to 24.x. Cloudflare Workers Builds defaults to Node
  24.18.0 and reads `.nvmrc`, so **do not lower that pin** without expecting flaky deploys.
- New pages should pass an `image` prop to `BaseLayout` — `MetaData.astro` otherwise falls back to
  the generic `/og.png`.
- `src/components/Analytics.astro` (gtag + PostHog) is excluded from linting via `.eslintignore`.
- `src/lib/` has no path alias — always use relative imports.
- **`/rss.xml` and `/articles/rss.xml` both carry local articles, Micro.blog posts, and projects.**
  `getAllItems()` delegates to `getWritingItems()`, sorted newest first. Both feeds are correctly
  declared `application/rss+xml`.
- Plans live in `docs/plans/YYYY-MM-DD-<feature-name>.md`. One file per feature.

### Known cruft — safe to ignore, safe to delete

These exist but do nothing. They are documented here so they stop reading as live configuration:

- `tailwind.config.mjs` — Tailwind v4 does not read it, and it uses `require()` in an ESM package so
  it would throw if anything did. See [#133](https://github.com/vidluther/astro.luther.io/issues/133).
- `yarn.lock` — stale; pnpm is the package manager.
- `@assets/*` in `tsconfig.json` — points at a directory that doesn't exist.
- `getEntry` is imported but unused in `src/pages/projects/[id].astro`.

---

## Agent skills

### Issue tracker

GitHub Issues on `vidluther/astro.luther.io`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Deliberately not in use — only the stock GitHub labels exist, and agents should not create or apply
state labels. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context. ADRs in `docs/adr/`, feature plans in `docs/plans/`, no `CONTEXT.md` yet. See
`docs/agents/domain.md`.
