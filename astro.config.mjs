import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import robotsTxt from "astro-robots-txt";
import tailwindcss from "@tailwindcss/vite";
import netlify from "@astrojs/netlify";
import remarkToc from "remark-toc";

import mdx from "@astrojs/mdx";
import dotenv from "dotenv";
dotenv.config();

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL || "https://luther.io",
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [sitemap(), robotsTxt(), mdx()],
  markdown: {
    shikiConfig: {
      wrap: true,
    },
    remarkPlugins: [[remarkToc, { heading: "toc", maxDepth: 3 }]],
  },
  adapter: netlify(),
  output: "server",
});
