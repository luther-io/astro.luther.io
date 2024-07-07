import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import robotsTxt from "astro-robots-txt";
import cloudflare from "@astrojs/cloudflare";
import tailwind from "@astrojs/tailwind";

import mdx from "@astrojs/mdx";
import dotenv from "dotenv";
dotenv.config();

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL || "https://luther.io",
  integrations: [
    sitemap(),
    robotsTxt(),
    tailwind({
      // Example: Disable injecting a basic `base.css` import on every page.
      // Useful if you need to define and/or import your own custom `base.css`.
      applyBaseStyles: true,
    }),
    mdx(),
  ],
  markdown: {
    shikiConfig: {
      wrap: true,
    },
  },
  output: "hybrid",
  adapter: cloudflare({
    imageService: "cloudflare",
  }),
});
