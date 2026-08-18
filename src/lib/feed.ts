import { getCollection } from "astro:content";
import { getReadingTime } from "./content-utils";

export interface FeedItem {
  type: "article" | "link";
  title: string;
  date: Date;
  href: string;
  external: boolean;
  domain?: string;
  description?: string;
  commentary?: string;
  readMinutes?: number;
}

export async function getFeedItems(): Promise<FeedItem[]> {
  const [articles, links] = await Promise.all([getCollection("articles"), getCollection("links")]);

  const articleItems: FeedItem[] = articles.map((entry) => ({
    type: "article",
    title: entry.data.title,
    date: entry.data.publishDate,
    href: `/articles/${entry.id}/`,
    external: false,
    description: entry.data.description,
    readMinutes: getReadingTime(entry.body ?? ""),
  }));

  const linkItems: FeedItem[] = links.map((entry) => ({
    type: "link",
    title: entry.data.title,
    date: entry.data.date,
    href: entry.data.url,
    external: true,
    domain: entry.data.domain,
    commentary: entry.data.commentary,
  }));

  return [...articleItems, ...linkItems].sort((a, b) => b.date.valueOf() - a.date.valueOf());
}
