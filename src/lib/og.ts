import satori from "satori";
import sharp from "sharp";
import type { OverlayOptions } from "sharp";
import { loadFonts } from "./og-fonts";
import { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "./og-format";

export { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH };

const COLORS = {
  bg: "#f3f2f2",
  surface: "#eae9e9",
  border: "#d7d3d3",
  ink: "#201e1d",
  accent: "#ec3013",
  accent700: "#ae1800",
  divider: "rgba(32,30,29,0.4)",
  muted: "rgba(32,30,29,0.55)",
};

const DEFAULT_ATTRIBUTION = "By Vidyut Luther";
const PHOTO_PANEL_LEFT = 640;
const PHOTO_PANEL_WIDTH = OG_IMAGE_WIDTH - PHOTO_PANEL_LEFT;
const PHOTO_GUTTER = 4;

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
    { name: "Archivo", data: fonts.archivoRegular, weight: 400, style: "normal" },
    { name: "Archivo", data: fonts.archivoSemiBold, weight: 600, style: "normal" },
    { name: "Archivo", data: fonts.archivoExtraBold, weight: 800, style: "normal" },
  ];
}

function accentBar(): OgNode {
  return {
    type: "div",
    props: {
      style: {
        width: "56px",
        height: "3px",
        backgroundColor: COLORS.accent,
        marginBottom: "24px",
      },
    },
  };
}

function kicker(text: string): OgNode {
  return {
    type: "div",
    props: {
      style: {
        fontSize: "18px",
        fontWeight: 800,
        letterSpacing: "0.14em",
        textTransform: "uppercase",
        color: COLORS.accent700,
        marginBottom: "18px",
      },
      children: text,
    },
  };
}

function footerRow(left: string, right: string): OgNode {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        borderTop: `2px solid ${COLORS.divider}`,
        paddingTop: "22px",
        marginTop: "40px",
        fontSize: "20px",
        fontWeight: 600,
        letterSpacing: "0.12em",
        textTransform: "uppercase",
        color: COLORS.ink,
      },
      children: [
        { type: "div", props: { children: left } },
        {
          type: "div",
          props: {
            style: { color: COLORS.muted, fontWeight: 400 },
            children: right,
          },
        },
      ],
    },
  };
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
 * The shared card: page-sized frame, the caller's body, then the luther.io footer.
 *
 * Every OG card in the site goes through here, so the frame, the canvas size, the font
 * set and the PNG encode are decided once.
 */
async function renderCard(body: OgNode[], footerRight: string): Promise<Uint8Array<ArrayBuffer>> {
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
          padding: "64px",
          backgroundColor: COLORS.bg,
          fontFamily: "Archivo",
        },
        children: [...body, footerRow("luther.io", footerRight)],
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
  /**
   * Title font size in px. Also scales the title's clamp height (`titleSize * 3.3`), so
   * lowering it both shrinks the text and reduces how many lines survive.
   */
  titleSize?: number;
  footerRight?: string;
  /** Big number in the top-right corner, e.g. how many articles exist. */
  count?: {
    value: number;
    label: string;
  };
}

/**
 * Compact page card — kicker, title, optional description, attribution footer.
 *
 * Titles and descriptions longer than the frame are clipped with no ellipsis, and the
 * bundled fonts are latin-subset only: non-latin text renders as blank glyphs rather
 * than throwing.
 */
export async function generateOgImage(options: OgImageOptions): Promise<Uint8Array<ArrayBuffer>> {
  const {
    title,
    description,
    category,
    titleSize = 64,
    footerRight = DEFAULT_ATTRIBUTION,
    count,
  } = options;

  const heading = column(
    [
      accentBar(),
      kicker(category),
      {
        type: "div",
        props: {
          style: {
            fontSize: `${titleSize}px`,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            lineHeight: 1.08,
            color: COLORS.ink,
            maxWidth: "980px",
            maxHeight: `${Math.round(titleSize * 3.3)}px`,
            overflow: "hidden",
          },
          children: title,
        },
      },
      ...(description
        ? [
            {
              type: "div",
              props: {
                style: {
                  fontSize: "24px",
                  fontWeight: 400,
                  lineHeight: 1.5,
                  color: COLORS.muted,
                  marginTop: "20px",
                  maxWidth: "860px",
                  maxHeight: "74px",
                  overflow: "hidden",
                },
                children: description,
              },
            },
          ]
        : []),
    ],
    { flex: 1, minWidth: 0 },
  );

  const tally = count
    ? [
        column(
          [
            {
              type: "div",
              props: {
                style: {
                  fontSize: "180px",
                  fontWeight: 800,
                  letterSpacing: "-0.03em",
                  lineHeight: 1,
                  color: COLORS.accent,
                },
                children: String(count.value),
              },
            },
            {
              type: "div",
              props: {
                style: {
                  fontSize: "18px",
                  fontWeight: 800,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: COLORS.muted,
                  marginTop: "14px",
                },
                children: count.label,
              },
            },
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
          children: [heading, ...tally],
        },
      },
    ],
    footerRight,
  );
}

export interface ProfileOgOptions {
  name: string;
  category: string;
  tagline: string;
}

/** Homepage/default OG card: name + blurb + "Website Homepage" label, text only. */
export async function generateProfileOgImage(
  options: ProfileOgOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const { name, category, tagline } = options;

  return renderCard(
    [
      column([
        accentBar(),
        kicker(category),
        {
          type: "div",
          props: {
            style: {
              fontSize: "88px",
              fontWeight: 800,
              letterSpacing: "-0.03em",
              lineHeight: 1.05,
              color: COLORS.ink,
            },
            children: name,
          },
        },
        {
          type: "div",
          props: {
            style: {
              fontSize: "26px",
              fontWeight: 400,
              lineHeight: 1.5,
              color: COLORS.muted,
              marginTop: "24px",
              maxWidth: "900px",
            },
            children: tagline,
          },
        },
      ]),
    ],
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

async function coverTile(
  photo: DecodedPhoto,
  width: number,
  height: number,
  left: number,
  top: number,
): Promise<OverlayOptions> {
  const input = await sharp(photo.buffer)
    .resize(width, height, { fit: "cover", position: "attention" })
    .png()
    .toBuffer();
  return { input, left, top };
}

async function mattedTile(
  photo: DecodedPhoto,
  boxLeft: number,
  boxTop: number,
  boxWidth: number,
  boxHeight: number,
): Promise<OverlayOptions> {
  const { data, info } = await sharp(photo.buffer)
    .resize(boxWidth - 2, boxHeight - 2, { fit: "inside" })
    .extend({
      top: 1,
      bottom: 1,
      left: 1,
      right: 1,
      background: COLORS.border,
    })
    .png()
    .toBuffer({ resolveWithObject: true });

  const left = Math.max(
    PHOTO_PANEL_LEFT,
    Math.min(OG_IMAGE_WIDTH - info.width, boxLeft + Math.floor((boxWidth - info.width) / 2)),
  );
  const top = Math.max(
    0,
    Math.min(OG_IMAGE_HEIGHT - info.height, boxTop + Math.floor((boxHeight - info.height) / 2)),
  );
  return { input: data, left, top };
}

async function buildPhotoComposites(photos: DecodedPhoto[]): Promise<OverlayOptions[]> {
  if (photos.length === 1) {
    const p0 = photos[0]!;
    const ratio = p0.width / p0.height;
    if (ratio >= 0.65 && ratio <= 2.2) {
      return [await coverTile(p0, PHOTO_PANEL_WIDTH, OG_IMAGE_HEIGHT, PHOTO_PANEL_LEFT, 0)];
    }
    return [await mattedTile(p0, 668, 28, 504, 574)];
  }

  if (photos.length === 2) {
    const p0 = photos[0]!;
    const p1 = photos[1]!;
    if (p0.width > p0.height && p1.width > p1.height) {
      const halfHeight = Math.floor((OG_IMAGE_HEIGHT - PHOTO_GUTTER) / 2);
      const bottomTop = halfHeight + PHOTO_GUTTER;
      return Promise.all([
        coverTile(p0, PHOTO_PANEL_WIDTH, halfHeight, PHOTO_PANEL_LEFT, 0),
        coverTile(p1, PHOTO_PANEL_WIDTH, halfHeight, PHOTO_PANEL_LEFT, bottomTop),
      ]);
    }
    const halfWidth = Math.floor((PHOTO_PANEL_WIDTH - PHOTO_GUTTER) / 2);
    const rightLeft = PHOTO_PANEL_LEFT + halfWidth + PHOTO_GUTTER;
    return Promise.all([
      coverTile(p0, halfWidth, OG_IMAGE_HEIGHT, PHOTO_PANEL_LEFT, 0),
      coverTile(p1, halfWidth, OG_IMAGE_HEIGHT, rightLeft, 0),
    ]);
  }

  const firstThree = photos.slice(0, 3);
  const allTallPortrait = firstThree.every((photo) => photo.height > photo.width * 1.3);
  if (allTallPortrait) {
    return Promise.all([
      mattedTile(firstThree[0]!, 660, 28, 165, 574),
      mattedTile(firstThree[1]!, 837, 28, 165, 574),
      mattedTile(firstThree[2]!, 1014, 28, 165, 574),
    ]);
  }

  const primaryWidth = 320;
  const secondaryLeft = PHOTO_PANEL_LEFT + primaryWidth + PHOTO_GUTTER;
  const secondaryWidth = OG_IMAGE_WIDTH - secondaryLeft;
  const halfHeight = Math.floor((OG_IMAGE_HEIGHT - PHOTO_GUTTER) / 2);
  const bottomTop = halfHeight + PHOTO_GUTTER;

  return Promise.all([
    coverTile(firstThree[0]!, primaryWidth, OG_IMAGE_HEIGHT, PHOTO_PANEL_LEFT, 0),
    coverTile(firstThree[1]!, secondaryWidth, halfHeight, secondaryLeft, 0),
    coverTile(firstThree[2]!, secondaryWidth, halfHeight, secondaryLeft, bottomTop),
  ]);
}

export interface PhotoOgImageOptions {
  title: string;
  description?: string | undefined;
  category: string;
  photos: string[];
  footerRight?: string | undefined;
}

/** Split Modernist photo card — left editorial card, right full-color sharp collage. */
export async function generatePhotoOgImage(
  options: PhotoOgImageOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const { title, description, category, photos, footerRight = DEFAULT_ATTRIBUTION } = options;

  const fetched = await Promise.all(photos.slice(0, 3).map(fetchDecodedPhoto));
  const decoded = fetched.filter((photo): photo is DecodedPhoto => photo !== null);

  if (decoded.length === 0) {
    console.error("OG photo card fell back to text card: no photos could be decoded.");
    return generateOgImage({
      title,
      ...(description !== undefined ? { description } : {}),
      category,
      titleSize: 56,
      footerRight,
    });
  }

  const fonts = await loadFonts();
  const titleMetrics =
    title.length <= 36
      ? { fontSize: 48, lineHeight: 1.08, maxHeight: 220 }
      : title.length <= 75
        ? { fontSize: 38, lineHeight: 1.12, maxHeight: 215 }
        : { fontSize: 32, lineHeight: 1.16, maxHeight: 225 };

  const visibleDescription =
    description && description.trim() !== title.trim() ? description.trim() : undefined;

  const svg = await satori(
    {
      type: "div",
      props: {
        style: {
          display: "flex",
          flexDirection: "row",
          width: "100%",
          height: "100%",
          fontFamily: "Archivo",
        },
        children: [
          {
            type: "div",
            props: {
              style: {
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxSizing: "border-box",
                width: `${PHOTO_PANEL_LEFT}px`,
                height: "100%",
                padding: "56px",
                backgroundColor: COLORS.bg,
                borderRight: `1px solid ${COLORS.border}`,
              },
              children: [
                column([
                  accentBar(),
                  kicker(category),
                  {
                    type: "div",
                    props: {
                      style: {
                        fontSize: `${titleMetrics.fontSize}px`,
                        fontWeight: 800,
                        letterSpacing: "-0.03em",
                        lineHeight: titleMetrics.lineHeight,
                        color: COLORS.ink,
                        maxHeight: `${titleMetrics.maxHeight}px`,
                        overflow: "hidden",
                      },
                      children: title,
                    },
                  },
                  ...(visibleDescription
                    ? [
                        {
                          type: "div",
                          props: {
                            style: {
                              fontSize: "20px",
                              fontWeight: 400,
                              lineHeight: 1.45,
                              color: COLORS.muted,
                              marginTop: "18px",
                              maxHeight: "90px",
                              overflow: "hidden",
                            },
                            children: visibleDescription,
                          },
                        },
                      ]
                    : []),
                ]),
                {
                  type: "div",
                  props: {
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderTop: `2px solid ${COLORS.divider}`,
                      paddingTop: "18px",
                      fontSize: "17px",
                      fontWeight: 600,
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      color: COLORS.ink,
                    },
                    children: [
                      { type: "div", props: { children: "luther.io" } },
                      {
                        type: "div",
                        props: {
                          style: { color: COLORS.muted, fontWeight: 400 },
                          children: footerRight,
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: {
                width: `${PHOTO_PANEL_WIDTH}px`,
                height: "100%",
                backgroundColor: COLORS.surface,
              },
            },
          },
        ],
      },
    },
    {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      fonts: fontList(fonts),
    },
  );

  const composites = await buildPhotoComposites(decoded);
  return new Uint8Array(await sharp(Buffer.from(svg)).composite(composites).png().toBuffer());
}

export interface LinkOgImageOptions {
  title: string;
  description?: string | undefined;
  category: string;
  sourceDomain: string;
  sourceAuthor?: string | undefined;
  sourceQuote?: string | undefined;
  footerRight?: string | undefined;
}

/** Editorial link/quote card with a compact Swiss reference callout box. */
export async function generateLinkOgImage(
  options: LinkOgImageOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const {
    title,
    description,
    category,
    sourceDomain,
    sourceAuthor,
    sourceQuote,
    footerRight = DEFAULT_ATTRIBUTION,
  } = options;

  const sourceLabel = sourceAuthor ? `${sourceAuthor} · ${sourceDomain}` : sourceDomain;
  const visibleDescription =
    description && description.trim() !== title.trim() ? description.trim() : undefined;

  return renderCard(
    [
      column([
        accentBar(),
        kicker(category),
        {
          type: "div",
          props: {
            style: {
              fontSize: "52px",
              fontWeight: 800,
              letterSpacing: "-0.03em",
              lineHeight: 1.08,
              color: COLORS.ink,
              maxWidth: "980px",
              maxHeight: "116px",
              overflow: "hidden",
            },
            children: title,
          },
        },
        ...(visibleDescription
          ? [
              {
                type: "div",
                props: {
                  style: {
                    fontSize: "22px",
                    fontWeight: 400,
                    lineHeight: 1.45,
                    color: COLORS.muted,
                    marginTop: "14px",
                    maxWidth: "920px",
                    maxHeight: "64px",
                    overflow: "hidden",
                  },
                  children: visibleDescription,
                },
              },
            ]
          : []),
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
                    borderLeft: `4px solid ${COLORS.accent}`,
                    maxWidth: "980px",
                  },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: {
                          fontSize: "13px",
                          fontWeight: 800,
                          letterSpacing: "0.14em",
                          textTransform: "uppercase",
                          color: COLORS.accent700,
                        },
                        children: sourceLabel,
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: {
                          fontSize: "21px",
                          fontWeight: 600,
                          lineHeight: 1.35,
                          color: COLORS.ink,
                          maxHeight: "58px",
                          overflow: "hidden",
                        },
                        children: sourceQuote,
                      },
                    },
                  ],
                },
              },
            ]
          : []),
      ]),
    ],
    footerRight,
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

/** A split Modernist photo card as an HTTP response. See `ogImageResponse`. */
export async function photoOgImageResponse(options: PhotoOgImageOptions): Promise<Response> {
  return pngResponse(await generatePhotoOgImage(options));
}

/** An editorial link/quote card as an HTTP response. See `ogImageResponse`. */
export async function linkOgImageResponse(options: LinkOgImageOptions): Promise<Response> {
  return pngResponse(await generateLinkOgImage(options));
}
