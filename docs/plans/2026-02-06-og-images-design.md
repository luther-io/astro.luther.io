# OG Image Consolidation & Redesign

## Problem

Three nearly identical `og.png.ts` files (articles, projects, astrowp) duplicate the same SVG template with minor differences. The current design has issues:

- ~45 lines of duplicated SVG per file
- `@import url(...)` for Google Fonts doesn't work in Sharp's server-side SVG rendering
- No text wrapping — long titles overflow
- Plain visual design (black bg, white text, no hierarchy)

## Solution

### Architecture

Shared OG image generator using Satori (JSX-like template → SVG) + Sharp (SVG → PNG).

```
src/lib/og.ts              — shared generator: generateOgImage({ title, description, category })
src/lib/og-fonts.ts        — font loading (Inter Regular + Bold, bundled .woff files)
src/lib/fonts/             — Inter .woff files committed to repo

src/pages/articles/[slug]/og.png.ts   — thin wrapper (~15 lines)
src/pages/projects/[slug]/og.png.ts   — thin wrapper (~15 lines)
src/pages/astrowp/[slug]/og.png.ts    — thin wrapper (~15 lines)
```

### Visual Design

Minimal typographic layout on dark background (1200x630):

```
┌──────────────────────────────────────────────────┐
│                                                  │
│  ARTICLES                                        │  category: small caps, stone-500
│                                                  │
│  Building a Blogroll with                        │  title: Inter Bold, 48px, white
│  Astro Content Collections                       │  max 3 lines, auto-wrapped
│                                                  │
│  A walkthrough of fetching and                   │  description: Inter Regular, 24px
│  displaying RSS feeds...                         │  stone-400, max 2 lines
│                                                  │
│  ─────                                           │  separator: 60px, 2px, stone-700
│  luther.io                        Vid Luther     │  footer: stone-500
│                                                  │
└──────────────────────────────────────────────────┘
```

- Background: `#0c0a09` (stone-950)
- Padding: 60px all sides
- No images, gradients, or accent colors — clean type hierarchy

### Interface

```typescript
interface OgImageOptions {
  title: string;
  description?: string;
  category: string;  // "Articles" | "Projects" | "AstroWP"
}

export async function generateOgImage(options: OgImageOptions): Promise<Buffer>
```

### Dependencies

- `satori` (new) — template rendering with text wrapping and flexbox layout
- `sharp` (existing) — SVG to PNG conversion
- Inter .woff files (bundled in `src/lib/fonts/`)

### Files to Create

- `src/lib/og.ts`
- `src/lib/og-fonts.ts`
- `src/lib/fonts/inter-regular.woff`
- `src/lib/fonts/inter-bold.woff`

### Files to Modify

- `src/pages/articles/[slug]/og.png.ts` — replace with thin wrapper
- `src/pages/projects/[slug]/og.png.ts` — replace with thin wrapper
- `src/pages/astrowp/[slug]/og.png.ts` — replace with thin wrapper

### What Stays the Same

- URL structure (`/articles/foo/og.png`) — no breaking changes
- MetaData.astro OG image references
- `sharp` dependency
- Netlify deployment — all OG images are static assets generated at build time

## Decisions

- **Satori over raw SVG**: proper text wrapping, flexbox layout, reliable font embedding
- **Bundled fonts**: no network dependency during builds, fully deterministic
- **Minimal typography**: consistent with site's dark theme aesthetic
- **Keep astrowp**: still needed, shares the same template
