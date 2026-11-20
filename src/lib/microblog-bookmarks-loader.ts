import type { Loader, LoaderContext } from "astro/loaders";
import { z } from "astro/zod";
import {
  MICROBLOG_API_BASE,
  createMicroblogClient,
  decodeHtmlEntities,
  isoTimestampSchema,
  microblogIdSchema,
  webUrlSchema,
} from "./microblog-api";

// This module runs only during content loading. Never import it into browser code.
const MAX_PAGES = 100;

export const bookmarkSchema = z.object({
  title: z.string().trim().min(1),
  url: webUrlSchema,
  domain: z.string().trim().min(1),
  date: z.coerce.date(),
  summary: z.string().trim().min(1).optional(),
  tags: z.array(z.string()),
  position: z.number().int().nonnegative(),
});

export type Bookmark = z.infer<typeof bookmarkSchema>;

export interface MicroblogBookmarksLoaderOptions {
  token?: string;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

const remoteBookmarkSchema = z.object({
  id: microblogIdSchema,
  title: z.string().nullish(),
  url: z.string().trim().min(1),
  content_html: z.string().nullish(),
  summary: z.string().nullish(),
  date_published: isoTimestampSchema.nullish(),
  tags: z.union([z.string(), z.array(z.string())]).nullish(),
  _microblog: z
    .object({
      date_favorited: isoTimestampSchema.nullish(),
    })
    .nullish(),
});

type RemoteBookmark = z.infer<typeof remoteBookmarkSchema>;

const bookmarksFeedSchema = z.object({
  items: z.array(remoteBookmarkSchema),
});

function nonBlank(value: string | null | undefined): string | undefined {
  const collapsed = value?.replace(/\s+/g, " ").trim();
  return collapsed ? collapsed : undefined;
}

/** Decode HTML entities in a Micro.blog bookmark URL before validating HTTP(S) format. */
export function normalizeBookmarkUrl(raw: string): string {
  const decoded = decodeHtmlEntities(raw).trim();
  return webUrlSchema.parse(decoded);
}

/** Extract display domain without a leading `www.` prefix. */
export function extractBookmarkDomain(url: string): string {
  return new URL(url).hostname.replace(/^www\./i, "");
}

/**
 * Derive a clean bookmark title from JSON Feed `title` or Micro.blog `content_html`,
 * stripping private `post_archived_links` reader links and redundant trailing domain links.
 */
export function extractBookmarkTitle(
  rawTitle: string | null | undefined,
  contentHtml: string | null | undefined,
  fallbackDomain: string,
): string {
  const explicit = nonBlank(rawTitle);
  if (explicit) return explicit;

  const withoutArchived = (contentHtml ?? "").replace(
    /<a\b[^>]*class=["'][^"']*post_archived_links[^"']*["'][^>]*>(?:(?!<\/a>)[\s\S])*<\/a>/gi,
    "",
  );

  const trailingAnchor = /<a\b[^>]*>(?:(?!<a\b|<\/a>)[\s\S])*<\/a>\s*(?:<\/p>\s*)?$/i;
  const match = trailingAnchor.exec(withoutArchived);
  let htmlForText = withoutArchived;
  if (match) {
    const beforeAnchor = decodeHtmlEntities(
      withoutArchived.slice(0, match.index).replace(/<[^>]*>/g, ""),
    );
    if (beforeAnchor.trim() !== "") {
      htmlForText = withoutArchived.slice(0, match.index);
    }
  }

  const stripped = decodeHtmlEntities(htmlForText.replace(/<[^>]*>/g, ""));
  return nonBlank(stripped) ?? fallbackDomain;
}

/** Parse Micro.blog bookmark tags from a comma-separated string or string array. */
export function parseBookmarkTags(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(",");
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const tag of items) {
    const cleaned = nonBlank(tag);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      tags.push(cleaned);
    }
  }
  return tags;
}

/** Build-time Content Layer loader for the `bookmarks` collection from Micro.blog. */
export function microblogBookmarksLoader(options: MicroblogBookmarksLoaderOptions = {}): Loader {
  return {
    name: "microblog-bookmarks",
    schema: bookmarkSchema,
    load: async ({ store, logger, generateDigest, parseData }: LoaderContext): Promise<void> => {
      const client = createMicroblogClient({
        token: options.token,
        fetchImpl: options.fetchImpl,
        sleepImpl: options.sleepImpl,
        warn: (message) => logger.warn(message),
        resource: "bookmark",
      });

      const seenIds = new Set<string>();
      const collectedItems: RemoteBookmark[] = [];
      let beforeId: string | undefined;

      for (let page = 0; page < MAX_PAGES; page++) {
        const url = beforeId
          ? `${MICROBLOG_API_BASE}/posts/bookmarks?before_id=${encodeURIComponent(beforeId)}`
          : `${MICROBLOG_API_BASE}/posts/bookmarks`;
        const parsed = bookmarksFeedSchema.safeParse(await client.getJson(url));
        if (!parsed.success) {
          throw new Error("Micro.blog returned malformed bookmark feed data.");
        }

        const pageItems = parsed.data.items;
        if (pageItems.length === 0) break;

        let addedThisPage = 0;
        for (const item of pageItems) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id);
            collectedItems.push(item);
            addedThisPage++;
          }
        }
        if (addedThisPage === 0) {
          throw new Error(
            "Micro.blog bookmark pagination repeated previously seen items; refusing to loop.",
          );
        }

        beforeId = pageItems[pageItems.length - 1]!.id;
        if (page === MAX_PAGES - 1) {
          throw new Error(
            "Micro.blog bookmark pagination did not terminate; refusing to publish partial data.",
          );
        }
      }

      const entries: Array<{ id: string; data: Record<string, unknown> }> = [];
      for (const [position, item] of collectedItems.entries()) {
        let url: string;
        try {
          url = normalizeBookmarkUrl(item.url);
        } catch (error) {
          throw new Error(
            `Micro.blog bookmark ${item.id} has an invalid URL: ${
              error instanceof Error ? error.message : String(error)
            }`,
            { cause: error },
          );
        }

        const domain = extractBookmarkDomain(url);
        const title = extractBookmarkTitle(item.title, item.content_html, domain);
        const rawDate = item._microblog?.date_favorited ?? item.date_published;
        if (!rawDate) {
          throw new Error(`Micro.blog bookmark ${item.id} has no date.`);
        }

        const bookmarkData: Bookmark = {
          title,
          url,
          domain,
          date: new Date(rawDate),
          summary: nonBlank(item.summary),
          tags: parseBookmarkTags(item.tags),
          position,
        };
        entries.push({
          id: item.id,
          data: await parseData({ id: item.id, data: bookmarkData }),
        });
      }

      // Fetch and validate everything first. Failures must not publish partial data.
      store.clear();
      for (const { id, data } of entries) {
        store.set({ id, data, digest: generateDigest(data) });
      }
      logger.info(`Micro.blog: stored ${entries.length} bookmarks`);
    },
  };
}
