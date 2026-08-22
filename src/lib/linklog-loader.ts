import Parser from "rss-parser";
import type { Loader } from "astro/loaders";

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function linklogLoader(): Loader {
  return {
    name: "linklog",
    load: async ({ store, logger, generateDigest }) => {
      const feedUrl = import.meta.env.PUBLIC_LINKBLOG_FEED;

      if (!feedUrl) {
        logger.error("PUBLIC_LINKBLOG_FEED environment variable is not configured");
        return;
      }

      try {
        const parser = new Parser({ timeout: 15000 });
        const feed = await parser.parseURL(feedUrl);

        for (const item of feed.items || []) {
          const url = item.link || "#";

          const data = {
            title: item.title || "Untitled",
            url,
            domain: extractDomain(url),
            description: item.summary || item.content || undefined,
            date: new Date(item.pubDate || item.isoDate || Date.now()),
            source: item.creator || feed.title || undefined,
          };

          store.set({
            id: item.guid || url,
            data,
            digest: generateDigest(data),
          });
        }
      } catch (error) {
        logger.error(
          `Failed to fetch linklog feed: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
      }
    },
  };
}
