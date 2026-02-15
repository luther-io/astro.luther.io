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
