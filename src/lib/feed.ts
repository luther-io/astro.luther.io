import { getCollection } from "astro:content";
import { getReadingTime } from "./content-utils";
import { presentCmsPost } from "./cms-posts";
import { archives, type ArchiveKind } from "../shared/sections";

export const FEED_PAGE_SIZE = 10;

/** A local article or CMS post as displayed on an archive page. */
export interface FeedItem {
  kind: ArchiveKind;
  hasTitle: boolean;
  title: string;
  date: Date;
  href: string;
  tags: string[];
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

let buildItems: Promise<FeedItem[]> | undefined;

/** Share the sorted collection snapshot across prerendered pages; dev reads live edits. */
export function getFeedItems(): Promise<FeedItem[]> {
  if (import.meta.env.DEV) return loadFeedItems();
  return (buildItems ??= loadFeedItems());
}

async function loadFeedItems(): Promise<FeedItem[]> {
  const [articles, posts] = await Promise.all([
    getCollection("articles"),
    getCollection("cmsPosts"),
  ]);

  const owners = new Map<string, string>();
  function claim(href: string, owner: string): string {
    const path = decodeURI(href).normalize("NFC");
    const existing = owners.get(path);
    if (existing) throw new Error(`Public path ${path} is claimed by ${existing} and ${owner}.`);
    owners.set(path, owner);
    return href;
  }
  const articleItems: FeedItem[] = articles.map((entry) => ({
    kind: "article",
    hasTitle: true,
    title: entry.data.title,
    date: entry.data.publishDate,
    href: claim(`/articles/${entry.id}/`, `local Article "${entry.id}"`),
    tags: entry.data.tags,
    description: entry.data.description,
    readMinutes: getReadingTime(entry.body ?? ""),
  }));

  const cmsItems: FeedItem[] = posts.map((entry) => {
    const post = presentCmsPost(entry);
    return {
      kind: entry.data.kind,
      hasTitle: !!post.authoredTitle,
      title: post.title,
      href: claim(post.href, `CMS ${entry.data.kind} "${entry.id}"`),
      tags: entry.data.category ?? [],
      date: post.date,
      readMinutes: getReadingTime(post.plainText),
      description: post.description === post.title ? undefined : post.description,
      photos: post.photos,
      referenceDomain: post.target ? new URL(post.target).hostname : undefined,
    };
  });

  const items = [...articleItems, ...cmsItems];
  for (const [kind, section] of Object.entries(archives)) {
    const count = items.filter((item) => item.kind === kind).length;
    const pages = Math.max(1, Math.ceil(count / FEED_PAGE_SIZE));
    for (let page = 1; page <= pages; page++) {
      claim(
        page === 1 ? section.path : `${section.path}${page}/`,
        `${section.heading} archive page ${page}`,
      );
    }
  }
  return items.sort((a, b) => b.date.valueOf() - a.date.valueOf() || a.href.localeCompare(b.href));
}
