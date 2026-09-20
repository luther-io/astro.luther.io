/**
 * Content Layer loader for the `links` collection, backed by Matter.
 *
 * Every build lists all items tagged `linklog` in full, validates the whole
 * result in memory, and only then replaces the store. Any failure throws and
 * fails the build — a stale or partial links list is never published as success.
 *
 * Annotations are revalidated rather than refetched. Matter defines an item's
 * `updated_at` as the last change to the item *or its associated data*, which
 * includes its annotations, so an unchanged `updated_at` proves the annotations
 * are unchanged. Items are always listed live, so untagging or deleting one is
 * still picked up immediately; only the per-item annotation request is skipped.
 * That is the expensive part: one request per item, paced under Matter's rate
 * limit, is ~57s for ~84 links versus ~2s when nothing has changed.
 */
import type { Loader, LoaderContext } from "astro/loaders";
import { z } from "astro/zod";
import { MatterClient, type MatterAnnotation, type MatterItem } from "./matter-api";

export const LINKLOG_TAG_NAME = "linklog";

/** Key under which the annotation cache is persisted in the collection's meta store. */
export const ANNOTATION_CACHE_KEY = "annotation-cache";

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

/**
 * One item's cached annotations, valid only while Matter reports the same
 * `updatedAt`. Stored verbatim as Matter sends it so the comparison is an exact
 * string match — never a parsed `Date`, whose round trip changes the format.
 */
export const cachedAnnotationsSchema = z.object({
  updatedAt: z.string(),
  annotations: z.array(linkAnnotationSchema),
});

export const annotationCacheSchema = z.record(z.string(), cachedAnnotationsSchema);

export type AnnotationCache = z.infer<typeof annotationCacheSchema>;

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

/**
 * A cache that will not parse costs one slow build, never correctness, so it is
 * discarded with a warning rather than failing. Production builds start with an
 * empty cache anyway — the store is not committed — so this only ever affects
 * local runs.
 */
export function readAnnotationCache(
  raw: string | undefined,
  warn: (message: string) => void,
): AnnotationCache {
  if (raw === undefined) return {};
  try {
    const parsed = annotationCacheSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
    warn("Matter: annotation cache is malformed; refetching every item.");
  } catch {
    warn("Matter: annotation cache is not valid JSON; refetching every item.");
  }
  return {};
}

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

export function normalizeItem(item: MatterItem, annotations: LinkAnnotation[]): MatterLink {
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
    annotations,
  };
}

export const hasTag = (item: MatterItem, tagId: string): boolean =>
  (item.tags ?? []).some((tag) => tag.id === tagId);

const invalidItem = (id: string, error: unknown): Error =>
  new Error(`Invalid Matter item ${id}: ${error instanceof Error ? error.message : String(error)}`);

export interface MatterFetchResult {
  links: Map<string, MatterLink>;
  /** Rebuilt from the items seen this run, so dropped items evict themselves. */
  cache: AnnotationCache;
  /** Items whose annotations were reused because `updated_at` had not moved. */
  reused: number;
  /** Items whose annotations were refetched. */
  fetched: number;
}

/**
 * Fetch and normalize every published link, reusing cached annotations for items
 * Matter reports as unchanged. Throws on any failure.
 */
export async function fetchMatterLinks(
  client: MatterClient,
  cached: AnnotationCache = {},
  log: (message: string) => void = () => {},
): Promise<MatterFetchResult> {
  const empty: MatterFetchResult = { links: new Map(), cache: {}, reused: 0, fetched: 0 };
  const tags = await client.listTags();
  const tag = tags.find((candidate) => candidate.name.toLowerCase() === LINKLOG_TAG_NAME);
  if (!tag) {
    log(`No "${LINKLOG_TAG_NAME}" tag exists in Matter; publishing zero links.`);
    return empty;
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
  const cache: AnnotationCache = {};
  let reused = 0;
  let fetched = 0;

  for (const item of eligible.values()) {
    const hit = cached[item.id];
    let annotations: LinkAnnotation[];

    if (hit !== undefined && hit.updatedAt === item.updated_at) {
      annotations = hit.annotations;
      reused++;
    } else {
      const raw = await client.listAnnotations(item.id);
      try {
        annotations = normalizeAnnotations(raw, item.id);
      } catch (error) {
        throw invalidItem(item.id, error);
      }
      fetched++;
    }

    try {
      links.set(item.id, normalizeItem(item, annotations));
    } catch (error) {
      throw invalidItem(item.id, error);
    }
    cache[item.id] = { updatedAt: item.updated_at, annotations };
  }

  return { links, cache, reused, fetched };
}

export function matterLinksLoader(options: MatterLoaderOptions = {}): Loader {
  return {
    name: "matter-links",
    schema: linkSchema,
    load: async ({
      store,
      meta,
      logger,
      generateDigest,
      parseData,
    }: LoaderContext): Promise<void> => {
      const client = new MatterClient({
        token: resolveToken(options.token),
        fetchImpl: options.fetchImpl,
        sleepImpl: options.sleepImpl,
        log: (message) => logger.warn(message),
      });

      const cached = readAnnotationCache(meta.get(ANNOTATION_CACHE_KEY), (message) =>
        logger.warn(message),
      );
      const { links, cache, reused, fetched } = await fetchMatterLinks(client, cached, (message) =>
        logger.info(message),
      );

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
      // Written only once the whole run has validated, so a failed build never
      // poisons the cache for the next one.
      meta.set(ANNOTATION_CACHE_KEY, JSON.stringify(cache));
      logger.info(
        `Matter: stored ${entries.length} links in ${client.requests} API requests ` +
          `(${reused} annotations reused, ${fetched} fetched)`,
      );
    },
  };
}
