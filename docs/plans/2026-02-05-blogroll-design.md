# Blogroll & Highlighted Posts Design

## Overview

Add a dedicated `/blogroll/` page that displays:

1. **Blog Roll**: Blogs the user is reading (from FeedLand OPML)
2. **Highlighted Posts**: Individual posts worth sharing (from FeedLand RSS)

## Data Sources

- **OPML**: `https://feedland.org/opml?screenname=V` - list of subscribed blogs
- **RSS**: `http://data.feedland.org/feeds/V.xml` - highlighted/shared posts

## Architecture

### Dependencies

- `opml` - OPML parsing
- `rss-parser` - RSS/Atom feed parsing

### Data Fetching

Both fetches happen at build time in the Astro page frontmatter:

```typescript
// OPML fetch
const opmlResponse = await fetch("https://feedland.org/opml?screenname=V");
const opmlText = await opmlResponse.text();
const parsed = parseOPML(opmlText);
// Extract: title, feedUrl, siteUrl, description

// RSS fetch
const parser = new RSSParser();
const feed = await parser.parseURL("http://data.feedland.org/feeds/V.xml");
// Extract: title, link, pubDate, contentSnippet, source
```

## Page Layout (Option C: Side by Side)

### Desktop (md+)

- Left column (40%): "Blogs I'm Reading" - scrollable OPML list
- Right column (60%): "Highlighted Posts" - chronological RSS feed
- Independent scroll for each column

### Mobile

- Stacks vertically: Highlighted posts first, blog roll below

### Header

- Accent line + title + subtitle (matches articles.astro pattern)
- Positioned above two-column split

## Components

### New Files

- `src/pages/blogroll.astro` - Main page with data fetching
- `src/components/BlogRollItem.astro` - Individual blog entry
- `src/components/HighlightedPost.astro` - Individual post card

### Data Flow

```
blogroll.astro (fetch + parse)
  ├─> BlogRollItem.astro (blog metadata)
  └─> HighlightedPost.astro (post data)
```

## Styling

### Blog Roll (Left)

- Compact list style
- Blog title link (stone-100, hover accent)
- Optional favicon (16x16)
- Description (stone-500, text-sm)
- Border-bottom dividers (py-3)

### Highlighted Posts (Right)

- Card-based layout
- Post title (stone-100, font-medium)
- Source blog + date (stone-600, text-xs)
- Excerpt (stone-400, text-sm, 2-3 line clamp)
- Hover: accent border
- Spacing: space-y-4

### Responsive

- Desktop: `grid grid-cols-[2fr_3fr] gap-8`
- Mobile: stack full-width

### Colors

- Generate accent from "Blogroll" title (existing hash → HSL)
- Stone palette for backgrounds/text

## Error Handling

### Fetch Failures

- Wrap in try/catch
- Show graceful error message vs. breaking build
- Optional: JSON fallback for local dev

### Edge Cases

- Nested OPML outlines: flatten
- Missing RSS excerpts: hide excerpt section
- Missing dates: show "Recently" or hide
- Add 10-15s timeout to fetches

## Build Performance

- Fetches happen once per build (static)
- Cache responses in dev mode
- No runtime fetching

## Navigation

Add to `src/shared/links.js`:

```javascript
{ label: "Blogroll", href: "/blogroll/" }
```

## Alternative Layout (Option D)

For comparison, option D would use tabs/toggle:

- Single column layout
- Toggle button: "Blogs I Follow" / "Posts I'm Reading"
- Swap content client-side (or separate pages)

We're implementing option C first to see how it feels in practice.
