import type { Loader, LoaderContext } from "astro/loaders";
import { z } from "astro/zod";
import sanitizeHtml from "sanitize-html";
import { formatDate, getReadingTime } from "./content-utils";
import {
  MICROBLOG_API_BASE,
  createMicroblogClient,
  decodeHtmlEntities,
  isoTimestampSchema,
  microblogIdSchema,
  webUrlSchema,
} from "./microblog-api";

// This module runs only during content loading. Never import it into browser code.
const DEFAULT_SITE_HOST = "mb.luther.io";
const PAGE_LIMIT = 50;
const MAX_PAGES = 100;

export const postKindSchema = z.enum(["article", "note", "photo", "link"]);

export type PostKind = z.infer<typeof postKindSchema>;

export const microblogPhotoSchema = z.object({
  src: webUrlSchema,
  alt: z.string(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export type MicroblogPhoto = z.infer<typeof microblogPhotoSchema>;

export const microblogReferenceSchema = z.object({
  url: webUrlSchema,
  domain: z.string().trim().min(1),
  author: z.string().trim().min(1).optional(),
  title: z.string().trim().min(1).optional(),
  quoteHtml: z.string().trim().min(1).optional(),
  quoteText: z.string().trim().min(1).optional(),
});

export type MicroblogReference = z.infer<typeof microblogReferenceSchema>;

export const microblogPostSchema = z.object({
  uid: z.string(),
  kind: postKindSchema,
  title: z.string().trim().min(1),
  hasTitle: z.boolean(),
  summary: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1),
  listExcerpt: z.string().trim().min(1).optional(),
  captionHtml: z.string().optional(),
  bodyHtml: z.string().optional(),
  publishDate: z.coerce.date(),
  tags: z.array(z.string()),
  sourceUrl: webUrlSchema,
  inReplyTo: webUrlSchema.optional(),
  reference: microblogReferenceSchema.optional(),
  plainText: z.string(),
  readMinutes: z.number().int().min(1),
  imageCount: z.number().int().nonnegative(),
  photos: z.array(microblogPhotoSchema),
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
    "bookmark-of": z.array(z.string()).nullish(),
  }),
});

type MicropubItem = z.infer<typeof micropubItemSchema>;

const micropubSourceSchema = z.object({
  items: z.array(micropubItemSchema),
});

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

/** Count whitespace-delimited words in plain text. */
export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function parsePositiveIntAttr(value: string | undefined): number | undefined {
  if (!value || !/^\d+$/.test(value.trim())) return undefined;
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function parseHtmlAttributes(raw: string): Map<string, string> {
  const attrs = new Map<string, string>();
  const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const attrMatch of raw.matchAll(attrRegex)) {
    const name = attrMatch[1]?.toLowerCase();
    const rawValue = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "";
    if (name) {
      attrs.set(name, rawValue);
    }
  }
  return attrs;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Format a bare lowercase display domain (stripping any leading `www.`). */
export function formatDomain(url: string): string {
  return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
}

/** Extract validated image metadata from already-sanitized HTML. */
export function extractPhotosFromHtml(sanitizedHtml: string): MicroblogPhoto[] {
  const photos: MicroblogPhoto[] = [];
  const imgTagRegex = /<img\b[^>]*>/gi;

  for (const tagMatch of sanitizedHtml.matchAll(imgTagRegex)) {
    const attrs = parseHtmlAttributes(tagMatch[0]);

    const rawSrc = attrs.get("src");
    if (!rawSrc) continue;
    const parsedSrc = webUrlSchema.safeParse(decodeHtmlEntities(rawSrc).trim());
    if (!parsedSrc.success) continue;

    const alt = decodeHtmlEntities(attrs.get("alt") ?? "")
      .replace(/\s+/g, " ")
      .trim();
    const width = parsePositiveIntAttr(attrs.get("width"));
    const height = parsePositiveIntAttr(attrs.get("height"));

    photos.push({
      src: parsedSrc.data,
      alt,
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
    });
  }

  return photos;
}

/**
 * Strip `<img>` elements and empty wrappers from already-sanitized HTML so a photo post's
 * prose caption renders above the gallery without duplicating images.
 */
export function stripImagesForCaptionHtml(sanitizedHtml: string): string | undefined {
  let cleaned = sanitizedHtml.replace(/<img\b[^>]*\/?>/gi, "");

  let previous = "";
  while (cleaned !== previous) {
    previous = cleaned;
    cleaned = cleaned
      .replace(/<picture\b[^>]*>\s*(?:<source\b[^>]*\/?>\s*)*<\/picture>/gi, "")
      .replace(/<a\b[^>]*>(?:\s|&nbsp;|&#160;|<br\s*\/?>)*<\/a>/gi, "")
      .replace(/<figure\b[^>]*>\s*(?:<figcaption\b[^>]*>\s*<\/figcaption>\s*)?<\/figure>/gi, "")
      .replace(/(<p\b[^>]*>)(?:\s|&nbsp;|&#160;|<br\s*\/?>)+/gi, "$1")
      .replace(/(?:\s|&nbsp;|&#160;|<br\s*\/?>)+(<\/p>)/gi, "$1")
      .replace(/<(p|div|figure)\b[^>]*>\s*<\/\1>/gi, "");
  }

  cleaned = cleaned.trim();
  const textOnly = decodeHtmlEntities(cleaned.replace(/<[^>]*>/g, ""))
    .replace(/\u00a0/g, " ")
    .trim();
  return textOnly ? cleaned : undefined;
}

/** Parse a Micro.blog `<blockquote class="quoteback">` embed into structured reference metadata. */
export function parseQuotebackBlock(rawBlockHtml: string): MicroblogReference | undefined {
  const blockMatch = rawBlockHtml.match(/<blockquote\b([^>]*)>([\s\S]*?)<\/blockquote>/i);
  if (!blockMatch) return undefined;

  const blockAttrs = parseHtmlAttributes(blockMatch[1] ?? "");
  const innerHtml = blockMatch[2] ?? "";

  const footerMatch = innerHtml.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i);
  const footerHtml = footerMatch?.[1] ?? "";
  const bodyRaw =
    footerMatch && footerMatch.index !== undefined
      ? innerHtml.slice(0, footerMatch.index) +
        innerHtml.slice(footerMatch.index + footerMatch[0].length)
      : innerHtml;

  const footerLinkMatch = footerHtml.match(/<a\b([^>]*)>/i);
  const footerHref = footerLinkMatch
    ? parseHtmlAttributes(footerLinkMatch[1] ?? "").get("href")
    : undefined;

  let resolvedUrl: string | undefined;
  for (const candidate of [blockAttrs.get("cite"), footerHref]) {
    if (!candidate) continue;
    const parsed = webUrlSchema.safeParse(decodeHtmlEntities(candidate).trim());
    if (parsed.success) {
      resolvedUrl = parsed.data;
      break;
    }
  }
  if (!resolvedUrl) return undefined;

  const domain = formatDomain(resolvedUrl);
  const rawAuthor = nonBlank(decodeHtmlEntities(blockAttrs.get("data-author") ?? ""));
  const beforeCite = footerHtml.replace(/<cite\b[\s\S]*$/i, "");
  const footerAuthor = nonBlank(decodeHtmlEntities(beforeCite.replace(/<[^>]*>/g, "")));
  const authorCandidate = rawAuthor ?? footerAuthor;
  const author =
    authorCandidate &&
    authorCandidate.toLowerCase() !== domain &&
    authorCandidate.toLowerCase() !== `www.${domain}`
      ? authorCandidate
      : undefined;

  const title = nonBlank(decodeHtmlEntities(blockAttrs.get("data-title") ?? ""));

  const normalizedUrl = resolvedUrl.replace(/\/+$/, "");
  const cleanedBody = bodyRaw
    .trim()
    .replace(
      /(\s*<a\b([^>]*)>([\s\S]*?)<\/a>)(\s*<\/p>\s*)$/i,
      (full, _anchor, rawAttrs, rawText, closing) => {
        const anchorAttrs = parseHtmlAttributes(rawAttrs);
        const href = decodeHtmlEntities(anchorAttrs.get("href") ?? "").trim();
        const text = nonBlank(decodeHtmlEntities(rawText.replace(/<[^>]*>/g, "")))?.toLowerCase();
        const hrefMatches = href === resolvedUrl || href.replace(/\/+$/, "") === normalizedUrl;
        const textMatchesDomain = text === domain || text === `www.${domain}`;
        if (hrefMatches || textMatchesDomain) {
          return closing;
        }
        return full;
      },
    );

  const sanitizedQuoteHtml = sanitizeMicroblogHtml(cleanedBody)
    .replace(/<p\b[^>]*>\s*<\/p>/gi, "")
    .trim();
  const quoteText = nonBlank(extractParagraphs(sanitizedQuoteHtml).join(" "));

  return {
    url: resolvedUrl,
    domain,
    ...(author ? { author } : {}),
    ...(title ? { title } : {}),
    ...(sanitizedQuoteHtml && quoteText ? { quoteHtml: sanitizedQuoteHtml, quoteText } : {}),
  };
}

/** Render clean, sanitizer-safe Swiss reference blockquote HTML for inline article embeds. */
export function renderInlineQuotebackHtml(ref: MicroblogReference): string {
  const label = ref.author ? `${ref.author} · ${ref.domain}` : ref.domain;
  const titleHtml =
    ref.title && ref.title !== ref.quoteText
      ? `<p><strong>${escapeHtml(ref.title)}</strong></p>`
      : "";
  const bodyHtml = ref.quoteHtml ?? "";
  return `<blockquote class="quoteback" cite="${escapeHtml(ref.url)}">${titleHtml}${bodyHtml}<footer><cite><a href="${escapeHtml(ref.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} ↗</a></cite></footer></blockquote>`;
}

/**
 * Extract `<blockquote class="quoteback">` embeds from Markdown-rendered HTML, returning
 * normalized inline HTML plus HTML with the primary (first) quoteback removed for LinkLayout.
 */
export function extractQuotebacksFromRenderedHtml(renderedHtml: string): {
  quotebacks: MicroblogReference[];
  transformedHtml: string;
  htmlWithoutPrimaryQuoteback: string;
} {
  const quotebackRegex =
    /<blockquote\b[^>]*\bclass\s*=\s*(?:"[^"]*\bquoteback\b[^"]*"|'[^']*\bquoteback\b[^']*')[^>]*>[\s\S]*?<\/blockquote>(?:\s*<script\b[^>]*>[\s\S]*?<\/script>)?/gi;

  const quotebacks: MicroblogReference[] = [];
  let transformedHtml = "";
  let htmlWithoutPrimaryQuoteback = "";
  let lastIndex = 0;

  for (const match of renderedHtml.matchAll(quotebackRegex)) {
    const start = match.index ?? 0;
    const rawMatch = match[0];
    const parsed = parseQuotebackBlock(rawMatch);

    const before = renderedHtml.slice(lastIndex, start);
    transformedHtml += before;
    htmlWithoutPrimaryQuoteback += before;

    if (parsed) {
      const replacement = renderInlineQuotebackHtml(parsed);
      transformedHtml += replacement;
      if (quotebacks.length > 0) {
        htmlWithoutPrimaryQuoteback += replacement;
      }
      quotebacks.push(parsed);
    } else {
      transformedHtml += rawMatch;
      htmlWithoutPrimaryQuoteback += rawMatch;
    }

    lastIndex = start + rawMatch.length;
  }

  const tail = renderedHtml.slice(lastIndex);
  transformedHtml += tail;
  htmlWithoutPrimaryQuoteback += tail;

  return {
    quotebacks,
    transformedHtml,
    htmlWithoutPrimaryQuoteback,
  };
}

/** Classify a Micro.blog post into an article, note, photo, or link post. */
export function classifyMicroblogPost(input: {
  hasTitle: boolean;
  tags: readonly string[];
  photoCount: number;
  plainText: string;
  headingCount: number;
  hasReference?: boolean;
}): PostKind {
  const normalizedTags = new Set(input.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean));

  if (normalizedTags.has("article")) {
    return "article";
  }
  if ((normalizedTags.has("photo") || normalizedTags.has("photos")) && input.photoCount > 0) {
    return "photo";
  }
  if ((normalizedTags.has("link") || normalizedTags.has("quote")) && input.hasReference) {
    return "link";
  }
  if (input.photoCount > 0) {
    if (!input.hasTitle) {
      return "photo";
    }
    if (input.headingCount === 0 && countWords(input.plainText) <= 60) {
      return "photo";
    }
  }
  if (input.hasReference && input.headingCount === 0 && countWords(input.plainText) <= 250) {
    return "link";
  }

  return input.hasTitle ? "article" : "note";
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
        const { quotebacks, transformedHtml, htmlWithoutPrimaryQuoteback } =
          extractQuotebacksFromRenderedHtml(rendered.html);
        const sanitizedHtml = sanitizeMicroblogHtml(transformedHtml);
        const paragraphs = extractParagraphs(sanitizedHtml);
        const rawPlainText = paragraphs.join("\n\n");

        const inReplyTo = firstValidUrl(props["in-reply-to"]);
        const bookmarkOf = firstValidUrl(props["bookmark-of"]);
        const fallbackRefUrl = inReplyTo ?? bookmarkOf;
        const primaryReference: MicroblogReference | undefined =
          quotebacks[0] ??
          (fallbackRefUrl
            ? { url: fallbackRefUrl, domain: formatDomain(fallbackRefUrl) }
            : undefined);

        const commentaryHtml = sanitizeMicroblogHtml(htmlWithoutPrimaryQuoteback)
          .replace(/<p\b[^>]*>\s*<\/p>/gi, "")
          .trim();
        const commentaryParagraphs = extractParagraphs(commentaryHtml);
        const commentaryPlainText = commentaryParagraphs.join("\n\n");

        const photos = extractPhotosFromHtml(sanitizedHtml);
        const imageCount = photos.length;
        const headingCount = (sanitizedHtml.match(/<h[1-6]\b/gi) ?? []).length;
        const tags = uniqueTags(props.category);
        const publishDate = new Date(props.published[0]!);

        const rawTitle = nonBlank(props.name?.[0]);
        const rawSummary = nonBlank(props.summary?.[0]);
        const hasTitle = rawTitle !== undefined;
        const kind = classifyMicroblogPost({
          hasTitle,
          tags,
          photoCount: photos.length,
          plainText: primaryReference ? commentaryPlainText : rawPlainText,
          headingCount,
          hasReference: primaryReference !== undefined,
        });
        const captionHtml = kind === "photo" ? stripImagesForCaptionHtml(sanitizedHtml) : undefined;
        const reference = kind === "link" ? primaryReference : undefined;
        const bodyHtml =
          kind === "link" && reference
            ? commentaryPlainText
              ? commentaryHtml
              : undefined
            : undefined;
        const referenceCitation = reference
          ? reference.title || reference.quoteText
            ? `Quoted from ${reference.domain}: ${reference.title ?? reference.quoteText} (${reference.url})`
            : `Linked: ${reference.url}`
          : undefined;
        const plainText =
          kind === "link" && referenceCitation
            ? [commentaryPlainText, referenceCitation].filter(Boolean).join("\n\n")
            : rawPlainText;
        const readMinutes = getReadingTime(
          (reference ? commentaryPlainText : rawPlainText) || referenceCitation || "a",
        );

        const normalizedPlainText = rawPlainText.replace(/\s+/g, " ").trim();
        const seenAlts = new Set<string>();
        const distinctAlts: string[] = [];
        for (const photo of photos) {
          if (photo.alt && photo.alt !== normalizedPlainText && !seenAlts.has(photo.alt)) {
            seenAlts.add(photo.alt);
            distinctAlts.push(photo.alt);
          }
        }
        const altSummary = distinctAlts.join(" · ");
        const photoLabelCap = photos.length === 1 ? "Photo" : `${photos.length} Photos`;

        let title: string;
        let description: string;
        let listExcerpt: string | undefined;

        if (kind === "photo" && hasTitle) {
          title = rawTitle;
          description =
            rawSummary ??
            (rawPlainText
              ? truncateWords(rawPlainText, 180)
              : altSummary
                ? truncateWords(altSummary, 180)
                : `${photoLabelCap} by Vidyut Luther · ${formatDate(publishDate)}`);
          listExcerpt = rawSummary ?? (rawPlainText ? truncateWords(rawPlainText, 180) : undefined);
        } else if (kind === "photo") {
          const firstParagraph = paragraphs[0] ?? "";
          title = firstParagraph
            ? truncateWords(firstParagraph, 110)
            : `${photoLabelCap} · ${formatDate(publishDate)}`;
          description =
            rawSummary ??
            (rawPlainText
              ? truncateWords(rawPlainText, 200)
              : altSummary
                ? truncateWords(altSummary, 200)
                : `${photoLabelCap} by Vidyut Luther · ${formatDate(publishDate)}`);
          listExcerpt =
            rawSummary ??
            (paragraphs.length > 1 ? truncateWords(paragraphs.slice(1).join(" "), 180) : undefined);
        } else if (kind === "link" && reference && hasTitle) {
          title = rawTitle;
          description =
            rawSummary ??
            (commentaryPlainText
              ? truncateWords(commentaryPlainText, 180)
              : reference.quoteText
                ? truncateWords(reference.quoteText, 180)
                : `Link to ${reference.domain} · ${formatDate(publishDate)}`);
          listExcerpt =
            rawSummary ??
            (commentaryPlainText
              ? truncateWords(commentaryPlainText, 180)
              : reference.quoteText
                ? truncateWords(reference.quoteText, 180)
                : undefined);
        } else if (kind === "link" && reference) {
          title = commentaryParagraphs[0]
            ? truncateWords(commentaryParagraphs[0], 110)
            : (reference.title ??
              (reference.quoteText
                ? truncateWords(reference.quoteText, 110)
                : `Link to ${reference.domain} · ${formatDate(publishDate)}`));
          description =
            rawSummary ??
            (commentaryPlainText
              ? truncateWords(commentaryPlainText, 200)
              : reference.quoteText
                ? truncateWords(reference.quoteText, 200)
                : `Link to ${reference.domain} · ${formatDate(publishDate)}`);
          listExcerpt =
            rawSummary ??
            (commentaryParagraphs.length > 1
              ? truncateWords(commentaryParagraphs.slice(1).join(" "), 180)
              : undefined);
        } else if (hasTitle) {
          title = rawTitle;
          description =
            rawSummary ??
            (rawPlainText
              ? truncateWords(rawPlainText, 180)
              : `Published on ${formatDate(publishDate)}`);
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
            (rawPlainText
              ? truncateWords(rawPlainText, 200)
              : `Published on ${formatDate(publishDate)}`);
          listExcerpt =
            rawSummary ??
            (paragraphs.length > 1 ? truncateWords(paragraphs.slice(1).join(" "), 180) : undefined);
        }

        const postData: MicroblogPost = {
          uid,
          kind,
          title,
          hasTitle,
          ...(rawSummary !== undefined ? { summary: rawSummary } : {}),
          description,
          listExcerpt,
          ...(captionHtml !== undefined ? { captionHtml } : {}),
          ...(bodyHtml !== undefined ? { bodyHtml } : {}),
          publishDate,
          tags,
          sourceUrl: props.url[0]!,
          inReplyTo,
          ...(reference !== undefined ? { reference } : {}),
          plainText,
          readMinutes,
          imageCount,
          photos,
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
