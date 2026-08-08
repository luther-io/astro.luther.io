import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import robotsTxt from "astro-robots-txt";
import tailwindcss from "@tailwindcss/vite";
import remarkToc from "remark-toc";
import { unified } from "@astrojs/markdown-remark";

import mdx from "@astrojs/mdx";
import dotenv from "dotenv";
dotenv.config();

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL || "https://luther.io",
  compressHTML: true, // keep v6 whitespace behavior (v7 default is 'jsx')
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [
    sitemap({
      filter: (page) => !page.includes("/astrowp/") && !page.includes("/tags/"),
    }),
    robotsTxt(),
    mdx(),
  ],
  markdown: {
    shikiConfig: {
      wrap: true,
    },
    processor: unified({
      remarkPlugins: [[remarkToc, { heading: "toc", maxDepth: 3 }]],
    }),
  },
  output: "static",
});
