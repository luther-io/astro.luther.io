import satori from "satori";
import sharp from "sharp";
import { loadFonts } from "./og-fonts";

export interface OgImageOptions {
  title: string;
  description?: string;
  category: string;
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
          padding: "60px",
          backgroundColor: "#ffffff",
          fontFamily: "Source Serif 4",
        },
        children: [
          // Top section: category + title + description
          {
            type: "div",
            props: {
              style: { display: "flex", flexDirection: "column" },
              children: [
                // Category label
                {
                  type: "div",
                  props: {
                    style: {
                      fontSize: "16px",
                      fontFamily: "JetBrains Mono",
                      fontWeight: 700,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase" as const,
                      color: "#c44d2b",
                      marginBottom: "24px",
                    },
                    children: category,
                  },
                },
                // Title
                {
                  type: "div",
                  props: {
                    style: {
                      fontSize: "48px",
                      fontWeight: 700,
                      color: "#1a1a1a",
                      lineHeight: 1.2,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    },
                    children: title,
                  },
                },
                // Description
                ...(description
                  ? [
                      {
                        type: "div",
                        props: {
                          style: {
                            fontSize: "24px",
                            fontWeight: 400,
                            color: "#6b6b6b",
                            lineHeight: 1.5,
                            marginTop: "20px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          },
                          children: description,
                        },
                      },
                    ]
                  : []),
              ],
            },
          },
          // Bottom section: separator + footer
          {
            type: "div",
            props: {
              style: { display: "flex", flexDirection: "column" },
              children: [
                // Separator
                {
                  type: "div",
                  props: {
                    style: {
                      width: "60px",
                      height: "2px",
                      backgroundColor: "#e0dcd5",
                      marginBottom: "20px",
                    },
                  },
                },
                // Footer row
                {
                  type: "div",
                  props: {
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: "20px",
                      fontFamily: "JetBrains Mono",
                      fontWeight: 400,
                      color: "#6b6b6b",
                    },
                    children: [
                      { type: "div", props: { children: "luther.io" } },
                      { type: "div", props: { children: "Vid Luther" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "JetBrains Mono", data: fonts.jetbrainsMonoRegular, weight: 400, style: "normal" },
        { name: "JetBrains Mono", data: fonts.jetbrainsMonoBold, weight: 700, style: "normal" },
        { name: "Source Serif 4", data: fonts.sourceSerifRegular, weight: 400, style: "normal" },
        { name: "Source Serif 4", data: fonts.sourceSerifBold, weight: 700, style: "normal" },
      ],
    },
  );

  return await sharp(Buffer.from(svg)).png().toBuffer();
}

export interface ProfileOgOptions {
  name: string;
  category: string;
  tagline: string;
  avatarDataUri: string;
}

/** Homepage/default OG card: brand-styled 1200x630 with a bounded photo + name + tagline. */
export async function generateProfileOgImage(options: ProfileOgOptions): Promise<Buffer> {
  const { name, category, tagline, avatarDataUri } = options;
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
          padding: "60px",
          backgroundColor: "#ffffff",
          fontFamily: "Source Serif 4",
        },
        children: [
          // Top: text column (left) + photo (right)
          {
            type: "div",
            props: {
              style: {
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                width: "100%",
              },
              children: [
                {
                  type: "div",
                  props: {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      width: "664px",
                      marginRight: "48px",
                    },
                    children: [
                      {
                        type: "div",
                        props: {
                          style: {
                            fontSize: "18px",
                            fontFamily: "JetBrains Mono",
                            fontWeight: 700,
                            letterSpacing: "0.12em",
                            textTransform: "uppercase" as const,
                            color: "#c44d2b",
                            marginBottom: "20px",
                          },
                          children: category,
                        },
                      },
                      {
                        type: "div",
                        props: {
                          style: {
                            fontSize: "76px",
                            fontWeight: 700,
                            color: "#1a1a1a",
                            lineHeight: 1.1,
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
                            color: "#6b6b6b",
                            lineHeight: 1.5,
                            marginTop: "24px",
                          },
                          children: tagline,
                        },
                      },
                    ],
                  },
                },
                {
                  type: "img",
                  props: {
                    src: avatarDataUri,
                    width: 360,
                    height: 360,
                    style: {
                      borderRadius: "28px",
                      borderWidth: "4px",
                      borderStyle: "solid",
                      borderColor: "#e0dcd5",
                    },
                  },
                },
              ],
            },
          },
          // Bottom footer
          {
            type: "div",
            props: {
              style: { display: "flex", flexDirection: "column" },
              children: [
                {
                  type: "div",
                  props: {
                    style: {
                      width: "60px",
                      height: "2px",
                      backgroundColor: "#e0dcd5",
                      marginBottom: "20px",
                    },
                  },
                },
                {
                  type: "div",
                  props: {
                    style: {
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: "20px",
                      fontFamily: "JetBrains Mono",
                      fontWeight: 400,
                      color: "#6b6b6b",
                    },
                    children: [
                      { type: "div", props: { children: "luther.io" } },
                      { type: "div", props: { children: "@vidluther" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "JetBrains Mono", data: fonts.jetbrainsMonoRegular, weight: 400, style: "normal" },
        { name: "JetBrains Mono", data: fonts.jetbrainsMonoBold, weight: 700, style: "normal" },
        { name: "Source Serif 4", data: fonts.sourceSerifRegular, weight: 400, style: "normal" },
        { name: "Source Serif 4", data: fonts.sourceSerifBold, weight: 700, style: "normal" },
      ],
    },
  );

  return await sharp(Buffer.from(svg)).png().toBuffer();
}
