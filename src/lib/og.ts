import satori from "satori";
import sharp from "sharp";
import { loadFonts } from "./og-fonts";

const COLORS = {
  bg: "#f3f2f2",
  ink: "#201e1d",
  accent: "#ec3013",
  accent700: "#ae1800",
  divider: "rgba(32,30,29,0.4)",
  muted: "rgba(32,30,29,0.55)",
};

export interface OgImageOptions {
  title: string;
  description?: string;
  category: string;
}

async function fontList(
  fonts: Awaited<ReturnType<typeof loadFonts>>,
): Promise<NonNullable<Parameters<typeof satori>[1]["fonts"]>> {
  return [
    { name: "Archivo", data: fonts.archivoRegular, weight: 400, style: "normal" },
    { name: "Archivo", data: fonts.archivoSemiBold, weight: 600, style: "normal" },
    { name: "Archivo", data: fonts.archivoExtraBold, weight: 800, style: "normal" },
  ];
}

function footerRow(left: string, right: string) {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        borderTop: "2px solid rgba(32,30,29,0.4)",
        paddingTop: "24px",
        fontSize: "20px",
        fontWeight: 600,
        letterSpacing: "0.12em",
        textTransform: "uppercase" as const,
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

function kicker(text: string) {
  return {
    type: "div",
    props: {
      style: {
        fontSize: "16px",
        fontWeight: 800,
        letterSpacing: "0.14em",
        textTransform: "uppercase" as const,
        color: COLORS.accent700,
        marginBottom: "28px",
      },
      children: text,
    },
  };
}

export async function generateOgImage(options: OgImageOptions): Promise<Buffer> {
  const { title, description, category } = options;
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
        children: [
          {
            type: "div",
            props: {
              style: { display: "flex", flexDirection: "column" },
              children: [
                kicker(category),
                {
                  type: "div",
                  props: {
                    style: {
                      fontSize: "56px",
                      fontWeight: 800,
                      letterSpacing: "-0.03em",
                      lineHeight: 1.05,
                      color: COLORS.ink,
                      maxWidth: "1000px",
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
                            marginTop: "28px",
                            maxWidth: "900px",
                          },
                          children: description,
                        },
                      },
                    ]
                  : []),
              ],
            },
          },
          footerRow("luther.io", "Vid Luther"),
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      fonts: await fontList(fonts),
    },
  );

  return await sharp(Buffer.from(svg)).png().toBuffer();
}

export interface ProfileOgOptions {
  name: string;
  category: string;
  tagline: string;
}

/** Homepage/default OG card: brand-styled 1200x630, text only. */
export async function generateProfileOgImage(options: ProfileOgOptions): Promise<Buffer> {
  const { name, category, tagline } = options;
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
        children: [
          {
            type: "div",
            props: {
              style: { display: "flex", flexDirection: "column" },
              children: [
                kicker(category),
                {
                  type: "div",
                  props: {
                    style: {
                      fontSize: "88px",
                      fontWeight: 800,
                      letterSpacing: "-0.03em",
                      lineHeight: 1.02,
                      color: COLORS.ink,
                    },
                    children: name,
                  },
                },
                {
                  type: "div",
                  props: {
                    style: {
                      fontSize: "28px",
                      fontWeight: 400,
                      lineHeight: 1.5,
                      color: COLORS.muted,
                      marginTop: "28px",
                      maxWidth: "850px",
                    },
                    children: tagline,
                  },
                },
              ],
            },
          },
          footerRow("luther.io", "@vidluther"),
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      fonts: await fontList(fonts),
    },
  );

  return await sharp(Buffer.from(svg)).png().toBuffer();
}
