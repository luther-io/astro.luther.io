# CLAUDE.md

## Build Commands

- `pnpm install` - Install dependencies (pnpm 10.6.2+, Node v24.13.0 per .nvmrc)
- `pnpm run dev` - Start local dev server at localhost:4321
- `pnpm run build` - Type check (`astro check`) then build static site to ./dist/
- `pnpm run preview` - Preview production build locally
- `pnpm run astro ...` - Run Astro CLI commands (e.g., `astro add`, `astro check`)
- `pnpm run lint` - Run oxlint
- `pnpm run fmt` - Format with oxfmt
- `pnpm run fmt:check` - Check formatting without writing

## Architecture

**Static Astro site** (5.17+) deployed to Cloudflare. TypeScript strict mode, Tailwind CSS v4 (via Vite plugin), MDX for content.

### Content Collections

Two collections defined in `src/content/config.ts` with identical Zod schemas (title, description, publishDate, tags[], optional img/img_alt):

- `src/content/articles/` - Blog articles (MDX/Markdown)
- `src/content/projects/` - Project writeups (MDX/Markdown)

Collections are queried via `getCollection("articles")` and rendered with `entry.render()` returning a `{ Content }` component.

### Routing

File-based with dynamic routes:

- `/articles/[...slug].astro` and `/projects/[...slug].astro` - Content pages using `getStaticPaths()`
- `/articles/[slug]/og.png.ts` and `/projects/[slug]/og.png.ts` - Dynamic OG image generation via Sharp (SVG→PNG, 1200x600)
- `/tags/[tag]/index.astro` - Tag-filtered article listings
- `/astrowp/[slug].astro` - Legacy WordPress content pages

### Key Patterns

- **Accent colors**: Generated deterministically from content title via string hash → HSL. Passed as CSS variable `--accent-color` and used throughout prose styling.
- **Icons**: `Icon.astro` wraps the `simple-icons` library. Pass kebab-case names (e.g., `icon="bluesky"`) which get converted to `siBluesky` format for lookup.
- **OG images**: Each content type has an `og.png.ts` endpoint that renders an SVG template with Sharp. Uses Inter font from Google Fonts.
- **Navigation/social links**: Centralized in `src/shared/links.js` — edit there to update nav menu or social icons across the site.
- **Reading time**: Calculated inline in article/project pages at 200 WPM.

### Path Aliases (tsconfig.json)

- `@layouts/*` → `src/layouts/`
- `@components/*` → `src/components/`
- `@pages/*` → `src/pages/`
- `@assets/*` → `src/assets/`

### Integrations

Configured in `astro.config.mjs`: sitemap, robots-txt, MDX. Site URL from `SITE_URL` env var (defaults to `https://luther.io`). Shiki syntax highlighting with line wrapping.

## Environment

Copy `.env` from a team member or create one. Key variables:

- `SITE_URL` - Site base URL (defaults to `https://luther.io` if unset)

## Code Style

- TypeScript strict with `strictNullChecks`, `importsNotUsedAsValues: "error"`
- Absolute imports via path aliases (`@components/Icon.astro`, not `../../components/Icon.astro`)
- PascalCase for `.astro` components, camelCase for variables/functions
- Tailwind CSS for styling; `@tailwindcss/typography` for prose, `@tailwindcss/forms`, `@tailwindcss/container-queries`
- oxfmt (formatting), oxlint (linting)
- 2-space indentation

## Skills

Use the gitbutler skill to handle version control.
