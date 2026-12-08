import type { RSSFeedItem } from "@astrojs/rss";
import { getWritingIndex } from "./writing-index";

export async function getRssItems(feed: "all" | "articles"): Promise<RSSFeedItem[]> {
  const entries = await getWritingIndex();
  return entries
    .filter((entry) => feed === "all" || entry.kind === "article")
    .map((entry) => ({
      title: entry.title,
      description: entry.description,
      pubDate: entry.date,
      link: entry.href,
      categories: entry.tags,
    }));
}
