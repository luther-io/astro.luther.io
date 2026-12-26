/**
 * Shared utilities for content pages (articles, projects).
 */

/** Strip HTML tags from a rendered string (e.g. WordPress excerpt.rendered). */
export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").trim();
}

/** Estimated reading time at 200 WPM, rounded up. */
export function getReadingTime(content: string): number {
  const wordsPerMinute = 200;
  const wordCount = content.split(/\s+/).length;
  return Math.ceil(wordCount / wordsPerMinute);
}

/**
 * "Feb 14, 2026" — the Modernist feed/header date format. Formatted in UTC, like the
 * `datetime` values and CMS dates: date-only frontmatter is parsed as UTC midnight, so
 * local time would show the previous day west of Greenwich.
 */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

const TITLE_MAX_LENGTH = 70;

/** Cut a long caption at a word boundary so it fits a page title. */
export function shortenTitle(caption: string): string {
  const text = caption.replace(/\s+/g, " ").trim();
  if (text.length <= TITLE_MAX_LENGTH) return text;
  // Drop half an emoji left at the end of the cut.
  const cut = text.slice(0, TITLE_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, "");
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:–—-]+$/, "")}…`;
}
