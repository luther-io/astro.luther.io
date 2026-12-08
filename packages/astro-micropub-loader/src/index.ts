import type { Loader } from "astro/loaders";
import { z } from "astro/zod";

const configSchema = z.object({
  destination: z.array(z.object({ uid: z.url() })),
});

const postProperties = z.looseObject({
  uid: z.tuple([z.string().min(1)]),
  url: z.tuple([z.url()]),
  "post-status": z.tuple([z.literal("published")]),
  name: z.array(z.string()).optional(),
  content: z.array(z.union([z.string(), z.object({ html: z.string() })])).optional(),
});

const pageSchema = z.object({
  items: z.array(z.object({ type: z.tuple([z.literal("h-entry")]), properties: postProperties })),
  paging: z.object({
    limit: z.int().positive(),
    offset: z.int().nonnegative(),
    total: z.int().nonnegative(),
    hasMore: z.boolean(),
  }),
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
  return url;
}

export function micropubLoader(): Loader & { schema: typeof postProperties } {
  return {
    name: "@luther-io/astro-micropub-loader",
    schema: postProperties,
    async load({ store, parseData, generateDigest }) {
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

      async function query(params: Record<string, string>): Promise<unknown> {
        const url = new URL(endpoint);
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

      const config = configSchema.safeParse(await query({ q: "config" }));
      if (!config.success) throw new Error("Micropub CMS returned invalid destination data.");
      const destination = config.data.destination.find(
        ({ uid }) => new URL(uid).href.replace(/\/$/, "") === site.href.replace(/\/$/, ""),
      );
      if (!destination)
        throw new Error("MPCMS_SITE is not a destination available to MPCMS_TOKEN.");

      const posts = new Map<string, z.infer<typeof postProperties>>();
      let total: number | undefined;
      do {
        const offset = posts.size;
        const page = pageSchema.safeParse(
          await query({
            q: "source",
            "mp-destination": destination.uid,
            "post-status": "published",
            limit: "100",
            offset: String(offset),
          }),
        );
        if (!page.success) throw new Error("Micropub CMS returned an invalid published-post page.");
        const { items, paging } = page.data;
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
        for (const { properties } of items) {
          const id = properties.uid[0];
          if (posts.has(id)) throw new Error("Micropub CMS returned a duplicate post UID.");
          posts.set(id, await parseData({ id, data: properties }));
        }
      } while (posts.size < total);

      store.clear();
      for (const [id, data] of posts) store.set({ id, data, digest: generateDigest(data) });
    },
  };
}
