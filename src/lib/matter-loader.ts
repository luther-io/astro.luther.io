/**
 * Content Layer loader for the `links` collection, backed by Matter.
 *
 * Every build performs a complete fetch of items tagged `linklog` plus their
 * annotations, validates the whole result in memory, and only then replaces
 * the store. Any failure throws and fails the build — a stale or partial
 * links list is never published as success.
 */
import type { Loader, LoaderContext } from "astro/loaders";
import { z } from "astro/zod";
import { MatterClient, type MatterAnnotation, type MatterItem } from "./matter-api";

export const LINKLOG_TAG_NAME = "linklog";

export const linkAnnotationSchema = z.object({
  id: z.string(),
  highlight: z.string(),
  note: z.string().optional(),
});

/**
 * Where Matter places the item. Inbox items sort above library items; within the
 * inbox lower `value` is higher, within the library higher `value` is higher.
 * Opaque — never derive dates from it.
 */
export const linkPositionSchema = z.object({
  scope: z.enum(["inbox", "library"]),
  value: z.number(),
});

export const linkSchema = z.object({
  title: z.string(),
  url: z.string(),
  domain: z.string(),
  description: z.string().optional(),
  date: z.coerce.date(),
  source: z.string().optional(),
  position: linkPositionSchema,
  annotations: z.array(linkAnnotationSchema).default([]),
});

export type LinkPosition = z.infer<typeof linkPositionSchema>;
export type LinkAnnotation = z.infer<typeof linkAnnotationSchema>;
export type MatterLink = z.infer<typeof linkSchema>;

export interface MatterLoaderOptions {
  /** Defaults to MATTER_API_TOKEN from the build environment. */
  token?: string;
  /** Test hook. */
  fetchImpl?: typeof fetch;
  /** Test hook. */
  sleepImpl?: (ms: number) => Promise<void>;
}

function resolveToken(explicit: string | undefined): string {
  const token = explicit ?? import.meta.env?.MATTER_API_TOKEN ?? process.env.MATTER_API_TOKEN;
  if (typeof token !== "string" || token.trim() === "") {
    throw new Error(
      "MATTER_API_TOKEN is not set. The links collection is loaded from Matter at build time and requires it.",
    );
  }
  return token.trim();
}

function extractDomain(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`unsupported URL protocol in ${url}`);
  }
  return parsed.hostname.replace(/^www\./, "");
}

const nonBlank = (value: string | null | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

function normalizeAnnotations(raw: MatterAnnotation[], itemId: string): LinkAnnotation[] {
  const byId = new Map<string, MatterAnnotation>();
  for (const annotation of raw) {
    if (annotation.item_id !== itemId) {
      throw new Error(
        `annotation ${annotation.id} belongs to ${annotation.item_id}, not ${itemId}`,
      );
    }
    byId.set(annotation.id, annotation);
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))
    .map((annotation) => ({
      id: annotation.id,
      highlight: annotation.text?.trim() ?? "",
      note: nonBlank(annotation.note),
    }));
}

function positionOf(item: MatterItem): LinkPosition {
  if (typeof item.library_position === "number") {
    return { scope: "library", value: item.library_position };
  }
  if (typeof item.inbox_position === "number") {
    return { scope: "inbox", value: item.inbox_position };
  }
  throw new Error(`item ${item.id} has neither library_position nor inbox_position`);
}

export function normalizeItem(item: MatterItem, annotations: MatterAnnotation[]): MatterLink {
  const title = nonBlank(item.title);
  if (!title) throw new Error(`item ${item.id} has no title`);
  return {
    title,
    url: item.url,
    domain: extractDomain(item.url),
    description: nonBlank(item.excerpt),
    date: new Date(item.updated_at),
    source: nonBlank(item.author?.name) ?? nonBlank(item.site_name),
    position: positionOf(item),
    annotations: normalizeAnnotations(annotations, item.id),
  };
}

export const hasTag = (item: MatterItem, tagId: string): boolean =>
  (item.tags ?? []).some((tag) => tag.id === tagId);

/** Fetch and normalize every published link. Throws on any failure. */
export async function fetchMatterLinks(
  client: MatterClient,
  log: (message: string) => void = () => {},
): Promise<Map<string, MatterLink>> {
  const tags = await client.listTags();
  const tag = tags.find((candidate) => candidate.name.toLowerCase() === LINKLOG_TAG_NAME);
  if (!tag) {
    log(`No "${LINKLOG_TAG_NAME}" tag exists in Matter; publishing zero links.`);
    return new Map();
  }

  const items = await client.listItemsByTag(tag.id);
  const eligible = new Map<string, MatterItem>();
  for (const item of items) {
    if (!hasTag(item, tag.id)) {
      throw new Error(`Matter returned item ${item.id} without the ${LINKLOG_TAG_NAME} tag`);
    }
    eligible.set(item.id, item);
  }
  log(`Matter: ${eligible.size} items tagged "${LINKLOG_TAG_NAME}"`);

  const links = new Map<string, MatterLink>();
  for (const item of eligible.values()) {
    const annotations = await client.listAnnotations(item.id);
    try {
      links.set(item.id, normalizeItem(item, annotations));
    } catch (error) {
      throw new Error(
        `Invalid Matter item ${item.id}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  return links;
}

export function matterLinksLoader(options: MatterLoaderOptions = {}): Loader {
  return {
    name: "matter-links",
    schema: linkSchema,
    load: async ({ store, logger, generateDigest, parseData }: LoaderContext): Promise<void> => {
      const client = new MatterClient({
        token: resolveToken(options.token),
        fetchImpl: options.fetchImpl,
        sleepImpl: options.sleepImpl,
        log: (message) => logger.warn(message),
      });

      const links = await fetchMatterLinks(client, (message) => logger.info(message));

      // Validate everything before touching the store.
      const entries: Array<{ id: string; data: Record<string, unknown> }> = [];
      for (const [id, link] of links) {
        const data = await parseData({ id, data: link });
        entries.push({ id, data });
      }

      store.clear();
      for (const { id, data } of entries) {
        store.set({ id, data, digest: generateDigest(data) });
      }
      logger.info(`Matter: stored ${entries.length} links in ${client.requests} API requests`);
    },
  };
}
