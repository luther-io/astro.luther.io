/** Pure helpers shared by the feed list and RSS for Matter-backed links. */
import type { LinkAnnotation, LinkPosition } from "./matter-loader";

export type { LinkAnnotation, LinkPosition };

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

/**
 * Matter's own ordering, top of the reading list first: inbox items (lowest index
 * first), then library items (highest position first). Deterministic tie-break on id.
 */
export function compareLinkPosition(
  a: { id: string; position: LinkPosition },
  b: { id: string; position: LinkPosition },
): number {
  if (a.position.scope !== b.position.scope) return a.position.scope === "inbox" ? -1 : 1;
  const byValue =
    a.position.scope === "inbox"
      ? a.position.value - b.position.value
      : b.position.value - a.position.value;
  return byValue || a.id.localeCompare(b.id);
}
