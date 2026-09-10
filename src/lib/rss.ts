import type { RSSFeedItem } from "@astrojs/rss";
import { getCollection } from "astro:content";
import { describeLink } from "./links";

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

/** Linkblog entries, newest first, pointing at the external URL. */
export async function getLinkItems(): Promise<RSSFeedItem[]> {
  const links = await getCollection("links");
  return links
    .map(
      (entry): RSSFeedItem => ({
        title: `→ ${entry.data.title}`,
        pubDate: entry.data.date,
        description: describeLink(
          entry.data.description,
          entry.data.domain,
          entry.data.annotations,
        ),
        link: entry.data.url,
        categories: ["link", entry.data.domain],
      }),
    )
    .sort(byDateDesc);
}

/** Everything the homepage shows, newest first. */
export async function getAllItems(): Promise<RSSFeedItem[]> {
  const [writing, links] = await Promise.all([getWritingItems(), getLinkItems()]);
  return [...writing, ...links].sort(byDateDesc);
}
