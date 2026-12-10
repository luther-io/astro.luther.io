import satori from "satori";
import sharp from "sharp";
import { loadFonts } from "./og-fonts.ts";
import { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "./og-format.ts";

export { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH };

const COLORS = {
  paper: "#ffffff",
  article: "#eef2fc",
  notes: "#e9f1ee",
  book: "#f7f5ef",
  ink: "#20232c",
  accent: "#294bc0",
  muted: "#505763",
  kicker: "#40517c",
  border: "#dce2ec",
  surface: "#f7f8fb",
};

const DEFAULT_FOOTER = "By Vidyut Luther";
const PADDING = 60;

type Tone = "paper" | "article" | "notes" | "book";

interface DecodedPhoto {
  buffer: Buffer;
  width: number;
  height: number;
}

const photoCache = new Map<string, Promise<DecodedPhoto | null>>();

/**
 * A node in the satori element tree.
 *
 * Satori types its first argument as React's `ReactNode`, which resolves to `any` in this
 * project (no React types installed), so this local shape is the real contract.
 */
interface OgNode {
  type: string;
  props: Record<string, unknown>;
}

type SatoriFonts = NonNullable<Parameters<typeof satori>[1]["fonts"]>;

function fontList(fonts: Awaited<ReturnType<typeof loadFonts>>): SatoriFonts {
  return [
    { name: "Source Serif 4", data: fonts.sourceSerifRegular, weight: 400, style: "normal" },
    { name: "Source Serif 4", data: fonts.sourceSerifSemiBold, weight: 600, style: "normal" },
    { name: "Archivo", data: fonts.archivoRegular, weight: 400, style: "normal" },
    { name: "Archivo", data: fonts.archivoSemiBold, weight: 600, style: "normal" },
    { name: "Archivo", data: fonts.archivoExtraBold, weight: 800, style: "normal" },
  ];
}

const toneBackground = (tone: Tone): string =>
  tone === "article"
    ? COLORS.article
    : tone === "notes"
      ? COLORS.notes
      : tone === "book"
        ? COLORS.book
        : COLORS.paper;

function text(content: string, style: Record<string, unknown>): OgNode {
  return { type: "div", props: { style, children: content } };
}

function wordmark(light = false): OgNode {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        alignItems: "baseline",
        fontFamily: "Archivo",
        fontSize: "36px",
        fontWeight: 800,
        letterSpacing: "-0.07em",
        color: light ? "#ffffff" : COLORS.ink,
      },
      children: [
        { type: "span", props: { children: "luther" } },
        {
          type: "span",
          props: {
            style: { color: light ? "#ffffff" : COLORS.accent },
            children: ".",
          },
        },
        { type: "span", props: { children: "io" } },
      ],
    },
  };
}

function headerRow(footerRight: string, light = false): OgNode {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "24px",
      },
      children: [
        wordmark(light),
        text(footerRight, {
          fontFamily: "Archivo",
          fontSize: "18px",
          fontWeight: 400,
          color: light ? "rgba(255,255,255,0.85)" : COLORS.muted,
          textAlign: "right",
        }),
      ],
    },
  };
}

function kicker(content: string, light = false): OgNode {
  return text(content, {
    fontFamily: "Archivo",
    fontSize: "20px",
    fontWeight: 600,
    letterSpacing: "0.02em",
    color: light ? "rgba(255,255,255,0.92)" : COLORS.kicker,
    marginBottom: "14px",
  });
}

/** Title size shrinks with length so a 120-character title still fits the frame. */
function titleSize(title: string, preferred: number): number {
  if (title.length <= 48) return preferred;
  if (title.length <= 90) return Math.min(preferred, 62);
  return Math.min(preferred, 48);
}

function title(content: string, preferred = 78, light = false): OgNode {
  return text(content, {
    fontFamily: "Source Serif 4",
    fontSize: `${titleSize(content, preferred)}px`,
    fontWeight: 400,
    letterSpacing: "-0.045em",
    lineHeight: 0.98,
    color: light ? "#ffffff" : COLORS.ink,
    maxWidth: "1060px",
    maxHeight: "300px",
    overflow: "hidden",
    textShadow: light ? "0 2px 14px rgba(0,0,0,0.45)" : undefined,
  });
}

function description(content: string, light = false): OgNode {
  return text(content, {
    fontFamily: "Archivo",
    fontSize: "24px",
    fontWeight: 400,
    lineHeight: 1.45,
    color: light ? "rgba(255,255,255,0.92)" : COLORS.muted,
    marginTop: "18px",
    maxWidth: "920px",
    maxHeight: "74px",
    overflow: "hidden",
    textShadow: light ? "0 2px 14px rgba(0,0,0,0.45)" : undefined,
  });
}

function column(children: OgNode[], style: Record<string, unknown> = {}): OgNode {
  return {
    type: "div",
    props: {
      style: { display: "flex", flexDirection: "column", ...style },
      children,
    },
  };
}

/**
 * The shared text card: page-sized frame, wordmark row, the caller's body.
 *
 * Every OG card in the site goes through here, so the frame, the canvas size, the font
 * set and the PNG encode are decided once.
 */
async function renderCard(
  body: OgNode[],
  footerRight: string,
  tone: Tone = "paper",
): Promise<Uint8Array<ArrayBuffer>> {
  const fonts = await loadFonts();

  const svg = await satori(
    {
      type: "div",
      props: {
        style: {
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          boxSizing: "border-box",
          width: "100%",
          height: "100%",
          padding: `${PADDING}px`,
          backgroundColor: toneBackground(tone),
          fontFamily: "Archivo",
        },
        children: [headerRow(footerRight), ...body],
      },
    },
    {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      fonts: fontList(fonts),
    },
  );

  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

export interface OgImageOptions {
  title: string;
  description?: string;
  category: string;
  /** Title font size in px; long titles shrink below it. */
  titleSize?: number;
  footerRight?: string;
  /** Big number in the top-right corner, e.g. how many articles exist. */
  count?: {
    value: number;
    label: string;
  };
  /** Card ground: section pages use the book tone, article pages the article tone. */
  tone?: Tone;
}

/**
 * Compact page card — kicker, title, optional description.
 *
 * Titles and descriptions longer than the frame are clipped with no ellipsis, and the
 * bundled fonts are latin-subset only: non-latin text renders as blank glyphs rather
 * than throwing.
 */
export async function generateOgImage(options: OgImageOptions): Promise<Uint8Array<ArrayBuffer>> {
  const {
    title: heading,
    description: summary,
    category,
    titleSize: preferred = 78,
    footerRight = DEFAULT_FOOTER,
    count,
    tone = "paper",
  } = options;

  const tally = count
    ? [
        column(
          [
            text(String(count.value), {
              fontFamily: "Source Serif 4",
              fontSize: "150px",
              fontWeight: 400,
              letterSpacing: "-0.04em",
              lineHeight: 1,
              color: COLORS.accent,
            }),
            text(count.label, {
              fontFamily: "Archivo",
              fontSize: "18px",
              fontWeight: 600,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: COLORS.muted,
              marginTop: "10px",
            }),
          ],
          { alignItems: "flex-end", flexShrink: 0 },
        ),
      ]
    : [];

  return renderCard(
    [
      {
        type: "div",
        props: {
          style: {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: "48px",
          },
          children: [
            column(
              [
                kicker(category),
                title(heading, preferred),
                ...(summary && summary.trim() !== heading.trim() ? [description(summary)] : []),
              ],
              { flex: 1, minWidth: 0 },
            ),
            ...tally,
          ],
        },
      },
    ],
    footerRight,
    tone,
  );
}

export interface ProfileOgOptions {
  name: string;
  category: string;
  tagline: string;
}

/** Homepage/default OG card: site name and description, text only. */
export async function generateProfileOgImage(
  options: ProfileOgOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const { name, category, tagline } = options;

  return renderCard(
    [column([kicker(category), title(name, 96), description(tagline)])],
    "Website Homepage",
  );
}

async function loadDecodedPhoto(url: string): Promise<DecodedPhoto | null> {
  try {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
        const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";

        if (!response.ok) {
          const status = response.status;
          await response.body?.cancel();
          if (attempt === 1 && (status === 429 || status >= 500)) {
            await new Promise((resolve) => setTimeout(resolve, 500));
            continue;
          }
          console.error(`OG photo fetch failed (${status}) for ${url}`);
          return null;
        }

        if (!contentType.startsWith("image/")) {
          await response.body?.cancel();
          console.error(
            `OG photo fetch returned non-image content-type "${contentType}" for ${url}`,
          );
          return null;
        }

        const rawBuffer = Buffer.from(await response.arrayBuffer());
        const { data, info } = await sharp(rawBuffer)
          .rotate()
          .toBuffer({ resolveWithObject: true });
        if (!info.width || !info.height) {
          console.error(`OG photo decode returned invalid dimensions for ${url}`);
          return null;
        }

        return { buffer: data, width: info.width, height: info.height };
      } catch (error) {
        if (attempt === 1) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
        console.error(`OG photo fetch/decode failed for ${url}:`, error);
        return null;
      }
    }
  } catch (error) {
    console.error(`OG photo loader failed for ${url}:`, error);
  }
  return null;
}

function fetchDecodedPhoto(url: string): Promise<DecodedPhoto | null> {
  const cached = photoCache.get(url);
  if (cached) return cached;

  const pending = loadDecodedPhoto(url);
  photoCache.set(url, pending);
  return pending;
}

/** Keep the lightest part of the wash dark enough for small text on bright covers. */
function coverGradient(): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_IMAGE_WIDTH}" height="${OG_IMAGE_HEIGHT}">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#000" stop-opacity="0.69"/>
          <stop offset="0.44" stop-color="#000" stop-opacity="0.60"/>
          <stop offset="1" stop-color="#000" stop-opacity="0.87"/>
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
    </svg>`,
  );
}

export interface PhotoOgImageOptions {
  title: string;
  description?: string | undefined;
  category: string;
  photos: string[];
  footerRight?: string | undefined;
}

/**
 * Photo card: the cover fills the frame under a dark wash, with the title and the
 * photo/date line over it. Falls back to the text card when the cover can't be loaded.
 */
export async function generatePhotoOgImage(
  options: PhotoOgImageOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const {
    title: heading,
    description: summary,
    category,
    photos,
    footerRight = DEFAULT_FOOTER,
  } = options;

  const cover = photos.length ? await fetchDecodedPhoto(photos[0]!) : null;

  if (!cover) {
    console.error("OG photo card fell back to text card: no cover could be decoded.");
    return generateOgImage({
      title: heading,
      ...(summary !== undefined ? { description: summary } : {}),
      category,
      titleSize: 62,
      footerRight,
      tone: "paper",
    });
  }

  const base = await sharp(cover.buffer)
    .resize(OG_IMAGE_WIDTH, OG_IMAGE_HEIGHT, { fit: "cover", position: "attention" })
    .composite([{ input: coverGradient() }])
    .png()
    .toBuffer();

  const fonts = await loadFonts();
  const textSvg = await satori(
    {
      type: "div",
      props: {
        style: {
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          boxSizing: "border-box",
          width: "100%",
          height: "100%",
          padding: `${PADDING}px`,
          fontFamily: "Archivo",
          color: "#ffffff",
        },
        children: [
          headerRow(footerRight, true),
          column([
            kicker(category, true),
            title(heading, 82, true),
            ...(summary ? [description(summary, true)] : []),
          ]),
        ],
      },
    },
    {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      fonts: fontList(fonts),
    },
  );

  const textLayer = await sharp(Buffer.from(textSvg)).png().toBuffer();
  return new Uint8Array(
    await sharp(base)
      .composite([{ input: textLayer }])
      .png()
      .toBuffer(),
  );
}

export interface LinkOgImageOptions {
  title: string;
  description?: string | undefined;
  category: string;
  sourceDomain: string;
  sourceAuthor?: string | undefined;
  sourceQuote?: string | undefined;
  footerRight?: string | undefined;
  /** Bookmarks name the source; replies name what they answer. */
  kind?: "bookmark" | "reply";
}

/** Text card for link posts: bookmark (source domain) and reply (target context). */
export async function generateLinkOgImage(
  options: LinkOgImageOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const {
    description: summary,
    category,
    sourceDomain,
    sourceAuthor,
    sourceQuote,
    footerRight = DEFAULT_FOOTER,
    kind = "bookmark",
  } = options;

  const sourceLabel = sourceAuthor ? `${sourceAuthor} · ${sourceDomain}` : sourceDomain;
  const heading = kind === "bookmark" ? sourceDomain : `Regarding ${sourceDomain}`;
  const visibleSummary = summary && summary.trim() !== heading.trim() ? summary.trim() : undefined;

  return renderCard(
    [
      column([
        kicker(category),
        title(heading, 76),
        ...(visibleSummary ? [description(visibleSummary)] : []),
        ...(sourceQuote
          ? [
              {
                type: "div",
                props: {
                  style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                    marginTop: "22px",
                    padding: "16px 22px",
                    backgroundColor: COLORS.surface,
                    border: `1px solid ${COLORS.border}`,
                    borderLeft: `3px solid ${COLORS.accent}`,
                    maxWidth: "980px",
                  },
                  children: [
                    text(sourceLabel, {
                      fontFamily: "Archivo",
                      fontSize: "13px",
                      fontWeight: 600,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      color: COLORS.accent,
                    }),
                    text(sourceQuote, {
                      fontFamily: "Source Serif 4",
                      fontSize: "21px",
                      fontWeight: 400,
                      lineHeight: 1.35,
                      color: COLORS.ink,
                      maxHeight: "58px",
                      overflow: "hidden",
                    }),
                  ],
                },
              },
            ]
          : []),
      ]),
    ],
    footerRight,
    kind === "bookmark" ? "notes" : "paper",
  );
}

const pngResponse = (png: Uint8Array<ArrayBuffer>): Response =>
  new Response(png, { headers: { "Content-Type": OG_IMAGE_CONTENT_TYPE } });

/**
 * A page card as an HTTP response — the only place the PNG wire format lives, so
 * `og.png.ts` endpoints carry card data and nothing else.
 */
export async function ogImageResponse(options: OgImageOptions): Promise<Response> {
  return pngResponse(await generateOgImage(options));
}

/** The profile card as an HTTP response. See `ogImageResponse`. */
export async function profileOgImageResponse(options: ProfileOgOptions): Promise<Response> {
  return pngResponse(await generateProfileOgImage(options));
}

/** The cover photo card as an HTTP response. See `ogImageResponse`. */
export async function photoOgImageResponse(options: PhotoOgImageOptions): Promise<Response> {
  return pngResponse(await generatePhotoOgImage(options));
}

/** The bookmark/reply text card as an HTTP response. See `ogImageResponse`. */
export async function linkOgImageResponse(options: LinkOgImageOptions): Promise<Response> {
  return pngResponse(await generateLinkOgImage(options));
}
