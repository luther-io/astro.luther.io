import { defineCollection, reference, z } from "astro:content";

export const collections = {
  articles: defineCollection({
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
    type: "content",
    schema: z.object({
      title: z.string(),
      description: z.string(),
      img: z.string().optional(),
      img_alt: z.string().optional(),
    }),
  }),
};
