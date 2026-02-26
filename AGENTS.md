# AGENTS.md — Agentic Coding Guide

Static Astro site (5.17+) with TypeScript strict mode, Tailwind CSS v4, and MDX content.
Deployed to Netlify using `output: "static"` with `@astrojs/netlify` (Astro 5 unified static+hybrid mode).
Most pages are statically prerendered; the homepage links column is a server island (`server:defer`)
that fetches fresh from the linkblog RSS feed on each request (edge-cached per `LINKS_CACHE_TTL`).

---

## Build & Dev Commands

```bash
pnpm install           # Install dependencies (requires pnpm 10.28.2+, Node v24.13.0)
pnpm run dev           # Start dev server at localhost:4321
pnpm run build         # astro check (type check) then astro build → ./dist/
pnpm run preview       # Preview production build locally
pnpm run astro ...     # Run Astro CLI commands (e.g. astro add, astro check)
```

There is **no test suite** in this project. Validation is done via type checking and build.

## Lint & Format Commands

```bash
pnpm run lint          # Run oxlint (uses .eslintignore to exclude files)
pnpm run fmt           # Format with oxfmt (writes changes)
pnpm run fmt:check     # Check formatting without writing (used in CI)
```

CI runs `pnpm run fmt:check` then `pnpm run lint` on every PR to `main` and `gitbutler/workspace`.
Always run both before pushing.

---

## Version Control

Use `but` (GitButler CLI) instead of `git` for all version control operations.

```bash
but commit -m "message"   # Commit changes
but push                  # Push branch
but absorb                # Amend changes into current commit
but -h                    # Help / list commands
```

---

## Architecture

### Content Collections (`src/content/config.ts`)

Two Astro content collections with Zod schemas:

- `src/content/articles/` — blog articles (MDX/Markdown)
- `src/content/projects/` — project writeups (MDX/Markdown)

Schema fields: `title`, `description`, `publishDate`, `tags[]`, optional `img`/`img_alt`.
Articles also support optional `relatedArticles` (cross-references to other articles).
Query via `getCollection("articles")` / `getCollection("projects")`.

### Path Aliases (`tsconfig.json`)

```
@layouts/*    → src/layouts/
@components/* → src/components/
@pages/*      → src/pages/
@assets/*     → src/assets/
```

No alias for `src/lib/` — use relative imports (e.g. `../lib/og`).

### Routing

- `/articles/[...slug].astro`, `/projects/[...slug].astro` — content detail pages via `getStaticPaths()`
- `/articles/og.png.ts`, `/projects/og.png.ts` — listing page OG images
- `/articles/[slug]/og.png.ts`, `/projects/[slug]/og.png.ts` — per-post OG images (Satori+Sharp, 1200×630)
- `/tags/[tag]/index.astro` — tag-filtered article listings
- `/astrowp/[slug].astro` — legacy WordPress content pages
- `/blogroll/index.astro` — fetches OPML + RSS feeds at build time
- `/rss.xml.ts` — RSS feed endpoint

### Navigation & Social Links

All nav and social links are centralized in `src/shared/links.js`. Edit there to update everywhere.

---

## Code Style

### TypeScript

- Strict mode with `strictNullChecks` and `importsNotUsedAsValues: "error"`
- Explicit types on function parameters and return values
- Use `as const` for literal narrowing (e.g. `type: "article" as const`)
- `checkJs: true` applies strict checking to `.js` files too

### Imports

- Use absolute path aliases for `@components`, `@layouts`, `@pages`, `@assets`
- Use relative imports for `src/lib/` utilities
- Import types separately: `import type { ... } from "..."`

### Naming

- **PascalCase**: `.astro` component files (e.g. `ArticlePreview.astro`)
- **camelCase**: variables, functions, TypeScript files (e.g. `feed.ts`, `og-fonts.ts`)
- **kebab-case**: URL slugs, icon names passed to `Icon.astro`, file names for pages/content

### Formatting

- 2-space indentation
- Single quotes preferred in `.ts` / `.js` files
- oxfmt enforces formatting — run `pnpm run fmt` before committing

### Error Handling

- Use TypeScript null/undefined checks; provide fallbacks for optional fields
- Wrap async data fetches (e.g. external RSS) in `try/catch` with `console.error` fallback
- Use optional chaining (`?.`) and nullish coalescing (`??`) over manual null checks

---

## Key Patterns

### Accent Colors

Deterministic per-content-item color from title string hash → HSL. Applied as CSS variable
`--accent-color` and used inline via `style={...}` in components.

```ts
function generateAccentColor(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  return `hsl(${hash % 360}, 70%, 50%)`;
}
```

### Icons

`Icon.astro` wraps the `simple-icons` library. Pass kebab-case names:

```astro
<Icon icon="bluesky" />   <!-- resolved to siBluesky -->
```

### OG Images

Shared generator in `src/lib/og.ts` using Satori + Sharp. Inter fonts bundled in `src/lib/fonts/`.
Each content type has a thin `og.png.ts` wrapper page. Font loading uses a module-level cache.

### Tailwind CSS

Tailwind v4 loaded via `@tailwindcss/vite` plugin (not PostCSS). Design tokens defined in
`src/styles/global.css` inside an `@theme {}` block:

```
--color-bg: #faf9f7
--color-text: #1a1a1a
--color-accent: #c44d2b
--color-muted: #6b6b6b
--color-border-subtle: #e0dcd5
```

Plugins: `@tailwindcss/typography` (prose), `@tailwindcss/forms`, `@tailwindcss/container-queries`.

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

Copy `.env` from a team member or create from scratch:

```
SITE_URL                      # Base URL (defaults to https://luther.io if unset)
PUBLIC_WP_API_URL             # WordPress REST API URL (astrowp pages)
PUBLIC_FEEDLAND_OPML          # FeedLand OPML URL (blogroll)
PUBLIC_LINKBLOG_FEED          # RSS feed URL (blogroll + homepage feed)
LINKS_CACHE_TTL               # CDN cache TTL in seconds for the homepage links island (default: 3600)
```

---

## Gotchas

- New pages **must** pass `image` prop to `BaseLayout` — `MetaData.astro` falls back to a generic
  profile photo otherwise.
- `src/components/posthog.astro` is excluded from linting via `.eslintignore` (third-party script).
- There is no separate Tailwind config file — configuration is entirely CSS-based via `@theme {}`.
- `src/lib/` has no path alias — always use relative imports from files that reference it.
- Plans live in `docs/plans/YYYY-MM-DD-<feature-name>.md`. One file per feature.
