import type { RSSFeedItem } from "@astrojs/rss";
import { getCollection } from "astro:content";
import { describeLink, orderFeed, type LinkPosition } from "./links";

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

interface LinkRssItem {
  item: RSSFeedItem;
  position: { id: string; position: LinkPosition };
}

/** Linkblog entries in Matter queue order, pointing at the external URL. */
async function getLinkRssItems(): Promise<LinkRssItem[]> {
  const links = await getCollection("links");
  return links.map(
    (entry): LinkRssItem => ({
      position: { id: entry.id, position: entry.data.position },
      item: {
        title: `→ ${entry.data.title}`,
        pubDate: entry.data.date,
        description: describeLink(
          entry.data.description,
          entry.data.domain,
          entry.data.annotations,
        ),
        link: entry.data.url,
        categories: ["link", entry.data.domain],
      },
    }),
  );
}

/** Linkblog entries in Matter queue order (pubDate is Matter `updated_at`). */
export async function getLinkItems(): Promise<RSSFeedItem[]> {
  const links = await getLinkRssItems();
  return orderFeed(
    links,
    (link) => link.item.pubDate ?? new Date(0),
    (link) => link.position,
  ).map((link) => link.item);
}

/** Everything the homepage shows, in the same order as the homepage. */
export async function getAllItems(): Promise<RSSFeedItem[]> {
  const [writing, links] = await Promise.all([getWritingItems(), getLinkRssItems()]);
  const writingEntries = writing.map((item) => ({ item, position: undefined }));
  return orderFeed(
    [...writingEntries, ...links],
    (entry) => entry.item.pubDate ?? new Date(0),
    (entry) => entry.position,
  ).map((entry) => entry.item);
}
