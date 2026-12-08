import { getCollection } from "astro:content";
import { getReadingTime } from "./content-utils";
import { presentCmsPost } from "./cms-posts";
import type { ArchiveKind } from "../shared/sections";

/** A local article or CMS post as displayed on an archive page. */
export interface FeedItem {
  kind: ArchiveKind;
  hasTitle: boolean;
  title: string;
  date: Date;
  href: string;
  description?: string;
  readMinutes: number;
  imageCount?: number;
  photos?: { src: string; alt: string }[];
  referenceDomain?: string;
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

/** Local articles and CMS posts, newest first. */
export async function getFeedItems(): Promise<FeedItem[]> {
  const [articles, posts] = await Promise.all([
    getCollection("articles"),
    getCollection("cmsPosts"),
  ]);

  const articleItems: FeedItem[] = articles.map((entry) => ({
    kind: "article",
    hasTitle: true,
    title: entry.data.title,
    date: entry.data.publishDate,
    href: `/articles/${entry.id}/`,
    description: entry.data.description,
    readMinutes: getReadingTime(entry.body ?? ""),
  }));

  const cmsItems: FeedItem[] = posts.map((entry) => {
    const post = presentCmsPost(entry);
    return {
      kind: entry.data.kind,
      hasTitle: !!post.authoredTitle,
      title: post.title,
      href: post.href,
      date: post.date,
      readMinutes: getReadingTime(post.plainText),
      description: post.description === post.title ? undefined : post.description,
      photos: post.photos,
      referenceDomain: post.target ? new URL(post.target).hostname : undefined,
    };
  });

  return [...articleItems, ...cmsItems].sort(
    (a, b) => b.date.valueOf() - a.date.valueOf() || a.href.localeCompare(b.href),
  );
}
