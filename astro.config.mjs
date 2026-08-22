import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import robotsTxt from "astro-robots-txt";
import tailwindcss from "@tailwindcss/vite";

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
      filter: (page) => !page.includes("/astrowp/"),
    }),
    robotsTxt(),
    mdx(),
  ],
  markdown: {
    shikiConfig: {
      wrap: true,
    },
  },
  output: "static",
});
