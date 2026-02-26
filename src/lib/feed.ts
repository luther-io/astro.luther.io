import { getCollection } from "astro:content";

export interface FeedItem {
  type: "article";
  title: string;
  date: Date;
  slug: string;
  description?: string;
  tags: string[];
}

export async function getFeedItems(): Promise<FeedItem[]> {
  const articles = await getCollection("articles");
  return articles
    .map((entry) => ({
      type: "article" as const,
      title: entry.data.title,
      date: entry.data.publishDate,
      slug: entry.slug,
      description: entry.data.description,
      tags: entry.data.tags || [],
    }))
    .sort((a, b) => b.date.valueOf() - a.date.valueOf());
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
