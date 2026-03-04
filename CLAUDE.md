# CLAUDE.md

## Build Commands

- `pnpm install` - Install dependencies (pnpm 10.28.2+, Node v24.13.0 per .nvmrc)
- `pnpm run dev` - Start local dev server at localhost:4321
- `pnpm run build` - Type check (`astro check`) then build static site to ./dist/
- `pnpm run preview` - Preview production build locally
- `pnpm run astro ...` - Run Astro CLI commands (e.g., `astro add`, `astro check`)
- `pnpm run lint` - Run oxlint
- `pnpm run fmt` - Format with oxfmt
- `pnpm run fmt:check` - Check formatting without writing

## Architecture

**Astro site** (5.18+) outputting to `./dist`. Deployed to Netlify (`output: "server"` with `@astrojs/netlify` adapter — Astro 5 unified mode). Most pages are statically prerendered; the homepage links column is a server island (`server:defer`) that fetches fresh on each request. Compatible with Netlify redirects (via `_redirects`). TypeScript strict mode, Tailwind CSS v4, MDX for content.

### Content Collections

Two collections defined in `src/content/config.ts` with identical Zod schemas (title, description, publishDate, tags[], optional img/img_alt):

- `src/content/articles/` - Blog articles (MDX/Markdown)
- `src/content/projects/` - Project writeups (MDX/Markdown)

Collections are queried via `getCollection("articles")` and rendered with `entry.render()` returning `{ Content, headings }`. The `headings` array (`Array<{ depth, slug, text }>`) drives the sticky sidebar TOC.

### Routing

File-based with dynamic routes:

- `/articles/[...slug].astro` and `/projects/[...slug].astro` - Content pages using `getStaticPaths()`
- `/articles/og.png.ts`, `/projects/og.png.ts` - Static OG images for listing pages (dynamic post count)
- `/articles/[slug]/og.png.ts`, `/projects/[slug]/og.png.ts`, `/astrowp/[slug]/og.png.ts` - Per-post OG images via Satori+Sharp (1200x630)
- `/tags/[tag]/index.astro` - Tag-filtered article listings
- `/astrowp/index.astro` - WordPress index showing posts and pages side by side (prerendered)
- `/astrowp/[slug].astro` - WordPress posts and pages detail view (prerendered, type-aware)
- `/blogroll/index.astro` - Blogroll page (fetches OPML + RSS feeds at build time)
- `/rss.xml.ts` - RSS feed endpoint for articles

### Key Patterns

- **Accent colors**: `generateAccentColor()` in `src/lib/content-utils.ts` — deterministic string hash → HSL. Passed as CSS variable `--accent-color` and used throughout prose styling.
- **Icons**: `Icon.astro` wraps the `simple-icons` library. Pass kebab-case names (e.g., `icon="bluesky"`) which get converted to `siBluesky` format for lookup.
- **OG images**: Shared `src/lib/og.ts` generates minimal typographic OG images using Satori + Sharp directly. Each content type has a thin `og.png.ts` wrapper. Inter fonts bundled in `src/lib/fonts/`.
- **Navigation/social links**: Centralized in `src/shared/links.js` — edit there to update nav menu or social icons across the site.
- **Reading time**: `getReadingTime()` in `src/lib/content-utils.ts` — 200 WPM, rounded up.
- **Content layout**: `ContentLayout.astro` wraps `BaseLayout` with article/project chrome (header, prose CSS, footer, optional TOC sidebar). Both `articles/[...slug]` and `projects/[...slug]` are thin data-fetching wrappers that delegate to it.
- **Table of contents**: `TableOfContents.astro` renders a sticky left-sidebar TOC from pre-filtered `headings` (h2+h3). Only shown at `xl` breakpoint (>=1280px) and only when the page has 2+ headings. Uses `IntersectionObserver` for active section highlighting with `--accent-color`.
- **RSS data source**: `PUBLIC_LINKBLOG_FEED` is fetched via `rss-parser` at build time. Used on blogroll page and planned for unified homepage feed. Shared fetch logic in `src/lib/feed.ts`.

### Path Aliases (tsconfig.json)

- `@layouts/*` → `src/layouts/`
- `@components/*` → `src/components/`
- `@pages/*` → `src/pages/`
- `@assets/*` → `src/assets/`

No alias for `src/lib/` — use relative imports for shared utilities (og.ts, og-fonts.ts, content-utils.ts, feed.ts, wp-types.ts).

### Integrations

Configured in `astro.config.mjs`: sitemap, robots-txt, MDX, remark-toc (inline TOC when `## toc` heading present). Site URL from `SITE_URL` env var (defaults to `https://luther.io`). Shiki syntax highlighting with line wrapping.

## Environment

Copy `.env` from a team member or create one. Key variables:

- `SITE_URL` - Site base URL (defaults to `https://luther.io` if unset)
- `PUBLIC_WP_API_URL` - WordPress REST API base URL (used by astrowp pages)
- `PUBLIC_FEEDLAND_OPML` - FeedLand OPML feed URL (used by blogroll)
- `PUBLIC_LINKBLOG_FEED` - RSS feed URL for interesting posts (used by blogroll + homepage island)
- `LINKS_CACHE_TTL` - Cache TTL in seconds for the homepage links island (default: `3600`; set in Netlify dashboard for runtime control)

## Code Style

- TypeScript strict (extends `astro/tsconfigs/strict`) with `strictNullChecks`
- Absolute imports via path aliases (`@components/Icon.astro`, not `../../components/Icon.astro`)
- PascalCase for `.astro` components, camelCase for variables/functions
- Tailwind CSS for styling; `@tailwindcss/typography` for prose, `@tailwindcss/forms`, `@tailwindcss/container-queries`
- oxfmt (formatting), oxlint (linting)
- oxlint uses `.eslintignore` to exclude files (e.g., third-party scripts like PostHog)
- 2-space indentation

## Skills

Use the gitbutler skill to handle version control.
Use the frontend-design skill for visual/styling work (reskins, new UI components, page layouts).

## Plans

Implementation plans live in `docs/plans/YYYY-MM-DD-<feature-name>.md`. One plan per feature — don't combine multiple features into a single plan file. HTML mockups may also live in `docs/plans/` as design references.

## Gotchas

- New pages must pass `image` prop to `BaseLayout` — otherwise MetaData.astro falls back to a generic profile photo.
- `.github/workflows/lint-and-format.yml` runs on PRs — ensure `pnpm run lint` and `pnpm run fmt:check` pass before pushing
- Article/project pages delegate to `ContentLayout` — to add a new content type, pass the required props (title, description, tags, publishDate, accentColor, headings, backLink, backLabel, image, url) and optional ones (readingTime, shareUrl).
- Pages using `getStaticPaths()` in `output: "server"` mode **must** export `export const prerender = true;` — otherwise Astro silently ignores the static paths and treats the page as a dynamic server route.
