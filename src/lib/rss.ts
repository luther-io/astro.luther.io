import type { RSSFeedItem } from "@astrojs/rss";
import { getCollection } from "astro:content";
import { getFeedItems, onlyLinks, type LinkFeedItem } from "./feed";
import { describeLink, orderFeed, type QueuePlacement } from "./links";

const byDateDesc = (a: RSSFeedItem, b: RSSFeedItem): number =>
  (b.pubDate?.valueOf() ?? 0) - (a.pubDate?.valueOf() ?? 0);

/** Articles + projects, newest first, linking to their luther.io pages. */
export async function getWritingItems(): Promise<RSSFeedItem[]> {
  const [articles, projects] = await Promise.all([
    getCollection("articles"),
    getCollection("projects"),
  ]);
  return [...articles, ...projects]
    .map(
      (post): RSSFeedItem => ({
        title: post.data.title,
        pubDate: post.data.publishDate,
        description: post.data.description,
        link: `/${post.collection}/${post.id}/`,
      }),
    )
    .sort(byDateDesc);
}

/** One linklog entry as an RSS item, pointing at the external URL. */
function linkRssItem(link: LinkFeedItem): RSSFeedItem {
  return {
    title: `→ ${link.title}`,
    pubDate: link.date,
    description: describeLink(link.description, link.domain, link.annotations),
    link: link.href,
    categories: ["link", link.domain],
  };
}

/** An RSS item plus the queue placement `orderFeed` needs; `undefined` for writing. */
interface RssEntry {
  item: RSSFeedItem;
  placement: QueuePlacement | undefined;
}

/**
 * The combined feed, in the same order as the homepage.
 *
 * Not identical *contents*: this includes projects, which the homepage feed does not.
 * Link rows come from `getFeedItems`, so their queue order is the homepage's, decided
 * in one place rather than recomputed here.
 */
export async function getAllItems(): Promise<RSSFeedItem[]> {
  const [writing, feed] = await Promise.all([getWritingItems(), getFeedItems()]);

  const entries: RssEntry[] = [
    ...writing.map((item) => ({ item, placement: undefined })),
    ...onlyLinks(feed).map((link) => ({
      item: linkRssItem(link),
      placement: { id: link.id, position: link.position },
    })),
  ];

  return orderFeed(
    entries,
    (entry) => entry.item.pubDate ?? new Date(0),
    (entry) => entry.placement,
  ).map((entry) => entry.item);
}
