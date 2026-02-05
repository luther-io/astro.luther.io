# Blogroll Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a `/blogroll/` page with side-by-side layout showing blogs from FeedLand OPML and highlighted posts from FeedLand RSS.

**Architecture:** Static page fetching external OPML/RSS at build time using dedicated parsing libraries. Two-column desktop layout, stacked mobile. Follow existing ArticlePreview component patterns.

**Tech Stack:** Astro 5.17+, TypeScript, Tailwind CSS v4, `opml` package, `rss-parser` package

---

## Task 1: Install Dependencies

**Files:**

- Modify: `package.json`

**Step 1: Install opml and rss-parser packages**

Run: `pnpm add opml rss-parser`

Expected: Packages added to dependencies, pnpm-lock.yaml updated

**Step 2: Verify installation**

Run: `pnpm list opml rss-parser`

Expected: Both packages listed with versions

**Step 3: Commit**

```bash
but status --json
but commit blogroll-feature -m "deps: add opml and rss-parser for blogroll feature" --files <package.json-id>,<pnpm-lock-id>
```

---

## Task 2: Create BlogRollItem Component

**Files:**

- Create: `src/components/BlogRollItem.astro`

**Step 1: Write the component**

Create `src/components/BlogRollItem.astro`:

```typescript
---
interface Props {
  title: string;
  htmlUrl?: string;
  xmlUrl?: string;
  description?: string;
}

const { title, htmlUrl, xmlUrl, description } = Astro.props;
const url = htmlUrl || xmlUrl || "#";
---

<div class="py-3 border-b border-white/[0.06] last:border-0">
  <a
    href={url}
    target="_blank"
    rel="noopener noreferrer"
    class="block group"
  >
    <h3 class="font-medium text-stone-100 group-hover:text-accent transition-colors duration-200 mb-1">
      {title}
    </h3>
    {description && (
      <p class="text-sm text-stone-500 leading-relaxed">
        {description}
      </p>
    )}
  </a>
</div>
```

**Step 2: Verify file created**

Run: `cat src/components/BlogRollItem.astro | head -5`

Expected: File contains Props interface

**Step 3: Commit**

```bash
but status --json
but commit blogroll-feature -m "feat: add BlogRollItem component" --files <file-id>
```

---

## Task 3: Create HighlightedPost Component

**Files:**

- Create: `src/components/HighlightedPost.astro`

**Step 1: Write the component**

Create `src/components/HighlightedPost.astro`:

```typescript
---
interface Props {
  title: string;
  link: string;
  pubDate?: Date | string;
  contentSnippet?: string;
  source?: string;
}

const { title, link, pubDate, contentSnippet, source } = Astro.props;

let readableDate = "Recently";
if (pubDate) {
  const date = typeof pubDate === "string" ? new Date(pubDate) : pubDate;
  readableDate = date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
---

<article class="group">
  <a
    href={link}
    target="_blank"
    rel="noopener noreferrer"
    class="block p-4 rounded-lg border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] hover:border-accent/30 transition-all duration-300"
  >
    <h3 class="font-medium text-stone-100 group-hover:text-accent transition-colors duration-200 mb-2 leading-snug">
      {title}
    </h3>

    <div class="flex items-center gap-2 text-xs text-stone-600 mb-2">
      {source && <span>{source}</span>}
      {source && <span class="text-stone-700">•</span>}
      <time>{readableDate}</time>
    </div>

    {contentSnippet && (
      <p class="text-sm text-stone-400 line-clamp-3 leading-relaxed">
        {contentSnippet}
      </p>
    )}
  </a>
</article>
```

**Step 2: Verify file created**

Run: `cat src/components/HighlightedPost.astro | head -5`

Expected: File contains Props interface

**Step 3: Commit**

```bash
but status --json
but commit blogroll-feature -m "feat: add HighlightedPost component" --files <file-id>
```

---

## Task 4: Create Blogroll Page Structure

**Files:**

- Create: `src/pages/blogroll.astro`

**Step 1: Create basic page skeleton**

Create `src/pages/blogroll.astro`:

```typescript
---
import BaseLayout from "@layouts/BaseLayout.astro";
import BlogRollItem from "@components/BlogRollItem.astro";
import HighlightedPost from "@components/HighlightedPost.astro";

// Placeholder data - will implement fetching next
const blogs = [];
const posts = [];

function generateAccentColor(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = hash % 360;
  return `hsl(${hue}, 70%, 50%)`;
}

const accentColor = generateAccentColor("Blogroll");
---

<BaseLayout
  title="Blogroll - Blogs I'm Reading"
  description="A collection of blogs I follow and posts worth sharing"
>
  <style define:vars={{ accentColor }}>
    .accent {
      color: var(--accentColor);
    }
    .bg-accent {
      background-color: var(--accentColor);
    }
  </style>

  <section class="max-w-7xl mx-auto px-6 py-12 sm:py-16">
    <!-- Page Header -->
    <div class="mb-10" style="animation: fade-up 0.5s ease-out both;">
      <div class="flex items-center gap-4 mb-3">
        <div class="w-8 h-[3px] rounded-full bg-accent"></div>
        <h1 class="font-display font-bold text-2xl sm:text-3xl text-stone-100 tracking-tight">
          Blogroll
        </h1>
      </div>
      <p class="text-stone-500 text-sm sm:text-base max-w-lg leading-relaxed pl-12">
        Blogs I'm reading and posts worth sharing.
      </p>
    </div>

    <!-- Two Column Layout -->
    <div
      class="grid grid-cols-1 md:grid-cols-[2fr_3fr] gap-8"
      style="animation: fade-up 0.5s ease-out 0.1s both;"
    >
      <!-- Left: Blog Roll -->
      <div>
        <h2 class="font-display font-bold text-xl text-stone-100 mb-4">
          Blogs I'm Reading
        </h2>
        <div class="space-y-0">
          {blogs.length === 0 && (
            <p class="text-stone-500 text-sm">Loading blogs...</p>
          )}
          {blogs.map((blog) => (
            <BlogRollItem {...blog} />
          ))}
        </div>
      </div>

      <!-- Right: Highlighted Posts -->
      <div>
        <h2 class="font-display font-bold text-xl text-stone-100 mb-4">
          Posts Worth Sharing
        </h2>
        <div class="space-y-4">
          {posts.length === 0 && (
            <p class="text-stone-500 text-sm">Loading posts...</p>
          )}
          {posts.map((post) => (
            <HighlightedPost {...post} />
          ))}
        </div>
      </div>
    </div>
  </section>
</BaseLayout>
```

**Step 2: Verify page renders**

Run: `pnpm run dev`

Navigate to: `http://localhost:4321/blogroll/`

Expected: Page renders with placeholders, no errors

**Step 3: Stop dev server and commit**

Run: `Ctrl+C` to stop server

```bash
but status --json
but commit blogroll-feature -m "feat: add blogroll page skeleton with layout" --files <file-id>
```

---

## Task 5: Implement OPML Fetching

**Files:**

- Modify: `src/pages/blogroll.astro`

**Step 1: Add OPML parsing imports and fetch logic**

Replace the placeholder data section (lines 5-6) with:

```typescript
import * as OPML from "opml";

// Fetch and parse OPML
interface Blog {
  title: string;
  htmlUrl?: string;
  xmlUrl?: string;
  description?: string;
}

let blogs: Blog[] = [];
let opmlError: string | null = null;

try {
  const opmlResponse = await fetch("https://feedland.org/opml?screenname=V", {
    signal: AbortSignal.timeout(15000),
  });

  if (!opmlResponse.ok) {
    throw new Error(`OPML fetch failed: ${opmlResponse.status}`);
  }

  const opmlText = await opmlResponse.text();
  const parsed = OPML.parse(opmlText);

  // Flatten nested outlines and extract blog data
  const extractOutlines = (outlines: any[]): Blog[] => {
    const results: Blog[] = [];
    for (const outline of outlines) {
      if (outline.text || outline.title) {
        results.push({
          title: outline.text || outline.title,
          htmlUrl: outline.htmlUrl,
          xmlUrl: outline.xmlUrl,
          description: outline.description,
        });
      }
      if (outline.children && outline.children.length > 0) {
        results.push(...extractOutlines(outline.children));
      }
    }
    return results;
  };

  if (parsed.opml?.body?.outline) {
    blogs = extractOutlines(
      Array.isArray(parsed.opml.body.outline)
        ? parsed.opml.body.outline
        : [parsed.opml.body.outline],
    );
  }
} catch (error) {
  console.error("Failed to fetch OPML:", error);
  opmlError = error instanceof Error ? error.message : "Unknown error";
}

// Placeholder for posts - will implement next
const posts = [];
```

**Step 2: Update blog roll section to show error state**

Replace the blog roll empty state check:

```typescript
{blogs.length === 0 && !opmlError && (
  <p class="text-stone-500 text-sm">Loading blogs...</p>
)}
{opmlError && (
  <p class="text-red-400 text-sm">Failed to load blogs: {opmlError}</p>
)}
```

**Step 3: Test OPML fetching**

Run: `pnpm run build`

Expected: Build succeeds, OPML data fetched

Run: `pnpm run preview`

Navigate to: `http://localhost:4321/blogroll/`

Expected: Blogs list populated with data from OPML

**Step 4: Stop preview and commit**

```bash
but status --json
but commit blogroll-feature -m "feat: implement OPML fetching for blog roll" --files <file-id>
```

---

## Task 6: Implement RSS Fetching

**Files:**

- Modify: `src/pages/blogroll.astro`

**Step 1: Add RSS parser import and fetch logic**

Add import after OPML import:

```typescript
import Parser from "rss-parser";
```

Replace the posts placeholder with:

```typescript
// Fetch and parse RSS feed
interface Post {
  title: string;
  link: string;
  pubDate?: string;
  contentSnippet?: string;
  source?: string;
}

let posts: Post[] = [];
let rssError: string | null = null;

try {
  const parser = new Parser({
    timeout: 15000,
  });

  const feed = await parser.parseURL("http://data.feedland.org/feeds/V.xml");

  posts = (feed.items || []).map((item) => ({
    title: item.title || "Untitled",
    link: item.link || "#",
    pubDate: item.pubDate || item.isoDate,
    contentSnippet: item.contentSnippet || item.content,
    source: item.creator || feed.title,
  }));
} catch (error) {
  console.error("Failed to fetch RSS:", error);
  rssError = error instanceof Error ? error.message : "Unknown error";
}
```

**Step 2: Update posts section to show error state**

Replace the posts empty state check:

```typescript
{posts.length === 0 && !rssError && (
  <p class="text-stone-500 text-sm">Loading posts...</p>
)}
{rssError && (
  <p class="text-red-400 text-sm">Failed to load posts: {rssError}</p>
)}
```

**Step 3: Test RSS fetching**

Run: `pnpm run build`

Expected: Build succeeds, RSS data fetched

Run: `pnpm run preview`

Navigate to: `http://localhost:4321/blogroll/`

Expected: Both blogs and posts populated with real data

**Step 4: Stop preview and commit**

```bash
but status --json
but commit blogroll-feature -m "feat: implement RSS fetching for highlighted posts" --files <file-id>
```

---

## Task 7: Add Navigation Link

**Files:**

- Modify: `src/shared/links.js`

**Step 1: Add blogroll to navigation**

Add the blogroll link after "Projects":

```javascript
export const textLinks = [
  { label: "Articles", href: "/articles/" },
  { label: "Projects", href: "/projects/" },
  { label: "Blogroll", href: "/blogroll/" },
  { label: "About", href: "/about/" },
  // { label: "Resume", href: "/vidluther-resume.html" },
];
```

**Step 2: Verify navigation updated**

Run: `pnpm run dev`

Navigate to: `http://localhost:4321/`

Expected: "Blogroll" link visible in navigation

**Step 3: Stop dev server and commit**

```bash
but status --json
but commit blogroll-feature -m "feat: add blogroll link to navigation" --files <file-id>
```

---

## Task 8: Manual Testing & Refinement

**Files:**

- Modify: `src/pages/blogroll.astro` (if adjustments needed)
- Modify: `src/components/BlogRollItem.astro` (if adjustments needed)
- Modify: `src/components/HighlightedPost.astro` (if adjustments needed)

**Step 1: Full visual testing**

Run: `pnpm run dev`

Test checklist:

- [ ] Desktop layout: two columns side by side
- [ ] Mobile layout: stacks vertically (highlighted posts first)
- [ ] Blog titles are clickable and open in new tab
- [ ] Post titles are clickable and open in new tab
- [ ] Hover states work (accent color transitions)
- [ ] Dates format correctly
- [ ] Excerpts truncate at 3 lines
- [ ] Error states display if fetch fails
- [ ] Accent color generates from "Blogroll" title
- [ ] Page animations (fade-up) work

**Step 2: Test build performance**

Run: `pnpm run build`

Expected: Build completes in reasonable time (< 30 seconds), no timeout errors

**Step 3: Make any necessary styling adjustments**

If spacing, colors, or layout need tweaking, make changes and test again.

**Step 4: Commit any refinements**

```bash
but status --json
but commit blogroll-feature -m "polish: refine blogroll styling and layout" --files <file-ids>
```

---

## Task 9: Final Verification & Documentation

**Files:**

- Create: `docs/plans/2026-02-05-blogroll-verification.md`

**Step 1: Run all checks**

```bash
pnpm run lint
pnpm run fmt:check
pnpm run build
```

Expected: All checks pass

**Step 2: Document verification results**

Create `docs/plans/2026-02-05-blogroll-verification.md`:

```markdown
# Blogroll Feature Verification

## Completion Date

[Current Date]

## Features Implemented

- [x] OPML fetching from FeedLand
- [x] RSS feed parsing for highlighted posts
- [x] Two-column desktop layout
- [x] Mobile-responsive stacking
- [x] BlogRollItem component
- [x] HighlightedPost component
- [x] Navigation link added
- [x] Error handling for fetch failures
- [x] Accent color generation

## Testing Results

- Desktop layout: ✓
- Mobile layout: ✓
- External links: ✓
- Hover states: ✓
- Build performance: ✓
- Error states: ✓

## Known Issues

[List any issues or future improvements]

## Next Steps

- Consider implementing option D (tabs/toggle) for comparison
- Add RSS feed autodiscovery for blogs
- Consider caching strategy for faster dev builds
```

**Step 3: Commit documentation**

```bash
but status --json
but commit blogroll-feature -m "docs: add blogroll verification document" --files <file-id>
```

---

## Task 10: Final Commit & Review

**Files:**

- All modified files

**Step 1: Review all changes**

```bash
but status --json
```

Expected: All changes committed to blogroll-feature branch

**Step 2: Squash commits if desired**

Optional - if commit history needs cleanup:

```bash
but squash blogroll-feature
```

**Step 3: Push branch**

```bash
but push blogroll-feature
```

Expected: Branch pushed to remote

**Step 4: Ready for PR or merge**

Feature complete and ready for:

- Creating a pull request (use @gitbutler:pr new)
- Direct merge to main
- Further testing before integration

---

## Success Criteria

✅ `/blogroll/` page accessible and renders correctly
✅ OPML data fetched and displayed in left column
✅ RSS data fetched and displayed in right column
✅ Mobile responsive (stacks vertically)
✅ Desktop responsive (two columns)
✅ Navigation link works
✅ All external links open in new tabs
✅ Error states handled gracefully
✅ Build succeeds without errors
✅ Follows existing site patterns and styling

## Future Enhancements (Not in Scope)

- Option D implementation (tabs/toggle layout)
- RSS feed caching for faster builds
- Favicon fetching for blog roll items
- Search/filter functionality
- RSS autodiscovery for blogs without feeds
