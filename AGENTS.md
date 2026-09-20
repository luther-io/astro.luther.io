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

- **PascalCase**: `.astro` component files (e.g. `FeedList.astro`)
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
`**/[^_]*.{md,mdx}`, plus two API-backed collections with custom loaders:

| Collection    | Base / Source                       | Schema                                                                                                                                            |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `articles`    | `src/content/articles/`             | `title`, `description`, `publishDate`, `tags[]`, optional `img`/`img_alt`, optional `relatedArticles` (references other articles)                 |
| `projects`    | `src/content/projects/`             | same, minus `relatedArticles`                                                                                                                     |
| `pages`       | `src/content/pages/`                | `title`, `description`, optional `img`/`img_alt` — no date or tags                                                                                |
| `links`       | Matter API (items tagged `linklog`) | `title`, `url`, `domain`, `date` (Matter `updated_at`), optional `description`/`source`, `position`, `annotations[]` — `src/lib/matter-loader.ts` |
| `bookshelves` | Micro.blog Books API                | `title`, `type`, `position`, `books[]` — `src/lib/microblog-loader.ts`                                                                            |

Query via `getCollection("articles")` / `getCollection("projects")` / `getCollection("pages")` /
`getCollection("links")`.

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

- `/[...page].astro`, `/articles/[...page].astro`, `/links/[...page].astro` — paginated feed
  lists (everything / articles only / links only) rendered by `FeedList.astro` from
  `src/lib/feed.ts`
- `/articles/[id].astro`, `/projects/[id].astro` — detail pages via `getStaticPaths()`
- `/projects.astro`, `/about.astro`, `/404.astro`
- `/books.astro` — Micro.blog bookshelf display; `/books/og.png.ts` generates its social image.
- `/astrowp/index.astro`, `/astrowp/[slug].astro` — headless-WordPress demo; both `noindex`, and
  excluded from the sitemap
- `/rss.xml.ts` (articles + links), `/articles/rss.xml.ts` (articles only), `/llms.txt.ts`,
  `/llms-full.txt.ts`, `/vidluther-resume.md`
- OG image endpoints mirror the routes: `/og.png.ts`, `/articles/og.png.ts`,
  `/articles/[slug]/og.png.ts`, `/projects/og.png.ts`, `/projects/[id]/og.png.ts`,
  `/links/og.png.ts`, `/astrowp/[slug]/og.png.ts`

### Navigation & Social Links

All nav and social links are centralised in `src/shared/links.js`. Edit there to update everywhere —
`Footer`, `Nav`, and the `Person` JSON-LD `sameAs` array all read from it.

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

Shared generator in `src/lib/og.ts` using Satori + Sharp, 1200×630. Fonts are **JetBrains Mono and
Source Serif 4** TTFs bundled in `src/lib/fonts/`, loaded through a module-level cache in
`src/lib/og-fonts.ts`. Each content type has a thin `og.png.ts` wrapper page.

### Tailwind CSS

Tailwind v4 loaded via the `@tailwindcss/vite` plugin (not PostCSS). Design tokens live in an
`@theme {}` block in `src/styles/global.css` — that file is the source of truth:

```
--font-display: "JetBrains Mono"     --color-bg: #ffffff
--font-body:    "Source Serif 4"     --color-text: #1a1a1a
                                     --color-surface: #f0ede8
--color-accent: #c44d2b              --color-surface-raised: #e8e4dd
--color-accent-hover: #a83d22        --color-border-subtle: #e0dcd5
--color-muted: #6b6b6b               --color-tag-bg: #e8e4dd
```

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
MATTER_API_TOKEN              # Matter API token — REQUIRED by the build (links collection loader)
                              # and by scripts/linklog-to-matter.mjs. Never PUBLIC_.
MB_APP_TOKEN                  # Micro.blog app token — REQUIRED by the build (bookshelves loader).
                              # Set as a private Cloudflare build secret. Never PUBLIC_.
```

All of these are read at **build time**. Changing a feed URL requires a rebuild, not just a redeploy.

---

## Gotchas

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
- **`links` is an API-backed collection, not file-backed.** Its loader (`src/lib/matter-loader.ts`,
  client in `src/lib/matter-api.ts`) fetches every Matter item tagged `linklog` plus its annotations
  once per build, then replaces the store. Rules: the tag is the only publish gate (any reading
  status); removing the tag or the item drops the link on the next build; links are ordered by Matter's
  own queue order, never by date: inbox-only items first (by `inbox_position`), then library items
  (by `library_position`); both are stable under reading/annotating; the
  displayed "Updated" date and RSS `pubDate` are Matter's `updated_at`; on the combined homepage,
  dates decide where articles fall among the links and the link slots are filled in queue order;
  annotations with a nonblank note render as quotation + comment, bare highlights are fetched but not
  rendered. **API failures are fatal** — a missing token, 401, exhausted retries, or malformed data
  fails the build so the previous deploy stays live. There is no stale-cache fallback by design.
  Cloudflare builds on push to `main`; `MATTER_API_TOKEN` must be set as a build secret there.
- **The `links` loader revalidates annotations, it does not refetch them.** Items are always listed
  in full every run, so untagging or deleting one still drops it immediately. But Matter defines an
  item's `updated_at` as the last change to the item _or its associated data_, annotations included,
  so an unchanged `updated_at` proves the annotations are unchanged and the per-item annotations
  request is skipped. That request is the whole cost: 86 requests and ~57s for 84 links, paced under
  Matter's rate limit, versus ~2s when nothing changed. The cache lives in the collection's `meta`
  store under `annotation-cache` (`src/lib/matter-loader.ts`), keyed by item ID and holding Matter's
  raw `updated_at` string — compare it verbatim, never as a parsed `Date`, which round-trips to a
  different format. It is rebuilt from the items seen each run, so dropped items evict themselves,
  and written only after the run validates, so a failed build never poisons the next one. This does
  not weaken the fatal-on-failure rule above: cached annotations are only used for items the live
  item list just confirmed, never as a fallback when the API fails. The store lives in
  `node_modules/.astro/data-store.json` (**not** the `.astro/` directory, which holds generated
  types and a stale copy), so Cloudflare always starts cold and does a full sync — meaning a change
  to the annotation shape can only ever affect a local preview. There is deliberately no cache
  version constant; `rm -rf node_modules/.astro` is the fix. See
  `docs/plans/2026-09-20-matter-incremental-sync.md`.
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
- `rss.xml.ts` concatenates articles and projects after sorting each separately, so the combined
  feed is not in date order. `BaseLayout` also advertises it as `application/atom+xml` though it is
  RSS 2.0.
- Plans live in `docs/plans/YYYY-MM-DD-<feature-name>.md`. One file per feature.

### Known cruft — safe to ignore, safe to delete

These exist but do nothing. They are documented here so they stop reading as live configuration:

- `tailwind.config.mjs` — Tailwind v4 does not read it, and it uses `require()` in an ESM package so
  it would throw if anything did. See [#133](https://github.com/vidluther/astro.luther.io/issues/133).
- `yarn.lock` — stale; pnpm is the package manager.
- `@assets/*` in `tsconfig.json` — points at a directory that doesn't exist.
- `getEntry` is imported but unused in both `[id].astro` route files.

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
