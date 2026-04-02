import { defineCollection, reference } from "astro:content";
import { z } from "astro/zod";
import { glob } from "astro/loaders";

export const collections = {
  articles: defineCollection({
    loader: glob({
      pattern: "**/[^_]*.{md,mdx}",
      base: "./src/content/articles",
    }),
    schema: z.object({
      title: z.string(),
      description: z.string(),
      publishDate: z.coerce.date(),
      tags: z.array(z.string()),
      img: z.string().optional(),
      img_alt: z.string().optional(),
      relatedArticles: z.array(reference("articles")).optional(),
    }),
  }),
  projects: defineCollection({
    loader: glob({
      pattern: "**\/[^_]*.{md,mdx}",
      base: "./src/content/projects",
    }),
    schema: z.object({
      title: z.string(),
      description: z.string(),
      publishDate: z.coerce.date(),
      tags: z.array(z.string()),
      img: z.string().optional(),
      img_alt: z.string().optional(),
    }),
  }),
  pages: defineCollection({
    loader: glob({
      pattern: "**\/[^_]*.{md,mdx}",
      base: "./src/content/pages",
    }),
    schema: z.object({
      title: z.string(),
      description: z.string(),
      img: z.string().optional(),
      img_alt: z.string().optional(),
    }),
  }),
};
