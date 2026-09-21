import { getCollection } from "astro:content";
import { getReadingTime } from "./content-utils";
import {
  narrowOrdered,
  orderFeed,
  publishableAnnotations,
  type LinkAnnotation,
  type LinkPosition,
  type Ordered,
  type QueuePlacement,
} from "./links";

interface FeedItemFields {
  title: string;
  date: Date;
  href: string;
  description?: string;
}

/** An article written here. Local `href`, placed in the feed by `date`. */
export interface ArticleFeedItem extends FeedItemFields {
  type: "article";
  readMinutes: number;
}

/** A Matter linklog entry. External `href`, placed in the feed by `position`, not `date`. */
export interface LinkFeedItem extends FeedItemFields {
  type: "link";
  /** Matter item id — the tie-break for equal queue positions. */
  id: string;
  domain: string;
  /** Highlight + note pairs. Bare highlights are filtered out before they get here. */
  annotations: LinkAnnotation[];
  /** Matter queue position, which drives order instead of `date`. */
  position: LinkPosition;
}

/**
 * One row of the feed. A discriminated union on `type`, so an item cannot carry
 * link fields without being a link: the renderer and `orderFeed` both key off `type`
 * and therefore cannot disagree about what a row is.
 */
export type FeedItem = ArticleFeedItem | LinkFeedItem;

/** The single discriminant: links are placed by queue position, articles by date. */
const placementOf = (item: FeedItem): QueuePlacement | undefined =>
  item.type === "link" ? { id: item.id, position: item.position } : undefined;

/** Articles + links in the canonical combined order. See `orderFeed`. */
export async function getFeedItems(): Promise<Ordered<FeedItem>> {
  const [articles, links] = await Promise.all([getCollection("articles"), getCollection("links")]);

  const articleItems: ArticleFeedItem[] = articles.map((entry) => ({
    type: "article",
    title: entry.data.title,
    date: entry.data.publishDate,
    href: `/articles/${entry.id}/`,
    description: entry.data.description,
    readMinutes: getReadingTime(entry.body ?? ""),
  }));

  const linkItems: LinkFeedItem[] = links.map((entry) => ({
    type: "link",
    id: entry.id,
    title: entry.data.title,
    date: entry.data.date,
    href: entry.data.url,
    domain: entry.data.domain,
    description: entry.data.description,
    annotations: publishableAnnotations(entry.data.annotations),
    position: entry.data.position,
  }));

  return orderFeed([...articleItems, ...linkItems], (item) => item.date, placementOf);
}

/** Just the articles, still in feed order — which for articles alone is date order. */
export const onlyArticles = (feed: Ordered<FeedItem>): Ordered<ArticleFeedItem> =>
  narrowOrdered(feed, (item): item is ArticleFeedItem => item.type === "article");

/** Just the links, still in feed order — which for links alone is Matter queue order. */
export const onlyLinks = (feed: Ordered<FeedItem>): Ordered<LinkFeedItem> =>
  narrowOrdered(feed, (item): item is LinkFeedItem => item.type === "link");
