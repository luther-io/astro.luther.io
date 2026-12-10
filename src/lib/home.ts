import type { FeedItem } from "./feed";

export interface HomeFeatures {
  article?: FeedItem;
  photo?: FeedItem;
}

/**
 * The homepage feature slots: the newest published item of each type.
 * `items` is already newest first (see getFeedItems), and a slot is omitted
 * when nothing of that type has been published.
 */
export function selectHomeFeatures(items: FeedItem[]): HomeFeatures {
  return {
    article: items.find((item) => item.kind === "article"),
    photo: items.find((item) => item.kind === "photo"),
  };
}

/** The line under a stream row that says what a reply answers or a bookmark points at. */
export function streamContext(item: FeedItem): string | undefined {
  if (!item.referenceDomain) return undefined;
  if (item.kind === "reply") return `in reply to ${item.referenceDomain}`;
  if (item.kind === "bookmark") return `${item.referenceDomain} ↗`;
  return undefined;
}
