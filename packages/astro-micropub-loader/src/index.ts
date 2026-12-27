import type { Loader } from "astro/loaders";
import { z } from "astro/zod";
import {
  buildVariantSrcset,
  renderPostBody,
  type MicropubMediaAsset,
  type MicropubMediaExif,
  type MicropubMediaLocation,
  type MicropubMediaVariant,
} from "./render";

export {
  buildVariantSrcset,
  type MicropubMediaAsset,
  type MicropubMediaExif,
  type MicropubMediaLocation,
  type MicropubMediaVariant,
};

const publicUrl = z.url({ protocol: /^https?$/ }).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
});

const configSchema = z.object({
  "media-endpoint": publicUrl.optional(),
  destination: z.array(z.object({ uid: z.url() })),
});

const mediaVariantSchema = z.object({
  url: publicUrl,
  width: z.int().positive(),
  height: z.int().positive(),
});

const mediaExifSchema = z.object({
  make: z.string().optional(),
  model: z.string().optional(),
  lens: z.string().optional(),
  focalLengthMm: z.number().positive().optional(),
  aperture: z.number().positive().optional(),
  shutterSpeed: z.string().optional(),
  iso: z.int().positive().optional(),
  capturedAt: z.string().optional(),
  tzOffset: z.string().optional(),
});

const placeName = z.string().trim().min(1).max(200);
const mediaLocationSchema = z.object({
  city: placeName.nullable(),
  region: placeName.nullable(),
  country: placeName,
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  attribution: z.literal("© OpenStreetMap contributors"),
});

const mediaAssetSchema = z.object({
  url: publicUrl,
  width: z.int().positive().nullable().optional(),
  height: z.int().positive().nullable().optional(),
  variants: z
    .object({
      "480": mediaVariantSchema.optional(),
      "960": mediaVariantSchema.optional(),
      "1600": mediaVariantSchema.optional(),
    })
    .optional(),
  exif: mediaExifSchema.nullable().optional(),
  location: mediaLocationSchema.nullish().catch(null),
});

const pagingSchema = z.object({
  limit: z.int().positive(),
  offset: z.int().nonnegative(),
  total: z.int().nonnegative(),
  hasMore: z.boolean(),
});

const mediaPageSchema = z.object({
  items: z.array(mediaAssetSchema),
  paging: pagingSchema,
});

const photo = z.union([publicUrl, z.object({ value: publicUrl, alt: z.string().optional() })]);
const postProperties = z.looseObject({
  uid: z.tuple([z.string().min(1)]),
  url: z.tuple([publicUrl]),
  "mp-slug": z.tuple([z.string().min(1)]),
  published: z.tuple([z.iso.datetime({ offset: true })]),
  updated: z.tuple([z.iso.datetime({ offset: true })]),
  "post-status": z.tuple([z.literal("published")]),
  name: z.array(z.string()).optional(),
  summary: z.array(z.string()).optional(),
  category: z.array(z.string()).optional(),
  photo: z.array(photo).optional(),
  "bookmark-of": z.tuple([publicUrl]).optional(),
  "in-reply-to": z.tuple([publicUrl]).optional(),
  syndication: z.array(publicUrl).optional(),
  content: z.array(z.union([z.string(), z.object({ html: z.string() })])).optional(),
});

const sections = {
  articles: "article",
  notes: "note",
  photos: "photo",
  bookmarks: "bookmark",
  replies: "reply",
} as const;

const postSchema = postProperties.extend({
  kind: z.enum(sections),
  media: z.record(z.string(), mediaAssetSchema).optional(),
});
export type MicropubPost = z.infer<typeof postSchema>;

/** The post's kind, or `undefined` when the CMS supports a post type this loader doesn't. */
function postKind(properties: z.infer<typeof postProperties>): {
  section: string;
  kind: MicropubPost["kind"] | undefined;
} {
  const segments = new URL(properties.url[0]).pathname.split("/");
  const [section, encodedSlug, end] = segments.slice(-3);
  if (
    end !== "" ||
    !section ||
    !encodedSlug ||
    decodeURIComponent(encodedSlug) !== properties["mp-slug"][0]
  )
    throw new Error("Micropub CMS returned a canonical URL inconsistent with the post slug.");
  return {
    section,
    kind: new Map<string, MicropubPost["kind"]>(Object.entries(sections)).get(section),
  };
}

const pageSchema = z.object({
  items: z.array(z.object({ type: z.tuple([z.literal("h-entry")]), properties: postProperties })),
  paging: pagingSchema,
});

function required(name: string, value: string | undefined): string {
  const setting = value?.trim();
  if (!setting) throw new Error(`${name} is required to load Micropub CMS posts.`);
  return setting;
}

function configuredUrl(name: string, value: string): URL {
  const url = URL.parse(value);
  if (
    !url ||
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(`${name} must be an HTTP(S) URL without credentials, query, or fragment.`);
  }
  if (
    name === "MPCMS_URL" &&
    url.protocol === "http:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  ) {
    throw new Error("MPCMS_URL must use HTTPS unless it points to localhost, 127.0.0.1, or [::1].");
  }
  return url;
}

export function micropubLoader(): Loader & { schema: typeof postSchema } {
  return {
    name: "@luther-io/astro-micropub-loader",
    schema: postSchema,
    async load({ store, parseData, generateDigest, renderMarkdown, logger }) {
      const endpoint = configuredUrl(
        "MPCMS_URL",
        required("MPCMS_URL", import.meta.env.MPCMS_URL ?? process.env.MPCMS_URL),
      );
      const site = configuredUrl(
        "MPCMS_SITE",
        required("MPCMS_SITE", import.meta.env.MPCMS_SITE ?? process.env.MPCMS_SITE),
      );
      const token = required("MPCMS_TOKEN", import.meta.env.MPCMS_TOKEN ?? process.env.MPCMS_TOKEN);
      endpoint.pathname = `${endpoint.pathname.replace(/\/$/, "")}/micropub`;

      async function queryEndpoint(
        targetEndpoint: URL,
        params: Record<string, string>,
      ): Promise<unknown> {
        const url = new URL(targetEndpoint);
        url.search = new URLSearchParams(params).toString();
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          redirect: "error",
          signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok)
          throw new Error(`Micropub CMS ${params.q} query failed (HTTP ${response.status}).`);
        try {
          return await response.json();
        } catch {
          throw new Error(`Micropub CMS ${params.q} query returned invalid JSON.`);
        }
      }

      const query = (params: Record<string, string>): Promise<unknown> =>
        queryEndpoint(endpoint, params);

      const config = configSchema.safeParse(await query({ q: "config" }));
      if (!config.success) throw new Error("Micropub CMS returned invalid destination data.");
      const destination = config.data.destination.find(
        ({ uid }) => new URL(uid).href.replace(/\/$/, "") === site.href.replace(/\/$/, ""),
      );
      if (!destination)
        throw new Error("MPCMS_SITE is not a destination available to MPCMS_TOKEN.");

      const destinationUid = destination.uid;

      const mediaByUrl = new Map<string, MicropubMediaAsset>();
      const rawMediaEndpoint = config.data["media-endpoint"];
      if (rawMediaEndpoint) {
        const mediaEndpoint = configuredUrl("media-endpoint", rawMediaEndpoint);
        if (mediaEndpoint.origin === endpoint.origin) {
          let mediaTotal: number | undefined;
          let mediaRead = 0;
          do {
            const mediaPage = mediaPageSchema.safeParse(
              await queryEndpoint(mediaEndpoint, {
                q: "source",
                "mp-destination": destinationUid,
                limit: "100",
                offset: String(mediaRead),
              }),
            );
            if (!mediaPage.success) {
              throw new Error("Micropub CMS returned an invalid media-source page.");
            }
            const { items, paging } = mediaPage.data;
            mediaTotal ??= paging.total;
            const end = mediaRead + items.length;
            const expectMore = end < mediaTotal;
            if (
              paging.offset !== mediaRead ||
              paging.total !== mediaTotal ||
              items.length > paging.limit ||
              end > mediaTotal ||
              paging.hasMore !== expectMore ||
              (paging.hasMore && !items.length)
            ) {
              throw new Error("Micropub CMS returned inconsistent media pagination.");
            }
            for (const item of items) {
              mediaByUrl.set(item.url, item);
              for (const tier of ["480", "960", "1600"] as const) {
                const variantUrl = item.variants?.[tier]?.url;
                if (variantUrl) mediaByUrl.set(variantUrl, item);
              }
            }
            mediaRead = end;
          } while (mediaRead < mediaTotal);
        }
      }

      async function readPage(offset: number): Promise<z.infer<typeof pageSchema>> {
        const page = pageSchema.safeParse(
          await query({
            q: "source",
            "mp-destination": destinationUid,
            "post-status": "published",
            limit: "100",
            offset: String(offset),
          }),
        );
        if (!page.success) throw new Error("Micropub CMS returned an invalid published-post page.");
        return page.data;
      }

      const posts = new Map<string, Parameters<typeof store.set>[0]>();
      const priorPages: { offset: number; digest: string }[] = [];
      const seen = new Set<string>();
      const skipped = new Map<string, number>();
      let total: number | undefined;
      do {
        const offset = seen.size;
        const page = await readPage(offset);
        const { items, paging } = page;
        total ??= paging.total;
        const end = offset + items.length;
        const expectMore = end < total;
        if (
          paging.offset !== offset ||
          paging.total !== total ||
          items.length > paging.limit ||
          end > total ||
          paging.hasMore !== expectMore ||
          (paging.hasMore && !items.length)
        ) {
          throw new Error("Micropub CMS returned inconsistent pagination.");
        }
        if (expectMore) priorPages.push({ offset, digest: generateDigest(page) });
        for (const { properties } of items) {
          const id = properties.uid[0];
          if (seen.has(id)) throw new Error("Micropub CMS returned a duplicate post UID.");
          seen.add(id);
          const { section, kind } = postKind(properties);
          if (!kind) {
            skipped.set(section, (skipped.get(section) ?? 0) + 1);
            continue;
          }
          if (
            (kind === "photo" && !properties.photo?.length) ||
            (kind === "bookmark" && !properties["bookmark-of"]) ||
            (kind === "reply" && !properties["in-reply-to"])
          ) {
            throw new Error(
              `Micropub CMS returned a ${kind} post without its required media or target.`,
            );
          }
          const matchedMedia: Record<string, MicropubMediaAsset> = {};
          for (const entry of properties.photo ?? []) {
            const photoUrl = typeof entry === "string" ? entry : entry.value;
            const asset = mediaByUrl.get(photoUrl);
            if (asset) matchedMedia[photoUrl] = asset;
          }
          const rendered = await renderPostBody(
            properties.content ?? [],
            renderMarkdown,
            mediaByUrl,
          );
          const rawData =
            Object.keys(matchedMedia).length > 0
              ? { ...properties, kind, media: matchedMedia }
              : { ...properties, kind };
          const data = await parseData({ id, data: rawData });
          posts.set(id, { id, data, rendered, digest: generateDigest({ data, rendered }) });
        }
      } while (seen.size < total);

      // Offset paging has no snapshot token. Recheck earlier pages after reading the last one
      // so an edit or same-count replacement across page boundaries fails before publication.
      for (const { offset, digest } of priorPages.reverse()) {
        if (generateDigest(await readPage(offset)) !== digest) {
          throw new Error("Micropub CMS listing changed during pagination; rebuild to retry.");
        }
      }
      for (const [section, count] of skipped) {
        logger.warn(`Skipped ${count} post(s) of an unsupported type under /${section}/.`);
      }
      store.clear();
      for (const post of posts.values()) store.set(post);
    },
  };
}
