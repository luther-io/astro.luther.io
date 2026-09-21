/** Pure helpers shared by the feed list and RSS for Matter-backed links. */
import type { LinkAnnotation, LinkPosition } from "./matter-loader";

export type { LinkAnnotation, LinkPosition };

declare const orderedFeed: unique symbol;

/**
 * A feed sequence already in canonical order — see `orderFeed` for what that means.
 *
 * Readonly on purpose: `.sort()` is a type error. Re-sorting by date would discard the
 * queue-order placement and let links reshuffle every time Matter's `updated_at`
 * changes, which is the exact thing `orderFeed` exists to prevent. Narrow it with
 * `narrowOrdered`, which preserves the guarantee.
 */
export type Ordered<T> = readonly T[] & { readonly [orderedFeed]: true };

/** The only place the ordering brand is applied. */
const asOrdered = <T>(items: T[]): Ordered<T> => items as unknown as Ordered<T>;

/** Filter an ordered feed without losing the ordering guarantee — order is preserved. */
export function narrowOrdered<T, U extends T>(
  feed: Ordered<T>,
  predicate: (item: T) => item is U,
): Ordered<U> {
  return asOrdered(feed.filter(predicate));
}

/** Only annotations with a nonblank note are rendered publicly; bare highlights are not. */
export const publishableAnnotations = (annotations: LinkAnnotation[]): LinkAnnotation[] =>
  annotations.filter((annotation) => annotation.note !== undefined && annotation.note !== "");

/** Plain-text RSS body: excerpt, then each quotation with Vid's comment. */
export function describeLink(
  description: string | undefined,
  domain: string,
  annotations: LinkAnnotation[],
): string {
  const parts = [description ?? `Link: ${domain}`];
  for (const annotation of publishableAnnotations(annotations)) {
    if (annotation.highlight) parts.push(`Quote: "${annotation.highlight}"`);
    parts.push(`Vid: ${annotation.note}`);
  }
  return parts.join("\n\n");
}

/** What `orderFeed` needs to recognise a link and place it in Matter queue order. */
export interface QueuePlacement {
  id: string;
  position: LinkPosition;
}

/**
 * Matter's own ordering, top of the reading list first: inbox items (lowest index
 * first), then library items (highest position first). Deterministic tie-break on id.
 */
export function compareLinkPosition(a: QueuePlacement, b: QueuePlacement): number {
  if (a.position.scope !== b.position.scope) return a.position.scope === "inbox" ? -1 : 1;
  const byValue =
    a.position.scope === "inbox"
      ? a.position.value - b.position.value
      : b.position.value - a.position.value;
  return byValue || a.id.localeCompare(b.id);
}

/**
 * Combined-feed order shared by the homepage and RSS: everything is placed by date, which
 * decides where articles fall among the links, then the link slots are refilled in Matter
 * queue order so links never reshuffle when their `updated_at` changes.
 *
 * `placementOf` must return a placement for exactly the items the renderer treats as
 * links — it is the single discriminant for both ordering and rendering. Returning
 * `undefined` means "place this by its own date".
 */
export function orderFeed<T>(
  items: T[],
  dateOf: (item: T) => Date,
  placementOf: (item: T) => QueuePlacement | undefined,
): Ordered<T> {
  const byDate = [...items].sort((a, b) => dateOf(b).valueOf() - dateOf(a).valueOf());
  const links = byDate
    .filter((item) => placementOf(item) !== undefined)
    .sort((a, b) => compareLinkPosition(placementOf(a)!, placementOf(b)!));
  let nextLink = 0;
  return asOrdered(
    byDate.map((item) => (placementOf(item) === undefined ? item : links[nextLink++]!)),
  );
}
