import { getCollection } from "astro:content";
import type { ArchiveKind } from "../shared/sections";
import { presentCmsPost } from "./cms-posts";

export interface IndexEntry {
  kind: ArchiveKind | "project";
  title: string;
  description: string;
  date: Date;
  href: string;
  /** Feed ID when `href` is not unique to this entry (bookmarks link to someone else's page). */
  guid?: string;
  body: string;
  tags: string[];
}

export async function getWritingIndex(): Promise<IndexEntry[]> {
  const [articles, posts, projects] = await Promise.all([
    getCollection("articles"),
    getCollection("cmsPosts"),
    getCollection("projects"),
  ]);
  const entries: IndexEntry[] = [...articles, ...projects].map((entry) => ({
    kind: entry.collection === "articles" ? "article" : "project",
    title: entry.data.title,
    description: entry.data.description,
    date: entry.data.publishDate,
    href: `/${entry.collection}/${entry.id}/`,
    body: entry.body ?? "",
    tags: entry.data.tags,
  }));
  for (const entry of posts) {
    const { title, description, date, href, link, plainText } = presentCmsPost(entry);
    entries.push({
      kind: entry.data.kind,
      title,
      description,
      date,
      href: link,
      ...(link !== href && { guid: entry.data.url[0] }),
      body: plainText,
      tags: entry.data.category ?? [],
    });
  }
  return entries.sort(
    (a, b) => b.date.valueOf() - a.date.valueOf() || a.href.localeCompare(b.href),
  );
}
