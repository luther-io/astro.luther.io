import { getCollection } from "astro:content";
import { getReadingTime } from "./content-utils";

/** A feed entry — either a local Markdown/MDX article or a Micro.blog post. */
export interface FeedItem {
  hasTitle: boolean;
  title: string;
  date: Date;
  href: string;
  description?: string;
  readMinutes: number;
  imageCount?: number;
}

/** Fail the build if a Micro.blog slug collides with a local article slug. */
export function assertUniqueArticleSlugs(
  localIds: Iterable<string>,
  microblogIds: Iterable<string>,
): void {
  const localSet = new Set(localIds);
  for (const id of microblogIds) {
    if (localSet.has(id)) {
      throw new Error(`Micro.blog post slug "${id}" collides with a local article slug.`);
    }
  }
}

/** Local articles + Micro.blog posts, strictly newest-first by publish date. */
export async function getFeedItems(): Promise<FeedItem[]> {
  const [articles, microblogPosts] = await Promise.all([
    getCollection("articles"),
    getCollection("microblogPosts"),
  ]);

  assertUniqueArticleSlugs(
    articles.map((entry) => entry.id),
    microblogPosts.map((entry) => entry.id),
  );

  const articleItems: FeedItem[] = articles.map((entry) => ({
    hasTitle: true,
    title: entry.data.title,
    date: entry.data.publishDate,
    href: `/articles/${entry.id}/`,
    description: entry.data.description,
    readMinutes: getReadingTime(entry.body ?? ""),
  }));

  const microblogItems: FeedItem[] = microblogPosts.map((entry) => ({
    hasTitle: entry.data.hasTitle,
    title: entry.data.title,
    date: entry.data.publishDate,
    href: `/articles/${entry.id}/`,
    description: entry.data.listExcerpt,
    readMinutes: entry.data.readMinutes,
    imageCount: entry.data.imageCount,
  }));

  return [...articleItems, ...microblogItems].sort((a, b) => b.date.valueOf() - a.date.valueOf());
}
