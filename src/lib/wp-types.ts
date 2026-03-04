/**
 * Shared TypeScript types for WordPress REST API responses.
 *
 * The WP REST API wraps rendered HTML in `{ rendered: string }` objects
 * for fields like title, excerpt, and content. These interfaces model
 * the subset of fields we actually use from the API.
 */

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
