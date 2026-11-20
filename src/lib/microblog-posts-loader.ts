import type { Loader, LoaderContext } from "astro/loaders";
import { z } from "astro/zod";
import sanitizeHtml from "sanitize-html";
import { formatDate, getReadingTime } from "./content-utils";
import {
  MICROBLOG_API_BASE,
  createMicroblogClient,
  isoTimestampSchema,
  microblogIdSchema,
  webUrlSchema,
} from "./microblog-api";

// This module runs only during content loading. Never import it into browser code.
const DEFAULT_SITE_HOST = "mb.luther.io";
const PAGE_LIMIT = 50;
const MAX_PAGES = 100;

export const microblogPostSchema = z.object({
  uid: z.string(),
  title: z.string().trim().min(1),
  hasTitle: z.boolean(),
  description: z.string().trim().min(1),
  listExcerpt: z.string().trim().min(1).optional(),
  publishDate: z.coerce.date(),
  tags: z.array(z.string()),
  sourceUrl: webUrlSchema,
  inReplyTo: webUrlSchema.optional(),
  plainText: z.string(),
  readMinutes: z.number().int().min(1),
  imageCount: z.number().int().nonnegative(),
});

export type MicroblogPost = z.infer<typeof microblogPostSchema>;

export interface MicroblogPostsLoaderOptions {
  token?: string;
  siteHost?: string;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

const micropubConfigSchema = z.object({
  destination: z.array(
    z.object({
      uid: z.string().trim().min(1),
      name: z.string().nullish(),
      "microblog-title": z.string().nullish(),
    }),
  ),
});

type MicropubConfig = z.infer<typeof micropubConfigSchema>;

const contentValueSchema = z.union([
  z.string(),
  z.object({
    html: z.string().optional(),
    value: z.string().optional(),
  }),
]);

const micropubItemSchema = z.object({
  type: z.union([z.string(), z.array(z.string())]),
  properties: z.object({
    uid: z.array(microblogIdSchema).min(1),
    name: z.array(z.string()).nullish(),
    content: z.array(contentValueSchema).nullish(),
    summary: z.array(z.string()).nullish(),
    published: z.array(isoTimestampSchema).min(1),
    "post-status": z.array(z.string()).nullish(),
    url: z.array(webUrlSchema).min(1),
    category: z.array(z.string()).nullish(),
    "in-reply-to": z.array(z.string()).nullish(),
  }),
});

type MicropubItem = z.infer<typeof micropubItemSchema>;

const micropubSourceSchema = z.object({
  items: z.array(micropubItemSchema),
});

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
};

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "hr",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "del",
    "ins",
    "mark",
    "small",
    "sub",
    "sup",
    "abbr",
    "cite",
    "q",
    "blockquote",
    "pre",
    "code",
    "kbd",
    "samp",
    "var",
    "ul",
    "ol",
    "li",
    "dl",
    "dt",
    "dd",
    "a",
    "img",
    "figure",
    "figcaption",
    "picture",
    "source",
    "audio",
    "video",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "th",
    "td",
    "caption",
    "details",
    "summary",
    "footer",
    "div",
    "span",
  ],
  nonTextTags: [
    "script",
    "style",
    "textarea",
    "option",
    "noscript",
    "iframe",
    "object",
    "embed",
    "svg",
    "math",
  ],
  allowedAttributes: {
    a: ["href", "title", "rel", "target"],
    img: ["src", "alt", "title", "width", "height", "loading", "decoding"],
    source: ["src", "srcset", "type", "media"],
    audio: ["src", "controls", "preload"],
    video: ["src", "controls", "poster", "width", "height", "preload"],
    blockquote: ["cite", "class"],
    q: ["cite"],
    h1: ["id"],
    h2: ["id"],
    h3: ["id"],
    h4: ["id"],
    h5: ["id"],
    h6: ["id"],
    pre: ["class", "tabindex", "data-language"],
    code: ["class"],
    span: ["class", "style"],
    th: ["colspan", "rowspan", "align", "scope"],
    td: ["colspan", "rowspan", "align", "scope"],
    ol: ["start", "type", "reversed"],
    li: ["value"],
    details: ["open"],
    abbr: ["title"],
  },
  allowedStyles: {
    span: {
      color: [/^#[0-9a-fA-F]{3,8}$/],
    },
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: {
    img: ["http", "https"],
    source: ["http", "https"],
    audio: ["http", "https"],
    video: ["http", "https"],
  },
  allowProtocolRelative: false,
  transformTags: {
    img: (tagName: string, attribs: sanitizeHtml.Attributes): sanitizeHtml.Tag => ({
      tagName,
      attribs: {
        ...attribs,
        loading: attribs.loading || "lazy",
        decoding: attribs.decoding || "async",
        alt: attribs.alt ?? "",
      },
    }),
    a: (tagName: string, attribs: sanitizeHtml.Attributes): sanitizeHtml.Tag => {
      const nextAttribs = { ...attribs };
      if (nextAttribs.target === "_blank") {
        const relTokens = new Set(
          (nextAttribs.rel ?? "")
            .split(/\s+/)
            .map((token) => token.trim().toLowerCase())
            .filter(Boolean),
        );
        relTokens.add("noopener");
        relTokens.add("noreferrer");
        nextAttribs.rel = [...relTokens].join(" ");
      } else {
        delete nextAttribs.target;
      }
      return { tagName, attribs: nextAttribs };
    },
  },
};

function nonBlank(value: string | null | undefined): string | undefined {
  const collapsed = value?.replace(/\s+/g, " ").trim();
  return collapsed ? collapsed : undefined;
}

function normalizeHost(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    return parsed.hostname.toLowerCase();
  } catch {
    return trimmed
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "");
  }
}

function resolveDestinationUid(config: MicropubConfig, siteHost: string): string {
  const target = normalizeHost(siteHost);
  if (!target) {
    throw new Error("Micro.blog siteHost must be non-empty.");
  }
  const matches = config.destination.filter((dest) => {
    const candidates = new Set(
      [dest.name, dest["microblog-title"], dest.uid]
        .filter((value): value is string => typeof value === "string" && value.trim() !== "")
        .map(normalizeHost)
        .filter(Boolean),
    );
    return candidates.has(target);
  });
  if (matches.length === 0) {
    throw new Error(`Micro.blog Micropub config has no destination matching "${siteHost}".`);
  }
  if (matches.length > 1) {
    throw new Error(`Micro.blog Micropub config has multiple destinations matching "${siteHost}".`);
  }
  return matches[0]!.uid;
}

function isHEntry(type: MicropubItem["type"]): boolean {
  return typeof type === "string" ? type === "h-entry" : type.includes("h-entry");
}

function extractRawContent(values: MicropubItem["properties"]["content"]): string {
  const first = values?.[0];
  if (typeof first === "string") return first;
  if (first && typeof first === "object") {
    return first.value ?? first.html ?? "";
  }
  return "";
}

/** Derive a deterministic luther.io article slug from a Micro.blog permalink path. */
export function deriveMicroblogSlug(sourceUrl: string, uid: string): string {
  const { pathname } = new URL(sourceUrl);
  const cleaned = pathname.replace(/^\/+|\/+$/g, "").replace(/\.html?$/i, "");
  const decoded = cleaned
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    })
    .join("-");
  const normalized = decoded
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || `mb-${uid}`;
}

/**
 * Astro's `renderMarkdown` calls `parseFrontmatter` internally, so a Micro.blog
 * note starting with a `---` thematic break would otherwise be stripped as empty
 * YAML frontmatter. Convert only a leading `---` rule to `***`.
 */
export function prepareMarkdownForRender(raw: string): string {
  return raw.replace(/\r\n?/g, "\n").replace(/^([ \t]*)---(?=[ \t]*(?:\n|$))/, "$1***");
}

/** Sanitize rendered Micro.blog HTML with a strict allowlist (defence in depth). */
export function sanitizeMicroblogHtml(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      const codePoint = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    }
    if (lower.startsWith("#")) {
      const codePoint = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : match;
    }
    return NAMED_HTML_ENTITIES[lower] ?? match;
  });
}

/** Extract clean plain-text paragraphs from already-sanitized HTML. */
export function extractParagraphs(sanitizedHtml: string): string[] {
  const withBreaks = sanitizedHtml
    .replace(/<(?:br|hr)\s*\/?>/gi, "\n\n")
    .replace(
      /<\/(?:p|div|blockquote|pre|h[1-6]|li|dt|dd|tr|figcaption|footer|section|article|aside|header|table|ul|ol|dl|figure|details|summary)>/gi,
      "\n\n",
    );
  const stripped = decodeHtmlEntities(withBreaks.replace(/<[^>]*>/g, ""));
  return stripped
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Truncate text on word boundaries up to `maxLength` characters with an ellipsis. */
export function truncateWords(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  if (maxLength <= 1) return "…";
  const slice = normalized.slice(0, maxLength);
  const lastSpace = slice.lastIndexOf(" ");
  const fallback = normalized.slice(0, maxLength - 1);
  const cut = lastSpace >= Math.floor(maxLength * 0.5) ? slice.slice(0, lastSpace) : fallback;
  const trimmed = cut.replace(/[.,;:!?-]+$/u, "").trimEnd();
  return `${trimmed || fallback.trimEnd()}…`;
}

function uniqueTags(raw: string[] | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const tag of raw) {
    const cleaned = nonBlank(tag);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      tags.push(cleaned);
    }
  }
  return tags;
}

function firstValidUrl(values: string[] | null | undefined): string | undefined {
  if (!values) return undefined;
  for (const value of values) {
    const parsed = webUrlSchema.safeParse(value.trim());
    if (parsed.success) return parsed.data;
  }
  return undefined;
}

export function microblogPostsLoader(options: MicroblogPostsLoaderOptions = {}): Loader {
  const siteHost = options.siteHost ?? DEFAULT_SITE_HOST;

  return {
    name: "microblog-posts",
    schema: microblogPostSchema,
    load: async ({
      store,
      logger,
      generateDigest,
      parseData,
      renderMarkdown,
    }: LoaderContext): Promise<void> => {
      const client = createMicroblogClient({
        token: options.token,
        fetchImpl: options.fetchImpl,
        sleepImpl: options.sleepImpl,
        warn: (message) => logger.warn(message),
        resource: "post",
      });

      const rawConfig = await client.getJson(`${MICROBLOG_API_BASE}/micropub?q=config`);
      const parsedConfig = micropubConfigSchema.safeParse(rawConfig);
      if (!parsedConfig.success) {
        throw new Error("Micro.blog returned malformed Micropub config data.");
      }
      const destinationUid = resolveDestinationUid(parsedConfig.data, siteHost);

      const seenUids = new Set<string>();
      const collectedItems: MicropubItem[] = [];
      let offset = 0;

      for (let page = 0; page < MAX_PAGES; page++) {
        const url =
          `${MICROBLOG_API_BASE}/micropub?q=source` +
          `&mp-destination=${encodeURIComponent(destinationUid)}` +
          `&mp-channel=default&limit=${PAGE_LIMIT}&offset=${offset}`;
        const parsedSource = micropubSourceSchema.safeParse(await client.getJson(url));
        if (!parsedSource.success) {
          throw new Error("Micro.blog returned malformed Micropub source data.");
        }

        const pageItems = parsedSource.data.items;
        if (pageItems.length === 0) break;

        let addedThisPage = 0;
        for (const item of pageItems) {
          const uid = item.properties.uid[0]!;
          if (!seenUids.has(uid)) {
            seenUids.add(uid);
            collectedItems.push(item);
            addedThisPage++;
          }
        }
        if (addedThisPage === 0) {
          throw new Error(
            "Micro.blog Micropub pagination repeated previously seen items; refusing to loop.",
          );
        }

        offset += pageItems.length;
        if (page === MAX_PAGES - 1) {
          throw new Error(
            "Micro.blog Micropub pagination did not terminate; refusing to publish partial data.",
          );
        }
      }

      const publishedItems = collectedItems.filter(
        (item) =>
          isHEntry(item.type) && (item.properties["post-status"]?.includes("published") ?? false),
      );

      const baseSlugs = publishedItems.map((item) =>
        deriveMicroblogSlug(item.properties.url[0]!, item.properties.uid[0]!),
      );
      const slugCounts = new Map<string, number>();
      for (const slug of baseSlugs) {
        slugCounts.set(slug, (slugCounts.get(slug) ?? 0) + 1);
      }

      const usedSlugs = new Set<string>();
      const entries: Array<{
        id: string;
        data: Record<string, unknown>;
        body: string;
        rendered: { html: string; metadata?: Record<string, unknown> };
      }> = [];

      for (let i = 0; i < publishedItems.length; i++) {
        const item = publishedItems[i]!;
        const props = item.properties;
        const uid = props.uid[0]!;
        const baseSlug = baseSlugs[i]!;
        const id = (slugCounts.get(baseSlug) ?? 0) > 1 ? `${baseSlug}-${uid}` : baseSlug;
        if (usedSlugs.has(id)) {
          throw new Error(`Duplicate Micro.blog slug generated: ${id}`);
        }
        usedSlugs.add(id);

        const rawMarkdown = extractRawContent(props.content);
        const prepared = prepareMarkdownForRender(rawMarkdown);
        const rendered = await renderMarkdown(prepared);
        const sanitizedHtml = sanitizeMicroblogHtml(rendered.html);
        const paragraphs = extractParagraphs(sanitizedHtml);
        const plainText = paragraphs.join("\n\n");
        const imageCount = (sanitizedHtml.match(/<img\b/gi) ?? []).length;
        const readMinutes = getReadingTime(plainText || "a");
        const publishDate = new Date(props.published[0]!);

        const rawTitle = nonBlank(props.name?.[0]);
        const rawSummary = nonBlank(props.summary?.[0]);
        const hasTitle = rawTitle !== undefined;

        let title: string;
        let description: string;
        let listExcerpt: string | undefined;

        if (hasTitle) {
          title = rawTitle;
          description =
            rawSummary ??
            (plainText ? truncateWords(plainText, 180) : `Published on ${formatDate(publishDate)}`);
          listExcerpt = description;
        } else {
          const firstParagraph = paragraphs[0] ?? "";
          title = firstParagraph
            ? truncateWords(firstParagraph, 110)
            : imageCount > 0
              ? `Photo · ${formatDate(publishDate)}`
              : `Note · ${formatDate(publishDate)}`;
          description =
            rawSummary ??
            (plainText ? truncateWords(plainText, 200) : `Published on ${formatDate(publishDate)}`);
          listExcerpt =
            rawSummary ??
            (paragraphs.length > 1 ? truncateWords(paragraphs.slice(1).join(" "), 180) : undefined);
        }

        const postData: MicroblogPost = {
          uid,
          title,
          hasTitle,
          description,
          listExcerpt,
          publishDate,
          tags: uniqueTags(props.category),
          sourceUrl: props.url[0]!,
          inReplyTo: firstValidUrl(props["in-reply-to"]),
          plainText,
          readMinutes,
          imageCount,
        };

        const data = await parseData({ id, data: postData });
        entries.push({
          id,
          data,
          body: rawMarkdown,
          rendered: {
            html: sanitizedHtml,
            metadata: rendered.metadata,
          },
        });
      }

      // Fetch, validate, and render everything first. Failures must not publish partial data.
      store.clear();
      for (const entry of entries) {
        store.set({
          id: entry.id,
          data: entry.data,
          body: entry.body,
          rendered: entry.rendered,
          digest: generateDigest({ data: entry.data, html: entry.rendered.html }),
        });
      }
      logger.info(`Micro.blog: stored ${entries.length} posts from ${siteHost}`);
    },
  };
}
