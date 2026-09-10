import { getCollection } from "astro:content";
import { getReadingTime } from "./content-utils";
import { compareLinkPosition, publishableAnnotations, type LinkAnnotation } from "./links";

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

  // Links follow Matter's queue order (stable under reading/annotating), not their
  // "Updated" date. In the combined feed, dates decide where articles fall among the
  // links; the link slots themselves are then filled in queue order.
  const orderedLinks = [...links].sort((a, b) =>
    compareLinkPosition({ id: a.id, ...a.data }, { id: b.id, ...b.data }),
  );
  const linkItems: FeedItem[] = orderedLinks.map((entry) => ({
    type: "link",
    title: entry.data.title,
    date: entry.data.date,
    href: entry.data.url,
    external: true,
    domain: entry.data.domain,
    description: entry.data.description,
    annotations: publishableAnnotations(entry.data.annotations),
  }));

  const byDate = [...articleItems, ...linkItems].sort(
    (a, b) => b.date.valueOf() - a.date.valueOf(),
  );
  let nextLink = 0;
  return byDate.map((item) => (item.type === "link" ? linkItems[nextLink++]! : item));
}
