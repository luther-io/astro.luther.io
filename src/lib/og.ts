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
          backgroundColor: "#faf9f7",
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
