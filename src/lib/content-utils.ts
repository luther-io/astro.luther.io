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
