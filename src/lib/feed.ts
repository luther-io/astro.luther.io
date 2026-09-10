import { getCollection } from "astro:content";
import { getReadingTime } from "./content-utils";
import { orderFeed, publishableAnnotations, type LinkAnnotation, type LinkPosition } from "./links";

export interface FeedItem {
  type: "article" | "link";
  title: string;
  date: Date;
  href: string;
  external: boolean;
  domain?: string;
  description?: string;
  readMinutes?: number;
  /** Highlight + note pairs from Matter. Links only; bare highlights are filtered out. */
  annotations?: LinkAnnotation[];
  /** Matter queue position. Links only; drives link order instead of `date`. */
  position?: { id: string; position: LinkPosition };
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
    description: entry.data.description,
    annotations: publishableAnnotations(entry.data.annotations),
    position: { id: entry.id, position: entry.data.position },
  }));

  return orderFeed(
    [...articleItems, ...linkItems],
    (item) => item.date,
    (item) => item.position,
  );
}
