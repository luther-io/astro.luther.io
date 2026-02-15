# Editorial Reskin Implementation Plan

> **For Claude:** REQUIRED SUB-SKILLS:
>
> - Use superpowers:executing-plans to implement this plan task-by-task.
> - Use frontend-design:frontend-design for all visual/styling work — it ensures high design quality and avoids generic AI aesthetics.

**Goal:** Swap the current dark stone theme for the warm, light editorial aesthetic from the mockup — light background, warm accent, serif + mono typography.

**Architecture:** CSS-first approach. Update `global.css` theme tokens, swap Google Fonts in `MetaData.astro`, then adjust each component's Tailwind classes to work against the light background. No structural HTML changes — just colors, fonts, and border treatments.

**Tech Stack:** Tailwind CSS v4 theme tokens, Google Fonts (JetBrains Mono + Source Serif 4)

---

## Important Context

### Current Design Tokens (in `src/styles/global.css`)

```css
@theme {
  --font-display: "Plus Jakarta Sans", system-ui, sans-serif;
  --font-body: "Outfit", system-ui, sans-serif;
  --font-accent: "Newsreader", Georgia, serif;
  --color-surface: #1c1917;
  --color-surface-raised: #292524;
  --color-border-subtle: #292524;
  --color-accent: #f97316;
  --color-accent-hover: #fb923c;
  --color-muted: #a8a29e;
}
body {
  background-color: #0c0a09;
  color: #fafaf9;
}
```

### Target Design Tokens (from mockup)

```css
--bg: #faf9f7; /* warm off-white */
--text: #1a1a1a; /* near-black */
--muted: #6b6b6b; /* mid-gray */
--accent: #c44d2b; /* warm red-orange */
--link-bg: #f0ede8; /* warm tinted card bg */
--border: #e0dcd5; /* warm border */
--tag-bg: #e8e4dd; /* tag pill bg */
```

### Typography Change

- **Display/mono:** JetBrains Mono (site name, nav, labels, meta, tags)
- **Body/serif:** Source Serif 4 (body text, headings, prose)

### Color Substitution Cheat Sheet

| Current (dark)                     | New (light)                  |
| ---------------------------------- | ---------------------------- |
| `bg-[#0c0a09]`                     | `bg-[#faf9f7]`               |
| `text-stone-50`, `text-stone-100`  | `text-[#1a1a1a]`             |
| `text-stone-400`, `text-stone-500` | `text-[#6b6b6b]`             |
| `text-stone-600`, `text-stone-700` | `text-[#6b6b6b]`             |
| `border-white/[0.06]`              | `border-[#e0dcd5]`           |
| `border-white/[0.12]`              | `border-[#c4bfb6]`           |
| `bg-white/[0.02]`                  | `bg-transparent`             |
| `bg-white/[0.04]`                  | `bg-[#f0ede8]`               |
| `bg-white/[0.06]`                  | `bg-[#e8e4dd]`               |
| `hover:bg-white/[0.04]`            | `hover:bg-[#f0ede8]`         |
| `ring-offset-[#0c0a09]`            | `ring-offset-[#faf9f7]`      |
| `text-accent` (orange)             | `text-accent` (now warm red) |

### Files That Will Change

- `src/styles/global.css` — theme tokens, body styles, scrollbar, selection
- `src/components/MetaData.astro` — Google Fonts link
- `src/components/Nav.astro` — bg colors, text colors, border
- `src/components/Footer.astro` — text colors, border
- `src/pages/index.astro` — card bg, text, border colors
- `src/components/ArticlePreview.astro` — card colors
- `src/components/HighlightedPost.astro` — card colors
- `src/components/Pill.astro` — pill colors
- `src/pages/blogroll.astro` — section colors
- `src/pages/articles.astro` — listing page colors
- `src/pages/projects.astro` — listing page colors
- `src/pages/articles/[...slug].astro` — prose overrides (dark→light)
- `src/pages/projects/[...slug].astro` — prose overrides
- `src/pages/about.astro` — text colors

---

### Task 1: Update Theme Tokens and Fonts

**Files:**

- Modify: `src/styles/global.css`
- Modify: `src/components/MetaData.astro`

**Step 1: Update `global.css` theme tokens and body**

Replace the entire `@theme` block, body, scrollbar, and selection styles:

```css
@import "tailwindcss";

@theme {
  --font-display: "JetBrains Mono", ui-monospace, monospace;
  --font-body: "Source Serif 4", Georgia, serif;
  --font-accent: "Source Serif 4", Georgia, serif;

  --color-bg: #faf9f7;
  --color-surface: #f0ede8;
  --color-surface-raised: #e8e4dd;
  --color-border-subtle: #e0dcd5;
  --color-accent: #c44d2b;
  --color-accent-hover: #a83d22;
  --color-muted: #6b6b6b;
  --color-text: #1a1a1a;
  --color-tag-bg: #e8e4dd;
}

html {
  scroll-behavior: smooth;
}

body {
  background-color: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-body);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

/* Entrance animations */
@keyframes fade-up {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

/* Scrollbar */
::-webkit-scrollbar {
  width: 6px;
}
::-webkit-scrollbar-track {
  background: var(--color-bg);
}
::-webkit-scrollbar-thumb {
  background: #c4bfb6;
  border-radius: 3px;
}
::-webkit-scrollbar-thumb:hover {
  background: #a8a29e;
}

/* Selection */
::selection {
  background-color: rgba(196, 77, 43, 0.2);
  color: var(--color-text);
}
```

**Step 2: Update Google Fonts in MetaData.astro**

In `src/components/MetaData.astro`, replace the Google Fonts `<link>` tag (line 37):

```html
<link
  href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Source+Serif+4:ital,opsz,wght@0,6..72,400;0,6..72,600;0,6..72,700;1,6..72,400&display=swap"
  rel="stylesheet"
/>
```

**Step 3: Run dev server and verify fonts load**

Run: `pnpm run dev`
Expected: Site loads with new fonts visible, light background

**Step 4: Commit**

```
feat: update theme tokens and fonts to editorial light theme
```

---

### Task 2: Update Nav Component

**Files:**

- Modify: `src/components/Nav.astro`

**Step 1: Update Nav styling**

Apply the color substitution cheat sheet above. Key changes:

- Header bg: `bg-[#0c0a09]/80` → `bg-[#faf9f7]/90`
- Border: `border-white/[0.06]` → `border-[#e0dcd5]`
- Site name: `text-stone-100` → `text-[#1a1a1a]`
- VLMonogram color prop: `#f97316` → `#c44d2b`
- Nav links inactive: `text-stone-500 hover:text-stone-200` → `text-[#6b6b6b] hover:text-[#1a1a1a]`
- Nav links: add `lowercase`, remove `uppercase tracking-widest` to match mockup style
- Mobile menu bg: `bg-[#0c0a09]/95` → `bg-[#faf9f7]/95`
- Mobile link inactive: `text-stone-400 hover:text-stone-200 hover:bg-white/[0.04]` → `text-[#6b6b6b] hover:text-[#1a1a1a] hover:bg-black/[0.04]`
- Mobile menu button: `text-stone-400 hover:text-stone-200 hover:bg-white/[0.06]` → `text-[#6b6b6b] hover:text-[#1a1a1a] hover:bg-black/[0.04]`

**Step 2: Verify nav in browser**

Expected: Light nav bar, warm borders, mono font for links, accent color on active

**Step 3: Commit**

```
style: update Nav to light editorial theme
```

---

### Task 3: Update Footer Component

**Files:**

- Modify: `src/components/Footer.astro`

**Step 1: Update Footer colors**

- Border: `border-white/[0.06]` → `border-[#1a1a1a]`, change to `border-t-2` (strong top border like mockup)
- Social icon color: `text-stone-600 hover:text-accent` → `text-[#6b6b6b] hover:text-accent`
- Copyright text: `text-stone-600` → `text-[#6b6b6b]`
- Add `font-display` to footer text for mono feel

**Step 2: Verify footer**

Expected: Footer has strong top border, mono font, muted gray text

**Step 3: Commit**

```
style: update Footer to light editorial theme
```

---

### Task 4: Update Homepage

**Files:**

- Modify: `src/pages/index.astro`

**Step 1: Update Hero section**

- Section border: `border-white/[0.06]` → `border-[#e0dcd5]`
- Profile ring: `ring-offset-[#0c0a09]` → `ring-offset-[#faf9f7]`
- Name: `text-stone-50` → `text-[#1a1a1a]`
- Tagline: `text-stone-500` → `text-[#6b6b6b]`
- Dot separators: `text-accent/40` → `text-accent/60`
- Role labels: `text-stone-600` → `text-[#6b6b6b]`

**Step 2: Update Featured Article card**

- Card: `border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/[0.12]` → `border-[#e0dcd5] bg-transparent hover:bg-[#f0ede8] hover:border-[#c4bfb6]`
- Dot: `text-stone-700` → `text-[#e0dcd5]`
- Date: `text-stone-500` → `text-[#6b6b6b]`
- Title: `text-stone-100 group-hover:text-accent` → `text-[#1a1a1a] group-hover:text-accent`
- Description: `text-stone-500` → `text-[#6b6b6b]`

**Step 3: Update section header and "View all" link**

- Section heading: `text-stone-100` → `text-[#1a1a1a]`
- "View all" link: `text-stone-500 hover:text-accent` → `text-[#6b6b6b] hover:text-accent`

**Step 4: Verify homepage in browser**

Expected: Light background, warm card colors, editorial feel

**Step 5: Commit**

```
style: update homepage to light editorial theme
```

---

### Task 5: Update ArticlePreview Component

**Files:**

- Modify: `src/components/ArticlePreview.astro`

**Step 1: Update card styling**

- Card: `border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/[0.12]` → `border-[#e0dcd5] bg-transparent hover:bg-[#f0ede8] hover:border-[#c4bfb6]`
- Date: `text-stone-500` → `text-[#6b6b6b]`
- Tag pill: `bg-white/[0.06] text-stone-400` → `bg-[#e8e4dd] text-[#6b6b6b]`
- Title: `text-stone-100 group-hover:text-accent` → `text-[#1a1a1a] group-hover:text-accent`
- Description: `text-stone-500` → `text-[#6b6b6b]`

**Step 2: Verify on articles listing page**

Expected: Warm cards with visible borders on light background

**Step 3: Commit**

```
style: update ArticlePreview to light editorial theme
```

---

### Task 6: Update HighlightedPost and Blogroll Page

**Files:**

- Modify: `src/components/HighlightedPost.astro`
- Modify: `src/pages/blogroll.astro`

**Step 1: Update HighlightedPost card styling**

- Card: `border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] hover:border-accent/30` → `border-[#e0dcd5] bg-[#f0ede8] hover:bg-[#e8e4dd] hover:border-accent/30`
- Title: `text-stone-100 group-hover:text-accent` → `text-[#1a1a1a] group-hover:text-accent`
- Date: `text-stone-600` → `text-[#6b6b6b]`
- Summary text: `text-stone-400` → `text-[#6b6b6b]`
- Summary border: `border-white/[0.04]` → `border-[#e0dcd5]`

**Step 2: Update blogroll.astro colors**

Apply cheat sheet substitutions throughout:

- Section/sub headings: `text-stone-100` → `text-[#1a1a1a]`
- Description/loading text: `text-stone-500` → `text-[#6b6b6b]`
- Pagination buttons: `border-white/[0.06] bg-white/[0.02]` → `border-[#e0dcd5] bg-transparent`
- Pagination disabled states: `hover:bg-white/[0.02] hover:text-stone-400` → `hover:bg-transparent hover:text-[#6b6b6b]`
- Active page: `bg-accent/20 text-accent border-accent/30` stays (works with new accent)
- Inactive pages: `text-stone-500 hover:text-stone-300 hover:bg-white/[0.04]` → `text-[#6b6b6b] hover:text-[#1a1a1a] hover:bg-[#f0ede8]`
- Pagination `<script>` class strings: update the active/inactive classnames to match

**Step 3: Verify blogroll page**

Expected: Warm card backgrounds for posts, clean pagination, light theme throughout

**Step 4: Commit**

```
style: update HighlightedPost and blogroll to light editorial theme
```

---

### Task 7: Update Article/Project Detail Pages (Prose Styling)

**Files:**

- Modify: `src/pages/articles/[...slug].astro`
- Modify: `src/pages/projects/[...slug].astro`

**Step 1: Read both files and audit prose overrides**

These contain extensive `<style>` blocks overriding Tailwind prose for dark mode. Every dark-mode color needs flipping.

**Step 2: Update inline Tailwind classes**

Apply cheat sheet to all Tailwind classes in the template (headings, meta, tag pills, back links, etc.).

**Step 3: Update `<style>` block prose overrides**

Key changes:

- Remove `prose-invert` class if present
- Prose text color: ensure readable dark text on light bg
- Link colors: `var(--accent-color)` per-article accent still works
- Blockquote border: keep accent color, text becomes dark
- Inline code: `bg-white/[0.06]` → `bg-black/[0.05]`
- Code block bg: adjust for light theme contrast
- Heading colors: ensure `#1a1a1a`
- `hr` / separator colors: use `#e0dcd5`

**Step 4: Verify an article detail page in browser**

Navigate to any article. Expected: readable prose on light background, per-article accent colors working.

**Step 5: Commit**

```
style: update article/project prose to light editorial theme
```

---

### Task 8: Update Remaining Pages

**Files:**

- Modify: `src/pages/articles.astro`
- Modify: `src/pages/projects.astro`
- Modify: `src/pages/about.astro`
- Modify: `src/pages/tags/[tag]/index.astro`

**Step 1: Scan each file for dark-theme color classes**

Look for: `text-stone-50/100`, `text-stone-400/500/600`, `border-white/`, `bg-white/`, etc.

**Step 2: Apply the cheat sheet substitutions**

Same pattern as all previous tasks.

**Step 3: Verify each page in browser**

Navigate to `/articles/`, `/projects/`, `/about/`, and a tag page.

**Step 4: Commit**

```
style: update remaining pages to light editorial theme
```

---

### Task 9: Lint, Format, and Full Build

**Step 1: Run lint**

Run: `pnpm run lint`
Expected: No errors

**Step 2: Run format check**

Run: `pnpm run fmt:check`
If issues: `pnpm run fmt`

**Step 3: Run full build**

Run: `pnpm run build`
Expected: Clean build, no type errors

**Step 4: Commit any fixes**

```
chore: fix formatting after editorial reskin
```
