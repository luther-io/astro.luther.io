import { defineCollection, reference } from "astro:content";
import { micropubLoader } from "@luther-io/astro-micropub-loader";
import { z } from "astro/zod";
import { glob } from "astro/loaders";
import { bookshelfSchema, microblogBookshelvesLoader } from "./lib/microblog-loader";

const publishedSlug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const collections = {
  cmsPosts: defineCollection({ loader: micropubLoader() }),
  bookshelves: defineCollection({
    loader: microblogBookshelvesLoader(),
    schema: bookshelfSchema,
  }),
  articles: defineCollection({
    loader: glob({
      pattern: "**/[^_]*.{md,mdx}",
      base: "./src/content/articles",
    }),
    schema: z.object({
      slug: publishedSlug,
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
      pattern: "**/[^_]*.{md,mdx}",
      base: "./src/content/projects",
    }),
    schema: z.object({
      slug: publishedSlug,
      title: z.string(),
      description: z.string(),
      publishDate: z.coerce.date(),
      tags: z.array(z.string()),
      img: z.string().optional(),
      img_alt: z.string().optional(),
      status: z.enum(["Active", "Shipped", "Experiment", "Archive"]),
      stack: z.string(),
      links: z.array(z.object({ label: z.string(), url: z.string() })).optional(),
    }),
  }),
  pages: defineCollection({
    loader: glob({
      pattern: "**/[^_]*.{md,mdx}",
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
