import type { FeedItem } from "./feed";

export function selectRelatedPosts(
  items: FeedItem[],
  currentHref: string,
  tags: string[],
  explicitHrefs?: string[],
): FeedItem[] {
  const candidates = items.filter((item) => item.href !== currentHref);
  if (explicitHrefs) {
    const byHref = new Map(candidates.map((item) => [item.href, item]));
    return explicitHrefs.flatMap((href) => byHref.get(href) ?? []);
  }
  const currentTags = new Set(tags);
  return candidates
    .map((item) => ({
      item,
      score: [...new Set(item.tags)].filter((tag) => currentTags.has(tag)).length,
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.item.date.valueOf() - a.item.date.valueOf())
    .slice(0, 3)
    .map(({ item }) => item);
}
