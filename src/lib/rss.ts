import type { RSSFeedItem } from "@astrojs/rss";
import { getCollection } from "astro:content";
import { assertUniqueArticleSlugs } from "./feed";

const byDateDesc = (a: RSSFeedItem, b: RSSFeedItem): number =>
  (b.pubDate?.valueOf() ?? 0) - (a.pubDate?.valueOf() ?? 0);

/** All articles (local + Micro.blog) and projects, newest first, linking to luther.io pages. */
export async function getWritingItems(): Promise<RSSFeedItem[]> {
  const [articles, microblogPosts, projects] = await Promise.all([
    getCollection("articles"),
    getCollection("microblogPosts"),
    getCollection("projects"),
  ]);

  assertUniqueArticleSlugs(
    articles.map((entry) => entry.id),
    microblogPosts.map((entry) => entry.id),
  );

  const localWritingItems: RSSFeedItem[] = [...articles, ...projects].map((post) => ({
    title: post.data.title,
    pubDate: post.data.publishDate,
    description: post.data.description,
    link: `/${post.collection}/${post.id}/`,
  }));

  const microblogItems: RSSFeedItem[] = microblogPosts.map((post) => ({
    title: post.data.title,
    pubDate: post.data.publishDate,
    description: post.data.description,
    link: `/articles/${post.id}/`,
    ...(post.data.tags.length > 0 ? { categories: post.data.tags } : {}),
  }));

  return [...localWritingItems, ...microblogItems].sort(byDateDesc);
}

/** The combined site feed: all articles (local + Micro.blog) and projects, newest first. */
export function getAllItems(): Promise<RSSFeedItem[]> {
  return getWritingItems();
}
