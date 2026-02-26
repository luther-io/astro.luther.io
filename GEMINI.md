# GEMINI.md - Agentic Coding Assistant Guide

## Build Commands

- `pnpm install` - Install dependencies
- `pnpm run dev` - Start local dev server at localhost:4321
- `pnpm run build` - Run type check and build production site to ./dist/
- `pnpm run preview` - Preview build locally
- `pnpm run astro ...` - Run CLI commands like `astro add`, `astro check`

## Version Control (GitButler)

- **Primary CLI**: ALWAYS use `but` (GitButler CLI) instead of `git` for version control operations.
- `but commit -m "message"` - Commit changes.
- `but push` - Push changes.
- `but absorb` - Amend/incorporate changes into the current commit.
- `but setup` - Initialize GitButler for the repo.
- `but -h` - View help for available commands.

## Project Architecture

- **Framework**: Astro 5.17+ with TypeScript and Tailwind CSS
- **Deployment**: `output: "static"` with `@astrojs/netlify` adapter, deployed to Netlify. Most pages are statically prerendered; the homepage links column is a server island (`server:defer`) that fetches fresh on each request. Compatible with Netlify redirects (via `_redirects`).
- **Content**: MDX/Markdown files for articles and projects in `src/content/`
- **Data Schema**: Content collections defined in `src/content/config.ts`
- **Routing**: File-based routing with dynamic routes for articles and projects
- **Image Optimization**: Uses Sharp for image processing
- **Analytics**: Umami analytics integration
- **OG Images**: Dynamic OG image generation using Satori + Sharp

## Code Style & Conventions

- **TypeScript**: Strict type checking, use explicit types for function args/returns
- **Imports**: Use absolute imports with path aliases (`@components`, `@layouts`, etc.)
- **Component Structure**: Components in `src/components`, pages in `src/pages`
- **Naming**: PascalCase for components, camelCase for variables/functions
- **CSS**: TailwindCSS for styling with typography, forms, and container plugins
- **Error Handling**: Use proper TypeScript null/undefined checks, provide fallbacks

## Formatting

- oxfmt for code formatting
- oxlint for linting
- 2-space indentation, single quotes preferred
