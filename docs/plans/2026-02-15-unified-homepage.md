# Unified Homepage Feed Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the current homepage with a unified chronological feed that interleaves original articles (from the `articles` content collection) with link posts (from `PUBLIC_INTERESTING_POSTS_FEED` RSS), with visual distinction between post types and client-side filtering.

**Architecture:** The homepage fetches both data sources at build time — articles via `getCollection("articles")`, link posts via `rss-parser` from the same RSS feed already used on `/blogroll/`. Both are normalized into a common `FeedItem` type, merged, sorted by date, and rendered with two distinct card treatments. Client-side vanilla JS handles filtering by type and tag. The `/blogroll/` page remains separate (it's "who you read," this is "what you found interesting").

**Tech Stack:** Astro content collections, `rss-parser` (already installed), Tailwind CSS, vanilla JS for filtering

---

## Important Context

### Data Sources

1. **Articles** — `getCollection("articles")` returns entries with `{ data: { title, description, publishDate, tags[] }, slug }`. Already used on current homepage.

2. **Link Posts** — `PUBLIC_INTERESTING_POSTS_FEED` RSS feed. Already fetched on `/blogroll/` using `rss-parser`. Each RSS item has `{ title, link, pubDate/isoDate, summary/content, creator }`.

### How blogroll.astro Currently Fetches RSS (lines 66-85)

```typescript
const parser = new Parser({ timeout: 15000 });
const feed = await parser.parseURL(import.meta.env.PUBLIC_INTERESTING_POSTS_FEED);
posts = (feed.items || []).map((item) => ({
  title: item.title || "Untitled",
  link: item.link || "#",
  pubDate: item.pubDate || item.isoDate,
  summary: item.summary || item.content,
  source: item.creator || feed.title,
}));
```

### Design: Two Card Treatments (from mockup at `docs/plans/luther-io-homepage-mockup.html`)

**Article card:** Standard row — bold title linking to `/articles/[slug]/`, excerpt below, meta row with date + tag pills. Clean background, bottom border separator.

**Link card:** Warm background tint (`#f0ede8`), `↗` arrow top-right, source domain shown in mono above title, title links externally in accent color, your commentary in italics. Rounded card, no bottom border (card is self-contained).

### Filter Pills

Row of pills at top: `All` | `Articles` | `Links` | then dynamic tag pills extracted from articles. "All" active by default. Client-side show/hide via `data-*` attributes.

### Navigation Change

Rename "Articles" → "Writing" in nav, pointing to `/` (the unified feed). The `/articles/` listing route stays functional for SEO and direct links, just not in the nav.

---

### Task 1: Create Feed Data Utility

**Files:**

- Create: `src/lib/feed.ts`

**Step 1: Write the feed utility**

```typescript
import { getCollection } from "astro:content";
import Parser from "rss-parser";

export interface FeedItem {
  type: "article" | "link";
  title: string;
  date: Date;
  slug?: string;
  description?: string;
  tags: string[];
  url?: string;
  domain?: string;
  commentary?: string;
  source?: string;
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export async function getFeedItems(): Promise<FeedItem[]> {
  const articles = await getCollection("articles");
  const articleItems: FeedItem[] = articles.map((entry) => ({
    type: "article" as const,
    title: entry.data.title,
    date: entry.data.publishDate,
    slug: entry.slug,
    description: entry.data.description,
    tags: entry.data.tags || [],
  }));

  let linkItems: FeedItem[] = [];
  try {
    const parser = new Parser({ timeout: 15000 });
    const feed = await parser.parseURL(import.meta.env.PUBLIC_INTERESTING_POSTS_FEED);
    linkItems = (feed.items || []).map((item) => ({
      type: "link" as const,
      title: item.title || "Untitled",
      date: new Date(item.pubDate || item.isoDate || Date.now()),
      url: item.link || "#",
      domain: extractDomain(item.link || ""),
      commentary: item.summary || item.content || undefined,
      source: item.creator || feed.title || undefined,
      tags: [],
    }));
  } catch (error) {
    console.error("Failed to fetch link posts RSS:", error);
  }

  return [...articleItems, ...linkItems].sort((a, b) => b.date.valueOf() - a.date.valueOf());
}

export function getAllTags(items: FeedItem[]): string[] {
  const tagSet = new Set<string>();
  for (const item of items) {
    for (const tag of item.tags) {
      tagSet.add(tag);
    }
  }
  return [...tagSet].sort();
}
```

**Step 2: Verify it compiles**

Run: `pnpm run build`
Expected: No type errors

**Step 3: Commit**

```
feat: add unified feed data utility (articles + link posts)
```

---

### Task 2: Create FeedArticleCard Component

**Files:**

- Create: `src/components/FeedArticleCard.astro`

**Step 1: Write the article card component**

This renders an article in the feed. Uses the editorial style from the mockup — clean row with bottom border, no background card.

```astro
---
interface Props {
  title: string;
  slug: string;
  description?: string;
  date: Date;
  tags: string[];
}

const { title, slug, description, date, tags } = Astro.props;

const readableDate = date.toLocaleDateString("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
});
---

<div class="py-6 border-b border-border-subtle">
  <h2 class="text-xl font-bold leading-snug mb-2">
    <a
      href={`/articles/${slug}/`}
      class="text-text no-underline hover:text-accent transition-colors duration-200"
    >
      {title}
    </a>
  </h2>
  {description && (
    <p class="text-muted text-[0.95rem] leading-relaxed mb-2.5">
      {description}
    </p>
  )}
  <div class="flex items-center gap-3 font-display text-xs text-muted">
    <time datetime={date.toISOString()}>{readableDate}</time>
    {tags.map((tag) => (
      <span class="bg-surface-raised px-2 py-0.5 rounded">{tag}</span>
    ))}
  </div>
</div>
```

Note: This uses theme token classes (`text-text`, `text-muted`, `border-border-subtle`, `bg-surface-raised`). If the editorial reskin (Plan A) has been applied, these resolve to the light theme colors. If not, they resolve to the current dark theme colors. Either way the component works — it's token-driven.

If tokens aren't available as Tailwind utilities yet, use the hardcoded equivalents from the mockup:

- `text-text` → `text-[#1a1a1a]` (light) or `text-stone-100` (dark)
- `text-muted` → `text-[#6b6b6b]` (light) or `text-stone-500` (dark)
- `border-border-subtle` → `border-[#e0dcd5]` (light) or `border-white/[0.06]` (dark)
- `bg-surface-raised` → `bg-[#e8e4dd]` (light) or `bg-white/[0.06]` (dark)

**Step 2: Commit**

```
feat: add FeedArticleCard component for unified feed
```

---

### Task 3: Create FeedLinkCard Component

**Files:**

- Create: `src/components/FeedLinkCard.astro`

**Step 1: Write the link post card component**

This renders a link post with the distinct warm-bg treatment from the mockup — tinted background, ↗ arrow, domain, italic commentary.

```astro
---
interface Props {
  title: string;
  url: string;
  domain?: string;
  commentary?: string;
  date: Date;
  tags: string[];
}

const { title, url, domain, commentary, date, tags } = Astro.props;

const readableDate = date.toLocaleDateString("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
});
---

<div class="relative bg-surface rounded-lg px-5 py-4 my-2">
  <span class="absolute top-4 right-4 text-accent font-semibold text-lg" aria-hidden="true">
    ↗
  </span>

  {domain && (
    <div class="font-display text-[0.7rem] text-muted mb-1.5">
      {domain}
    </div>
  )}

  <h2 class="text-[1.05rem] font-semibold leading-snug mb-1 pr-7">
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      class="text-accent no-underline hover:underline"
    >
      {title}
    </a>
  </h2>

  {commentary && (
    <p class="text-[0.9rem] text-text leading-relaxed italic">
      {commentary}
    </p>
  )}

  <div class="flex items-center gap-3 font-display text-[0.7rem] text-muted mt-2.5">
    <time datetime={date.toISOString()}>{readableDate}</time>
    {tags.map((tag) => (
      <span class="bg-surface-raised px-2 py-0.5 rounded">{tag}</span>
    ))}
  </div>
</div>
```

Same token note as Task 2 applies — use hardcoded color values if tokens aren't available as utilities.

**Step 2: Commit**

```
feat: add FeedLinkCard component for unified feed
```

---

### Task 4: Build the Unified Homepage

**Files:**

- Modify: `src/pages/index.astro`

**Step 1: Rewrite index.astro with the unified feed**

Replace the entire file. The new page:

- Fetches both articles and RSS link posts via `getFeedItems()`
- Extracts all tags via `getAllTags()`
- Renders a section label, legend, filter pills, and the feed
- Includes client-side `<script>` for filtering

```astro
---
import BaseLayout from "@layouts/BaseLayout.astro";
import FeedArticleCard from "@components/FeedArticleCard.astro";
import FeedLinkCard from "@components/FeedLinkCard.astro";
import { getFeedItems, getAllTags } from "../lib/feed";

const items = await getFeedItems();
const tags = getAllTags(items);
---

<BaseLayout
  title="Vid Luther — Writing & Links"
  description="Articles and interesting links from Vid Luther"
>
  <section class="max-w-[760px] mx-auto px-6 py-10">
    <!-- Section label -->
    <p class="font-display text-[0.7rem] uppercase tracking-[2px] text-muted mb-6">
      Writing & Links
    </p>

    <!-- Legend -->
    <div class="flex gap-5 items-center mb-7 p-3 px-4 border border-dashed border-border-subtle rounded-md">
      <div class="flex items-center gap-1.5 font-display text-[0.7rem] text-muted">
        <div class="w-7 h-4 rounded bg-bg border border-border-subtle"></div>
        Original articles
      </div>
      <div class="flex items-center gap-1.5 font-display text-[0.7rem] text-muted">
        <div class="w-7 h-4 rounded bg-surface"></div>
        Links — stuff I found interesting
      </div>
    </div>

    <!-- Filter pills -->
    <div class="flex gap-2 flex-wrap mb-8" id="filter-pills">
      <button
        class="filter-pill active font-display text-xs px-3.5 py-1.5 border rounded-full cursor-pointer transition-all duration-200 bg-text text-bg border-text"
        data-filter="all"
      >
        All
      </button>
      <button
        class="filter-pill font-display text-xs px-3.5 py-1.5 border rounded-full cursor-pointer transition-all duration-200 bg-transparent text-muted border-border-subtle hover:border-text hover:text-text"
        data-filter="article"
      >
        Articles
      </button>
      <button
        class="filter-pill font-display text-xs px-3.5 py-1.5 border rounded-full cursor-pointer transition-all duration-200 bg-transparent text-muted border-border-subtle hover:border-text hover:text-text"
        data-filter="link"
      >
        Links
      </button>
      {tags.map((tag) => (
        <button
          class="filter-pill font-display text-xs px-3.5 py-1.5 border rounded-full cursor-pointer transition-all duration-200 bg-transparent text-muted border-border-subtle hover:border-text hover:text-text"
          data-filter={`tag:${tag}`}
        >
          {tag}
        </button>
      ))}
    </div>

    <!-- Feed -->
    <div class="flex flex-col gap-0" id="feed">
      {items.map((item) => (
        <div
          data-type={item.type}
          data-tags={item.tags.join(",")}
          class="feed-entry"
        >
          {item.type === "article" && item.slug ? (
            <FeedArticleCard
              title={item.title}
              slug={item.slug}
              description={item.description}
              date={item.date}
              tags={item.tags}
            />
          ) : item.type === "link" && item.url ? (
            <FeedLinkCard
              title={item.title}
              url={item.url}
              domain={item.domain}
              commentary={item.commentary}
              date={item.date}
              tags={item.tags}
            />
          ) : null}
        </div>
      ))}
    </div>
  </section>

  <script>
    function initFilters() {
      const pills = document.querySelectorAll<HTMLButtonElement>(".filter-pill");
      const entries = document.querySelectorAll<HTMLElement>(".feed-entry");

      function setActive(pill: HTMLButtonElement) {
        pills.forEach((p) => {
          p.classList.remove("active", "bg-text", "text-bg", "border-text");
          p.classList.add("bg-transparent", "text-muted", "border-border-subtle");
        });
        pill.classList.remove("bg-transparent", "text-muted", "border-border-subtle");
        pill.classList.add("active", "bg-text", "text-bg", "border-text");
      }

      function applyFilter(filter: string) {
        entries.forEach((entry) => {
          const type = entry.dataset.type || "";
          const entryTags = (entry.dataset.tags || "").split(",").filter(Boolean);

          let show = false;
          if (filter === "all") {
            show = true;
          } else if (filter === "article" || filter === "link") {
            show = type === filter;
          } else if (filter.startsWith("tag:")) {
            show = entryTags.includes(filter.slice(4));
          }

          entry.style.display = show ? "" : "none";
        });
      }

      pills.forEach((pill) => {
        pill.addEventListener("click", () => {
          setActive(pill);
          applyFilter(pill.dataset.filter || "all");
        });
      });
    }

    initFilters();
  </script>
</BaseLayout>
```

**Important note on Tailwind token classes:** The template above uses token-based classes like `bg-text`, `text-bg`, `text-muted`, `border-border-subtle`, `bg-surface`. These assume the `@theme` block in `global.css` defines these tokens and Tailwind v4 generates the corresponding utility classes. Verify these work at runtime. If Tailwind doesn't generate them (e.g. `bg-text` might not auto-derive from `--color-text`), use hardcoded equivalents:

- `bg-text` → `bg-[#1a1a1a]`
- `text-bg` → `text-[#faf9f7]`
- `text-muted` → `text-[#6b6b6b]`
- `border-border-subtle` → `border-[#e0dcd5]`
- `bg-surface` → `bg-[#f0ede8]`
- `bg-surface-raised` → `bg-[#e8e4dd]`

The `<script>` classList manipulation must also match whatever class names are actually used.

**Step 2: Verify in browser**

Run: `pnpm run dev`

Expected:

- Unified feed with articles and link posts interleaved chronologically
- Articles: clean rows with title linking to article page, excerpt, date + tags
- Link posts: warm bg, ↗ arrow, domain in mono, title links externally, italic commentary
- Filter pills: clicking "All" shows everything, "Articles" shows only articles, "Links" shows only link posts, tag pills filter by tag
- Legend explains the two visual treatments

**Step 3: Commit**

```
feat: replace homepage with unified articles + links feed
```

---

### Task 5: Update Navigation

**Files:**

- Modify: `src/shared/links.js`

**Step 1: Update nav links**

Change "Articles" to "Writing" and point it to `/` (the unified feed homepage). The `/articles/` route still works for direct access and SEO, just not in the nav.

```javascript
export const textLinks = [
  { label: "Writing", href: "/" },
  { label: "Projects", href: "/projects/" },
  { label: "Blogroll", href: "/blogroll/" },
  { label: "About", href: "/about/" },
];
```

**Step 2: Verify Nav active state**

The existing active-state logic in `Nav.astro` already handles `/` correctly:

```
currentPath === href || (currentPath.startsWith(href) && href !== "/")
```

It only does exact match for `/`, so "Writing" highlights only on the homepage. No Nav.astro change needed.

**Step 3: Verify in browser**

Expected: "Writing" shows as active on homepage, other nav items work

**Step 4: Commit**

```
feat: rename Articles nav to Writing, link to unified feed
```

---

### Task 6: Lint, Format, and Full Build

**Step 1: Run lint**

Run: `pnpm run lint`
Expected: No errors

**Step 2: Run format**

Run: `pnpm run fmt:check`
If issues: `pnpm run fmt`

**Step 3: Run full build**

Run: `pnpm run build`
Expected: Clean build, no type errors, all pages render

**Step 4: Commit any fixes**

```
chore: fix lint/format after unified homepage
```

---

## Dependencies and Notes

- **Relationship to Editorial Reskin plan:** These plans are independent. If the reskin has been applied, the token-based classes in the components will resolve to the light theme. If not, they resolve to the current dark theme. The components work either way.
- **`/blogroll/` stays untouched.** It serves a different purpose: "who you read" (OPML blog list + paginated interesting posts). The unified homepage is "what you've written and found."
- **RSS at `/rss.xml`** currently only includes articles. Adding link posts to the RSS feed would be a separate future enhancement.
- **No pagination on homepage feed.** The mockup doesn't show pagination. If the combined feed grows large, pagination or "load more" could be added later but is out of scope here.
- **RSS items have no tags.** The `tags` array will be empty for link posts. This means tag filter pills only filter articles. If you want link posts to be taggable, that requires either parsing RSS categories or adding a separate data source for link metadata — out of scope.
