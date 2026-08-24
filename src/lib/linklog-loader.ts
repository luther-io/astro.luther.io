import Parser from "rss-parser";
import type { Loader } from "astro/loaders";

const MICROBLOG_DOMAIN = "mb.luther.io";

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&#39;|&lsquo;|&rsquo;/g, "'")
    .replace(/&hellip;/g, "…")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/\s+/g, " ")
    .trim();
}

function extractExternalUrl(html: string): string | undefined {
  const hrefs = html.match(/href="([^"]+)"/g) ?? [];
  for (const match of hrefs) {
    const href = match.slice(6, -1);
    const domain = extractDomain(href);
    if (domain && domain !== MICROBLOG_DOMAIN && !domain.endsWith(".micro.blog")) {
      return href;
    }
  }
  return undefined;
}

export function linklogLoader(): Loader {
  return {
    name: "linklog",
    load: async ({ store, logger, generateDigest }) => {
      const feedUrl = import.meta.env.PUBLIC_MICROBLOG_FEED;

      if (!feedUrl) {
        logger.error("PUBLIC_MICROBLOG_FEED environment variable is not configured");
        return;
      }

      try {
        const parser = new Parser({ timeout: 15000 });
        const feed = await parser.parseURL(feedUrl);

        for (const item of feed.items || []) {
          if (!item.title) {
            continue;
          }

          const permalink = item.link || "#";
          const content = item.summary || item.content || "";
          const externalUrl = extractExternalUrl(content);

          const data = {
            title: item.title,
            url: permalink,
            domain: externalUrl ? extractDomain(externalUrl) : MICROBLOG_DOMAIN,
            description: content ? stripHtml(content) : undefined,
            date: new Date(item.pubDate || item.isoDate || Date.now()),
            source: item.creator || feed.title || undefined,
          };

          store.set({
            id: item.guid || permalink,
            data,
            digest: generateDigest(data),
          });
        }
      } catch (error) {
        logger.error(
          `Failed to fetch microblog feed: ${error instanceof Error ? error.message : "Unknown"}`,
        );
      }
    },
  };
}
