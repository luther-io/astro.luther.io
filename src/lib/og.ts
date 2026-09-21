import satori from "satori";
import sharp from "sharp";
import { loadFonts } from "./og-fonts";
import { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from "./og-format";

export { OG_IMAGE_CONTENT_TYPE, OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH };

const COLORS = {
  bg: "#f3f2f2",
  ink: "#201e1d",
  accent: "#ec3013",
  accent700: "#ae1800",
  divider: "rgba(32,30,29,0.4)",
  muted: "rgba(32,30,29,0.55)",
};

const DEFAULT_ATTRIBUTION = "By Vidyut Luther";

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

  const heading = column([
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
  ]);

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
