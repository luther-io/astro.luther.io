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
  titleSize?: number;
  footerRight?: string;
  count?: {
    value: string;
    label: string;
  };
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

function accentBar() {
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

function kicker(text: string) {
  return {
    type: "div",
    props: {
      style: {
        fontSize: "18px",
        fontWeight: 800,
        letterSpacing: "0.14em",
        textTransform: "uppercase" as const,
        color: COLORS.accent700,
        marginBottom: "18px",
      },
      children: text,
    },
  };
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
        paddingTop: "22px",
        marginTop: "40px",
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

/** Compact page card — kicker, title, optional description, attribution footer. */
export async function generateOgImage(options: OgImageOptions): Promise<Uint8Array<ArrayBuffer>> {
  const {
    title,
    description,
    category,
    titleSize = 64,
    footerRight = "By Vidyut Luther",
    count,
  } = options;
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
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                gap: "48px",
              },
              children: [
                {
                  type: "div",
                  props: {
                    style: { display: "flex", flexDirection: "column" },
                    children: [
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
                  },
                },
                ...(count
                  ? [
                      {
                        type: "div",
                        props: {
                          style: {
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "flex-end",
                            flexShrink: 0,
                          },
                          children: [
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
                                children: count.value,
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
                        },
                      },
                    ]
                  : []),
              ],
            },
          },
          footerRow("luther.io", footerRight),
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      fonts: await fontList(fonts),
    },
  );

  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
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
              ],
            },
          },
          footerRow("luther.io", "Website Homepage"),
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      fonts: await fontList(fonts),
    },
  );

  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}
