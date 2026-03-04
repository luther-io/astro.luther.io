/**
 * Shared TypeScript types for WordPress REST API responses.
 *
 * The WP REST API wraps rendered HTML in `{ rendered: string }` objects
 * for fields like title, excerpt, and content. These interfaces model
 * the subset of fields we actually use from the API.
 */

/** A single image size entry from WP media details. */
export interface WPMediaSize {
  source_url: string;
  width: number;
  height: number;
}

/** Featured media object inlined by `?_embed`. */
export interface WPFeaturedMedia {
  source_url: string;
  alt_text: string;
  media_details: {
    sizes: Record<string, WPMediaSize>;
  };
}

/** Shape of the `_embedded` object added by `?_embed`. */
export interface WPEmbedded {
  "wp:featuredmedia"?: WPFeaturedMedia[];
}

/** Common fields shared by both WP posts and pages. */
export interface WPContentBase {
  id: number;
  slug: string;
  type: string;
  title: { rendered: string };
  excerpt: { rendered: string };
  content: { rendered: string };
  date: string;
  modified: string;
  link: string;
  featured_media: number;
  _embedded?: WPEmbedded;
}

/** WordPress post — extends base with author and taxonomy IDs. */
export interface WPPost extends WPContentBase {
  author: number;
  categories: number[];
  tags: number[];
}

/** WordPress page — extends base with hierarchy fields. */
export interface WPPage extends WPContentBase {
  parent: number;
  menu_order: number;
}

/** Union type for either content type. */
export type WPContent = WPPost | WPPage;

/** Discriminant for WP content types — used in props and card components. */
export type WPContentType = "post" | "page";

/** Fetch all posts and pages from the WP REST API in parallel. */
export async function fetchAllWPContent(): Promise<{
  posts: WPPost[];
  pages: WPPage[];
}> {
  const WP_API = import.meta.env.PUBLIC_WP_API_URL;
  const [postsRes, pagesRes] = await Promise.all([
    fetch(`${WP_API}/posts?_embed`),
    fetch(`${WP_API}/pages?_embed`),
  ]);
  const posts = (await postsRes.json()) as WPPost[];
  const pages = (await pagesRes.json()) as WPPage[];
  return { posts, pages };
}

/** Extract a featured image URL from embedded media data. */
export function getFeaturedImageUrl(
  content: WPContent,
  size: "medium" | "large" | "full" = "medium",
): string | undefined {
  const media = content._embedded?.["wp:featuredmedia"]?.[0];
  if (!media) return undefined;
  return media.media_details?.sizes?.[size]?.source_url ?? media.source_url;
}
