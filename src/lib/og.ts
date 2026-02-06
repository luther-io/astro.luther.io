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
          backgroundColor: "#0c0a09",
          fontFamily: "Inter",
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
                      fontWeight: 700,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase" as const,
                      color: "#78716c",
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
                      color: "#ffffff",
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
                            color: "#a8a29e",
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
                      backgroundColor: "#44403c",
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
                      fontWeight: 400,
                      color: "#78716c",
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
        { name: "Inter", data: fonts.regular, weight: 400, style: "normal" },
        { name: "Inter", data: fonts.bold, weight: 700, style: "normal" },
      ],
    },
  );

  return await sharp(Buffer.from(svg)).png().toBuffer();
}
